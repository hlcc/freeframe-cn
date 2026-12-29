"""Notification preference policy: in-app only by default, email on explicit opt-in.

Upstream stored ``User.preferences["notifications"]`` but never read it: in-app
``Notification`` rows and mention/approval emails went out unconditionally.  The
fork's default is now *in-app only*: every channel defaults to ``"in_app"`` and
``email_frequency`` defaults to ``"never"``.  An email needs an explicit
``"all_on"`` channel *and* a non-"never" frequency; ``"all_off"`` suppresses both
the row and the email.  Explicit choices are respected unchanged.

The first block pins the isolated policy module.  The second drives the real
routes / task against Postgres, against the same preferences, so a site that
forgot to consult the policy (or a policy that only lived in the UI) fails here.
"""
import uuid
from types import SimpleNamespace
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient

from apps.api.models.activity import Mention, Notification, NotificationType
from apps.api.services.notification_preferences import (
    ALL_OFF, ALL_ON, ASSIGNMENT, COMMENT, IN_APP, MENTION, REPLY, STATUS, UPLOAD,
    DEFAULT_EMAIL_FREQUENCY, email_frequency, notification_channel,
    wants_email, wants_in_app,
)
from apps.api.tasks.email_tasks import send_approval_email, send_mention_email


# ── the policy module ─────────────────────────────────────────────────────────

def _pref_user(notifications=None):
    return SimpleNamespace(preferences=(
        {"notifications": notifications} if notifications is not None else {}
    ))


def test_category_constants_match_the_settings_page_keys():
    assert (COMMENT, REPLY, MENTION, UPLOAD, STATUS, ASSIGNMENT) == (
        "general_comments", "comment_replies", "mentions",
        "other_uploads", "status_updates", "assigned_to_you",
    )
    assert (ALL_ON, IN_APP, ALL_OFF) == ("all_on", "in_app", "all_off")


def test_every_channel_defaults_to_in_app_only_with_no_email():
    for user in (None, _pref_user(), _pref_user({}), SimpleNamespace(preferences={})):
        assert email_frequency(user) == DEFAULT_EMAIL_FREQUENCY == "never"
        for key in (COMMENT, REPLY, MENTION, UPLOAD, STATUS, ASSIGNMENT):
            assert notification_channel(user, key) == IN_APP
            assert wants_in_app(user, key) is True
            assert wants_email(user, key) is False


@pytest.mark.parametrize("stored, channel, in_app, email", [
    (ALL_ON, ALL_ON, True, True),
    (IN_APP, IN_APP, True, False),
    (ALL_OFF, ALL_OFF, False, False),
])
def test_explicit_channels_are_respected(stored, channel, in_app, email):
    user = _pref_user({MENTION: stored, "email_frequency": "instant"})
    assert notification_channel(user, MENTION) == channel
    assert wants_in_app(user, MENTION) is in_app
    assert wants_email(user, MENTION) is email


@pytest.mark.parametrize("frequency, email", [
    ("instant", True),
    ("15min", True),
    ("hourly", True),
    ("daily", True),
    ("never", False),
])
def test_email_frequency_gates_the_all_on_channel(frequency, email):
    user = _pref_user({MENTION: ALL_ON, "email_frequency": frequency})
    assert email_frequency(user) == frequency
    assert wants_email(user, MENTION) is email
    # Frequency never suppresses the in-app row; only "all_off" does.
    assert wants_in_app(user, MENTION) is True


def test_all_on_without_a_frequency_sends_no_email():
    user = _pref_user({MENTION: ALL_ON})
    assert email_frequency(user) == "never"
    assert wants_email(user, MENTION) is False
    assert wants_in_app(user, MENTION) is True


@pytest.mark.parametrize("notifications", [
    None,
    {},
    {MENTION: None},
    {MENTION: ""},
    {MENTION: 1},
    {MENTION: True},
    {MENTION: "ALL_ON"},
    {MENTION: "all_on "},
    {MENTION: "email_me"},
    {MENTION: "in-app"},
])
def test_unknown_or_malformed_channels_fall_back_to_in_app(notifications):
    user = _pref_user(notifications)
    assert notification_channel(user, MENTION) == IN_APP
    assert wants_in_app(user, MENTION) is True
    assert wants_email(user, MENTION) is False


