"""Queue private object deletion after database records commit."""

from alembic import op
import sqlalchemy as sa

revision = "039_object_delete_outbox"
down_revision = "038_prepared_waveforms"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "private_storage_deletions",
        sa.Column("target", sa.String(length=512), primary_key=True),
        sa.Column("delete_prefix", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index(
        "ix_private_storage_deletions_created_at",
        "private_storage_deletions",
        ["created_at"],
    )


def downgrade():
    op.drop_index(
        "ix_private_storage_deletions_created_at",
        table_name="private_storage_deletions",
    )
    op.drop_table("private_storage_deletions")
