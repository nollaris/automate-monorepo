"""Sync queue and settings ORM models."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Identity,
    Index,
    Integer,
    Text,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from ..base import Base


class SyncHistory(Base):
    __tablename__ = "sync_history"
    __table_args__ = (
        CheckConstraint(
            "scope IN ('all', 'paolo', 'phyathai', 'prasit')",
            name="scope",
        ),
        CheckConstraint("source IN ('manual', 'auto')", name="source"),
        CheckConstraint(
            "status IN ('queued', 'running', 'completed', 'error', 'cancelled')",
            name="status",
        ),
        Index(
            "uq_sync_history_single_running",
            text("(true)"),
            unique=True,
            postgresql_where=text("status = 'running'"),
        ),
        Index(
            "uq_sync_history_auto_active",
            "scope",
            unique=True,
            postgresql_where=text(
                "source = 'auto' AND status IN ('queued', 'running')"
            ),
        ),
        Index(
            "ix_sync_history_queued",
            "queued_at",
            postgresql_where=text("status = 'queued'"),
        ),
        Index("idx_sync_history_started_at", text("started_at DESC")),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_random_uuid()"),
    )
    scope: Mapped[str] = mapped_column(Text, nullable=False)
    source: Mapped[str] = mapped_column(
        Text, nullable=False, server_default=text("'manual'")
    )
    status: Mapped[str] = mapped_column(Text, nullable=False)
    records_count: Mapped[int] = mapped_column(
        Integer, nullable=False, server_default=text("0")
    )
    message: Mapped[str | None] = mapped_column(Text, nullable=True)
    triggered_by_user_id: Mapped[int | None] = mapped_column(
        Integer,
        ForeignKey(
            "public.system_users.id",
            ondelete="SET NULL",
            name="fk_sync_history_triggered_by_user",
        ),
        nullable=True,
    )
    triggered_by: Mapped[str | None] = mapped_column(Text, nullable=True)
    portal_username: Mapped[str | None] = mapped_column(Text, nullable=True)
    encrypted_password: Mapped[str | None] = mapped_column(Text, nullable=True)
    queued_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=text("CURRENT_TIMESTAMP"),
    )
    started_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True, server_default=text("CURRENT_TIMESTAMP")
    )
    heartbeat_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    worker_id: Mapped[str | None] = mapped_column(Text, nullable=True)
    cancel_requested: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("FALSE")
    )
    step: Mapped[str | None] = mapped_column(Text, nullable=True)
    progress: Mapped[int] = mapped_column(
        Integer, nullable=False, server_default=text("0")
    )
    log_total: Mapped[int] = mapped_column(
        Integer, nullable=False, server_default=text("0")
    )
    result: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    error: Mapped[str | None] = mapped_column(Text, nullable=True)
    finished_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    logs: Mapped[str | None] = mapped_column(Text, nullable=True)

    log_entries: Mapped[list[SyncJobLog]] = relationship(
        back_populates="job", cascade="all, delete-orphan"
    )


class SyncJobLog(Base):
    __tablename__ = "sync_job_logs"

    job_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("public.sync_history.id", ondelete="CASCADE"),
        primary_key=True,
    )
    seq: Mapped[int] = mapped_column(Integer, primary_key=True)
    ts: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=text("CURRENT_TIMESTAMP"),
    )
    line: Mapped[str] = mapped_column(Text, nullable=False)

    job: Mapped[SyncHistory] = relationship(back_populates="log_entries")


class AutoSyncSettings(Base):
    __tablename__ = "auto_sync_settings"
    __table_args__ = (
        CheckConstraint("id = 1", name="singleton"),
        CheckConstraint("scope IN ('all', 'paolo', 'phyathai')", name="scope"),
        CheckConstraint(
            "interval_minutes >= 5 AND interval_minutes <= 1440",
            name="interval",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, server_default=text("1"))
    enabled: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("FALSE")
    )
    scope: Mapped[str] = mapped_column(
        Text, nullable=False, server_default=text("'all'")
    )
    interval_minutes: Mapped[int] = mapped_column(
        Integer, nullable=False, server_default=text("60")
    )
    portal_username: Mapped[str] = mapped_column(
        Text, nullable=False, server_default=text("''")
    )
    portal_password_enc: Mapped[str | None] = mapped_column(Text, nullable=True)
    last_run_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    updated_by: Mapped[int | None] = mapped_column(
        Integer,
        ForeignKey(
            "public.system_users.id",
            ondelete="SET NULL",
            name="fk_auto_sync_settings_updated_by",
        ),
        nullable=True,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=text("CURRENT_TIMESTAMP"),
    )


class LogRetentionSettings(Base):
    __tablename__ = "log_retention_settings"
    __table_args__ = (
        CheckConstraint("id = 1", name="singleton"),
        CheckConstraint(
            "clear_interval_hours >= 1 AND clear_interval_hours <= 168",
            name="clear_interval",
        ),
        CheckConstraint(
            "audit_retention_days >= 1 AND audit_retention_days <= 365",
            name="audit_days",
        ),
        CheckConstraint(
            "audit_max_records >= 100 AND audit_max_records <= 500000",
            name="audit_max",
        ),
        CheckConstraint(
            "sync_retention_days >= 1 AND sync_retention_days <= 365",
            name="sync_days",
        ),
        CheckConstraint(
            "sync_max_records >= 50 AND sync_max_records <= 50000",
            name="sync_max",
        ),
        CheckConstraint(
            "session_retention_days >= 1 AND session_retention_days <= 90",
            name="session_days",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, server_default=text("1"))
    auto_clear_enabled: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("TRUE")
    )
    clear_interval_hours: Mapped[int] = mapped_column(
        Integer, nullable=False, server_default=text("24")
    )
    audit_retention_days: Mapped[int] = mapped_column(
        Integer, nullable=False, server_default=text("90")
    )
    audit_max_records: Mapped[int] = mapped_column(
        Integer, nullable=False, server_default=text("50000")
    )
    sync_retention_days: Mapped[int] = mapped_column(
        Integer, nullable=False, server_default=text("30")
    )
    sync_max_records: Mapped[int] = mapped_column(
        Integer, nullable=False, server_default=text("1000")
    )
    session_retention_days: Mapped[int] = mapped_column(
        Integer, nullable=False, server_default=text("7")
    )
    last_cleared_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    last_clear_summary: Mapped[dict[str, Any] | None] = mapped_column(
        JSONB, nullable=True
    )
    updated_by: Mapped[int | None] = mapped_column(
        Integer,
        ForeignKey(
            "public.system_users.id",
            ondelete="SET NULL",
            name="fk_log_retention_settings_updated_by",
        ),
        nullable=True,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=text("CURRENT_TIMESTAMP"),
    )


class SyncPattern(Base):
    __tablename__ = "sync_patterns"
    __table_args__ = (
        CheckConstraint(
            "pattern_type IN ("
            "'ref_no_allow', 'ref_no_extract', 'block_marker', 'request_type', "
            "'infra_system', 'hospital_checkbox_prefix', 'thai_name_prefix', "
            "'html_stop_word', 'hospital_name_prefix', 'adscript_multisite_prefix'"
            ")",
            name="type",
        ),
        CheckConstraint(
            "match_mode IN ('prefix', 'contains', 'exact', 'regex')",
            name="mode",
        ),
        CheckConstraint("btrim(pattern_value) <> ''", name="value_not_blank"),
        CheckConstraint("sort_order >= 0", name="sort_order"),
        Index(
            "uq_sync_patterns_key",
            "pattern_type",
            text("lower(pattern_value)"),
            "match_mode",
            text("COALESCE(target_value, '')"),
            unique=True,
        ),
        Index(
            "idx_sync_patterns_active_order",
            "pattern_type",
            text("sort_order ASC"),
            text("id ASC"),
            postgresql_where=text("is_active = TRUE"),
        ),
    )

    id: Mapped[int] = mapped_column(Integer, Identity(always=True), primary_key=True)
    pattern_type: Mapped[str] = mapped_column(Text, nullable=False)
    pattern_value: Mapped[str] = mapped_column(Text, nullable=False)
    match_mode: Mapped[str] = mapped_column(Text, nullable=False)
    target_value: Mapped[str | None] = mapped_column(Text, nullable=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    sort_order: Mapped[int] = mapped_column(
        Integer, nullable=False, server_default=text("0")
    )
    is_active: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("TRUE")
    )
    updated_by: Mapped[int | None] = mapped_column(
        Integer,
        ForeignKey(
            "public.system_users.id",
            ondelete="SET NULL",
            name="fk_sync_patterns_updated_by",
        ),
        nullable=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=text("CURRENT_TIMESTAMP"),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=text("CURRENT_TIMESTAMP"),
    )
