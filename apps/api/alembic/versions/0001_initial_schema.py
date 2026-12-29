"""Initial baseline schema preserving all 22 tables, functions, triggers, and master seeds.

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-12-29

For existing production databases that already have this schema:
  Verify schema parity first, then run:
    alembic stamp 0001_initial_schema
Do not recreate tables or modify existing production data.
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op
from app.db.migrations import apply_schema_ddl

revision: str = "0001_initial_schema"
down_revision: str | Sequence[str] | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    bind = op.get_bind()
    for statement in apply_schema_ddl(include_trgm_guard=True):
        if statement == "__TRGM_GUARD__":
            exists = bind.execute(
                sa.text("SELECT 1 FROM pg_extension WHERE extname = 'pg_trgm'")
            ).fetchone()
            if not exists:
                bind.execute(sa.text("SAVEPOINT sp_trgm"))
                try:
                    bind.execute(sa.text("CREATE EXTENSION IF NOT EXISTS pg_trgm"))
                    bind.execute(sa.text("RELEASE SAVEPOINT sp_trgm"))
                except Exception:
                    bind.execute(sa.text("ROLLBACK TO SAVEPOINT sp_trgm"))
        else:
            bind.execute(sa.text(statement))

    hospitals_count = bind.execute(
        sa.text("SELECT COUNT(*) FROM public.hospitals")
    ).scalar_one()
    if hospitals_count == 0:
        bind.execute(
            sa.text(
                """
                INSERT INTO public.hospitals (id, code, name_th, name_en, hospital_group, is_active)
                OVERRIDING SYSTEM VALUE
                VALUES
                    (37,  'PTN', 'รพ. พญาไท นวมินทร์',    'Phyathai Nawamin Hospital',      'phyathai', TRUE),
                    (50,  'PLK', 'รพ. เปาโล เกษตร',       'Paolo Kaset Hospital',           'paolo',    TRUE),
                    (51,  'PLD', 'รพ. เปาโล พระประแดง',   'Paolo Phrapradaeng Hospital',    'paolo',    TRUE),
                    (52,  'PLS', 'รพ. เปาโล สมุทรปราการ', 'Paolo Samutprakarn Hospital',    'paolo',    TRUE),
                    (53,  'PLR', 'รพ. เปาโล รังสิต',      'Paolo Rangsit Hospital',         'paolo',    TRUE),
                    (54,  'PLC', 'รพ. เปาโล โชคชัยสี่',    'Paolo Chokchai 4 Hospital',      'paolo',    TRUE),
                    (115, 'PT2', 'รพ. พญาไท 2',           'Phyathai 2 Hospital',            'phyathai', TRUE),
                    (116, 'PTS', 'รพ. พญาไท ศรีราชา',    'Phyathai Sriracha Hospital',     'phyathai', TRUE),
                    (117, 'PTW', 'รพ. พญาไท บ่อวิน',      'Phyathai Bowin Hospital',        'phyathai', TRUE),
                    (118, 'PTP', 'รพ. พญาไท พหลโยธิน',    'Phyathai Phaholyothin Hospital', 'prasit',   TRUE),
                    (119, 'PT1', 'รพ. พญาไท 1',           'Phyathai 1 Hospital',            'phyathai', TRUE),
                    (120, 'PT3', 'รพ. พญาไท 3',           'Phyathai 3 Hospital',            'phyathai', TRUE)
                ON CONFLICT (code) DO NOTHING
                """
            )
        )
    bind.execute(
        sa.text(
            """
            SELECT setval(
                pg_get_serial_sequence('public.hospitals', 'id'),
                GREATEST((SELECT COALESCE(MAX(id), 1) FROM public.hospitals), 1),
                TRUE
            )
            """
        )
    )


def downgrade() -> None:
    # Intentionally non-destructive: dropping all tables in production could destroy data.
    raise NotImplementedError(
        "Downgrading the baseline schema is intentionally blocked to protect data. "
        "Restore from backup or run an explicit manual migration."
    )
