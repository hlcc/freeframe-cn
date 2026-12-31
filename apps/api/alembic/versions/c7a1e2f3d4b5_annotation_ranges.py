"""annotation ranges: one drawing may be visible in several time spans

Revision ID: c7a1e2f3d4b5
Revises: b6f1d8a3c5e7
Create Date: 2026-12-31

Adds `annotations.ranges` (JSONB, nullable), a list of `{start, end}` spans.
A comment used to carry only one timecode_start/timecode_end pair, which made
the drawing visible from its start to one end (or, before range support, to
the end of the video). The list lets one drawing appear in several intervals;
the comment's own timecodes still mirror the overall span for lists/exports.
Rows saved before this migration stay null and fall back to the comment range.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = 'c7a1e2f3d4b5'
down_revision: Union[str, Sequence[str], None] = 'b6f1d8a3c5e7'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('annotations', sa.Column('ranges', postgresql.JSONB(astext_type=sa.Text()), nullable=True))


def downgrade() -> None:
    op.drop_column('annotations', 'ranges')