@pytest.mark.parametrize("preferences", [
    None,
    [],
    ["all_on"],
    "all_on",
    123,
    {"notifications": None},
    {"notifications": "all_on"},
    {"notifications": ["all_on"]},
])
def test_non_dict_preferences_read_as_the_safe_in_app_default(preferences):
    user = SimpleNamespace(preferences=preferences)
    assert notification_channel(user, MENTION) == IN_APP
    assert wants_in_app(user, MENTION) is True
    assert wants_email(user, MENTION) is False


def test_malformed_frequency_does_not_unlock_email_for_an_all_on_channel():
    for frequency in ("whenever", None, 1, {"bad": 1}, ["instant"]):
        user = _pref_user({MENTION: ALL_ON, "email_frequency": frequency})
        assert email_frequency(user) == "never"
        assert wants_email(user, MENTION) is False


def test_mock_users_and_mock_preferences_read_as_the_in_app_default():
    """Mock-DB tests build users as bare MagicMocks; a mock attribute must not
    look like an opt-in preference."""
    for user in (MagicMock(), SimpleNamespace(preferences=MagicMock()),
                 SimpleNamespace(preferences={"notifications": MagicMock()})):
        assert notification_channel(user, MENTION) == IN_APP
        assert wants_in_app(user, MENTION) is True
        assert wants_email(user, MENTION) is False


def test_an_unhashable_key_still_reads_as_the_safe_default():
    assert notification_channel(_pref_user({MENTION: ALL_ON}), ["mentions"]) == IN_APP


# ── the wired sites, against the real app and database ────────────────────────

class World:
    """An owner's asset with an editor member and a comment share link."""

    def __init__(self, db, seed, as_user):
        from apps.api.models.project import ProjectRole
        from apps.api.models.share import ShareLink, SharePermission

        self.db = db
        self.owner = seed.user(name="Olive Owner")
        self.editor = seed.user(name="Eddie Editor")
        # No stored notification preferences: the fork default is in-app only.
        self.owner.preferences = {}
        self.editor.preferences = {}
        self.project = seed.project(self.owner)
        seed.member(self.project, self.editor, role=ProjectRole.editor)
        self.asset = seed.media(self.project, self.owner)
        [self.version] = seed.versions_of(self.asset)
        self.link = ShareLink(token=f"np-{uuid.uuid4().hex}", created_by=self.owner.id,
                              asset_id=self.asset.id, title="review",
                              permission=SharePermission.comment)
        db.add(self.link)
        db.flush()
        self._as_user = as_user

    def as_user(self, user):
        return self._as_user(user)

    def set_prefs(self, user, **notifications):
        user.preferences = {"notifications": notifications}
        self.db.flush()

    def notifications(self, user, kind=None):
        query = self.db.query(Notification).filter(Notification.user_id == user.id)
        if kind is not None:
            query = query.filter(Notification.type == kind)
        return query.all()


@pytest.fixture
def world(live_db, seed, as_user, monkeypatch):
    import apps.api.services.event_service as event_service

    monkeypatch.setattr(event_service, "publish_sync", lambda *a, **k: True)
    sent = []

    def record(task, *args, **kwargs):
        sent.append(SimpleNamespace(task=task, args=args, kwargs=kwargs))

    monkeypatch.setattr("apps.api.routers.comments.send_task_safe", record)
    monkeypatch.setattr("apps.api.services.verdicts.send_task_safe", record)
    w = World(live_db, seed, as_user)
    w.sent = sent
    return w


def _comment(world, author, body, **extra):
    return world.as_user(author).post(
        f"/assets/{world.asset.id}/comments",
        json={"version_id": str(world.version.id), "body": body, **extra},
    )


# ── mentions: Notification row and mention email are both gated; Mention stays ─

