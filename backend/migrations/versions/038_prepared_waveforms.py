"""Track encrypted, prepared source-waveform artifacts."""
from alembic import op
import sqlalchemy as sa

revision = "038_prepared_waveforms"
down_revision = "037_encrypted_video_results"
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table("recordings") as batch:
        batch.add_column(sa.Column("waveform_state", sa.String(24), nullable=False, server_default="not_prepared"))
        batch.add_column(sa.Column("waveform_manifest_path", sa.String(), nullable=True))


def downgrade():
    with op.batch_alter_table("recordings") as batch:
        batch.drop_column("waveform_manifest_path")
        batch.drop_column("waveform_state")
