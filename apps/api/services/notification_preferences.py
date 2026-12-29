"""Notification delivery policy (fork customization).

FreeFrame stores notification choices in ``User.preferences["notifications"]``
but the upstream code never read them: in-app rows and mention/approval emails
were sent unconditionally.  This module is the single source of truth for what
those stored choices mean, so every notification site applies the same rules:

* The default is **in-app only**.  A missing, unknown, or malformed channel is
  ``"in_app"``; email is sent only when the channel is explicitly ``"all_on"``
  *and* ``email_frequency`` is a known, non-``"never"`` value.  An absent
  frequency therefore means ``"never"``.
* Explicit stored choices are honoured unchanged: ``"all_on"`` keeps the
  in-app row and enables email (subject to frequency), ``"in_app"`` keeps only
  the row, ``"all_off"`` suppresses the row and the email.

The helpers take the recipient ``User`` object (or ``None`` when the account
could not be found -- callers then get the safe in-app default).  They are
deliberately defensive about non-dict values and MagicMock users, because the
mock-DB test suite builds users as bare mocks and ``isinstance(..., dict)`` is
what keeps those from fabricating truthy preference objects.
"""

from __future__ import annotations

from typing import Any

#: Category keys as stored under ``User.preferences["notifications"]``.
COMMENT = "general_comments"
REPLY = "comment_replies"
MENTION = "mentions"
UPLOAD = "other_uploads"
STATUS = "status_updates"
ASSIGNMENT = "assigned_to_you"

#: Channel values the settings UI can store, plus the safe fork default.
ALL_ON = "all_on"
IN_APP = "in_app"
ALL_OFF = "all_off"
DEFAULT_CHANNEL = IN_APP

EMAIL_FREQUENCY_KEY = "email_frequency"
DEFAULT_EMAIL_FREQUENCY = "never"
#: Frequencies the settings UI offers. ``"never"`` is the only one that sends
#: no email; every other known value still requires the channel to be "all_on".
EMAIL_FREQUENCIES = frozenset({"instant", "15min", "hourly", "daily", "never"})

_CHANNELS = frozenset({ALL_ON, IN_APP, ALL_OFF})


def _preferences(user: Any) -> dict:
    """The user's preferences mapping, or ``{}`` when missing/malformed."""
    prefs = getattr(user, "preferences", None) if user is not None else None
    return prefs if isinstance(prefs, dict) else {}


def _notifications(user: Any) -> dict:
    """The ``notifications`` sub-mapping, or ``{}`` when missing/malformed."""
    notif = _preferences(user).get("notifications")
    return notif if isinstance(notif, dict) else {}


def email_frequency(user: Any) -> str:
    """The recipient's normalized email frequency.

    Missing, unknown, or malformed values fall back to ``"never"`` (the fork
    default: no email unless the user explicitly chose a frequency).
    """
    value = _notifications(user).get(EMAIL_FREQUENCY_KEY)
    if isinstance(value, str) and value in EMAIL_FREQUENCIES:
        return value
    return DEFAULT_EMAIL_FREQUENCY


def notification_channel(user: Any, key: str) -> str:
    """The effective channel for ``key``: ``all_on`` | ``in_app`` | ``all_off``.

    Unknown, missing, or malformed values fall back to ``"in_app"``.
    """
    try:
        value = _notifications(user).get(key)
    except TypeError:  # unhashable key from a caller bug; still safely default
        return DEFAULT_CHANNEL
    if isinstance(value, str) and value in _CHANNELS:
        return value
    return DEFAULT_CHANNEL


def wants_in_app(user: Any, key: str) -> bool:
    """Whether an in-app Notification row should be created for ``key``."""
    return notification_channel(user, key) != ALL_OFF


def wants_email(user: Any, key: str) -> bool:
    """Whether an email should be sent for ``key``.

    Both an explicit ``"all_on"`` channel and a non-``"never"`` email frequency
    are required.  The defaults (in-app channel, missing frequency) send no email.
    """
    if notification_channel(user, key) != ALL_ON:
        return False
    return email_frequency(user) != DEFAULT_EMAIL_FREQUENCY