@pytest.mark.parametrize("notifications, email, in_app", [
    ({}, False, True),                                      # default
    ({MENTION: IN_APP}, False, True),
    ({MENTION: ALL_ON}, False, True),                       # no frequency => never
    ({MENTION: ALL_ON, "email_frequency": "never"}, False, True),
    ({MENTION: ALL_ON, "email_frequency": "instant"}, True, True),
    ({MENTION: ALL_OFF}, False, False),
])
def test_a_mention_honours_the_mentions_channel(world, notifications, email, in_app):
    world.set_prefs(world.editor, **notifications)
    r = _comment(world, world.owner, f"over to @{world.editor.email}",
                 mention_user_ids=[str(world.editor.id)])
    assert r.status_code == 201, r.text

    # The mention itself is structural: it is kept even when all notifications are off.
    assert world.db.query(Mention).filter(
        Mention.mentioned_user_id == world.editor.id).count() == 1
    assert bool(world.notifications(world.editor, NotificationType.mention)) is in_app
    assert len(world.sent) == (1 if email else 0)
    if email:
        [sent] = world.sent
        assert sent.task is send_mention_email
        assert sent.kwargs["to_email"] == world.editor.email
        assert sent.kwargs["mentioner_name"] == world.owner.name


@pytest.mark.parametrize("notifications, in_app", [
    ({}, True),
    ({MENTION: IN_APP}, True),
    ({MENTION: ALL_OFF}, False),
])
def test_a_guest_mention_through_a_share_link_honours_the_mentions_channel(
        world, notifications, in_app):
    """The guest/share comment path creates a Mention row itself; its Notification
    row must follow the same preference."""
    world.set_prefs(world.editor, **notifications)
    signed_in = world.as_user(world.owner)
    guest = TestClient(signed_in.app, raise_server_exceptions=False)
    guest.headers["x-real-ip"] = f"10.{uuid.uuid4().int % 250}.{uuid.uuid4().int % 250}.1"
    r = guest.post(f"/share/{world.link.token}/comment", json={
        "body": f"hey @{world.editor.email}",
        "guest_email": f"gina-{uuid.uuid4().hex[:8]}@example.com",
        "guest_name": "Gina Guest",
    })
    assert r.status_code == 201, r.text

    assert world.db.query(Mention).filter(
        Mention.mentioned_user_id == world.editor.id).count() == 1
    assert bool(world.notifications(world.editor, NotificationType.mention)) is in_app


# ── replies and new comments ─────────────────────────────────────────────────

@pytest.mark.parametrize("notifications, in_app", [
    ({}, True),
    ({REPLY: IN_APP}, True),
    ({REPLY: ALL_OFF}, False),
])
def test_a_reply_notifies_the_parent_author_only_while_comment_replies_allows_it(
        world, notifications, in_app):
    root = _comment(world, world.editor, "thoughts?")
    assert root.status_code == 201, root.text
    world.set_prefs(world.editor, **notifications)
    r = world.as_user(world.owner).post(
        f"/assets/{world.asset.id}/comments/{root.json()['id']}/replies",
        json={"version_id": str(world.version.id), "body": "looks good to me"},
    )
    assert r.status_code == 201, r.text

    notes = world.notifications(world.editor, NotificationType.comment)
    assert bool(notes) is in_app
    if in_app:
        assert [str(n.comment_id) for n in notes] == [r.json()["id"]]
    # Reply notifications are in-app only: no email task exists for them.
    assert world.sent == []


@pytest.mark.parametrize("notifications, in_app", [
    ({}, True),
    ({COMMENT: IN_APP}, True),
    ({COMMENT: ALL_OFF}, False),
])
def test_a_new_comment_notifies_the_asset_creator_only_while_general_comments_allows_it(
        world, notifications, in_app):
    world.set_prefs(world.owner, **notifications)
    r = _comment(world, world.editor, "a note for the creator")
    assert r.status_code == 201, r.text

    notes = world.notifications(world.owner, NotificationType.comment)
    assert bool(notes) is in_app
    if in_app:
        assert [str(n.comment_id) for n in notes] == [r.json()["id"]]
    assert world.sent == []


# ── approval verdicts: Notification row and creator email ─────────────────────

@pytest.mark.parametrize("notifications, email, in_app", [
    ({}, False, True),
    ({STATUS: IN_APP}, False, True),
    ({STATUS: ALL_ON}, False, True),
    ({STATUS: ALL_ON, "email_frequency": "never"}, False, True),
    ({STATUS: ALL_ON, "email_frequency": "instant"}, True, True),
    ({STATUS: ALL_OFF}, False, False),
])
def test_a_verdict_honours_the_status_updates_channel(world, notifications, email, in_app):
    world.set_prefs(world.owner, **notifications)
    r = world.as_user(world.editor).put(
        f"/assets/{world.asset.id}/verdict",
        json={"version_id": str(world.version.id), "status": "approved"},
    )
    assert r.status_code == 200, r.text

    assert bool(world.notifications(world.owner, NotificationType.approval)) is in_app
    assert len(world.sent) == (1 if email else 0)
    if email:
        [sent] = world.sent
        assert sent.task is send_approval_email
        assert sent.kwargs["to_email"] == world.owner.email
        assert sent.kwargs["status"] == "approved"


# ── assignment ────────────────────────────────────────────────────────────────

@pytest.mark.parametrize("notifications, in_app", [
    ({}, True),
    ({ASSIGNMENT: IN_APP}, True),
    ({ASSIGNMENT: ALL_OFF}, False),
])
def test_assignment_notifies_the_assignee_only_while_assigned_to_you_allows_it(
        world, notifications, in_app):
    world.set_prefs(world.editor, **notifications)
    r = world.as_user(world.owner).patch(
        f"/assets/{world.asset.id}/assignment",
        json={"assignee_id": str(world.editor.id)},
    )
    assert r.status_code == 200, r.text

    assert bool(world.notifications(world.editor, NotificationType.assignment)) is in_app


# ── due-soon reminder task ────────────────────────────────────────────────────

def _reminder_db(asset, assignee):
    db = MagicMock()
    db.query.return_value = db
    db.filter.return_value = db
    db.all.return_value = [asset]
    db.first.return_value = None  # no reminder in the last hour
    db.get.return_value = assignee
    return db


def _added_notifications(db):
    return [call.args[0] for call in db.add.call_args_list]


@pytest.mark.parametrize("notifications, expected", [
    ({}, 1),
    ({ASSIGNMENT: IN_APP}, 1),
    ({ASSIGNMENT: ALL_ON}, 1),
    ({ASSIGNMENT: ALL_OFF}, 0),
])
def test_due_soon_reminder_follows_the_assigned_to_you_channel(
        monkeypatch, notifications, expected):
    from apps.api.tasks import reminder_tasks

    asset = SimpleNamespace(id=uuid.uuid4(), assignee_id=uuid.uuid4())
    assignee = SimpleNamespace(preferences={"notifications": notifications})
    db = _reminder_db(asset, assignee)
    monkeypatch.setattr(reminder_tasks, "SessionLocal", lambda: db)

    reminder_tasks.send_due_date_reminders.run()

    added = _added_notifications(db)
    assert len(added) == expected
    if expected:
        note = added[0]
        assert (note.user_id, note.asset_id, note.type) == (
            asset.assignee_id, asset.id, NotificationType.due_soon)


@pytest.mark.parametrize("assignee", [None, MagicMock()])
def test_due_soon_reminder_keeps_the_in_app_default_when_the_user_is_missing_or_mock(
        monkeypatch, assignee):
    """A missing recipient (or a bare mock user) falls back to the in-app default:
    the Notification row is still created, as the fork's default promises."""
    from apps.api.tasks import reminder_tasks

    asset = SimpleNamespace(id=uuid.uuid4(), assignee_id=uuid.uuid4())
    db = _reminder_db(asset, assignee)
    monkeypatch.setattr(reminder_tasks, "SessionLocal", lambda: db)

    reminder_tasks.send_due_date_reminders.run()

    [note] = _added_notifications(db)
    assert note.type == NotificationType.due_soon
