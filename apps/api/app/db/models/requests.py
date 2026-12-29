"""Request tables: user_requests, junctions, status history, audit trails, assignees."""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import (
    CHAR,
    BigInteger,
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Identity,
    Index,
    Integer,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.orm import Mapped, mapped_column, relationship

from ..base import Base


class UserRequest(Base):
    __tablename__ = "user_requests"
    __table_args__ = (
        UniqueConstraint("ref_no", name="uq_user_requests_ref_no"),
        CheckConstraint("btrim(ref_no) <> ''", name="ref_no_not_blank"),
        CheckConstraint(
            "req_type IN ('ขอ Username', 'ขอ Reset Password', 'ขอเพิ่ม/เปลี่ยนสิทธิ์', 'ขอยกเลิกผู้ใช้', 'ไม่ระบุ')",
            name="req_type",
        ),
        CheckConstraint("status IN ('pending', 'completed')", name="status"),
        CheckConstraint(
            "citizen_id_hash IS NULL OR citizen_id_hash ~ '^[0-9a-f]{64}$'",
            name="citizen_hash_hex",
        ),
        CheckConstraint(
            "citizen_id_last4 IS NULL OR citizen_id_last4 ~ '^[0-9]{4}$'",
            name="citizen_last4_digits",
        ),
        CheckConstraint(
            "(citizen_id_hash IS NULL AND citizen_id_last4 IS NULL) OR (citizen_id_hash IS NOT NULL)",
            name="citizen_pair",
        ),
        CheckConstraint(
            "(status = 'completed' AND completed_at IS NOT NULL) OR (status <> 'completed' AND completed_at IS NULL AND completed_by IS NULL)",
            name="completed_state",
        ),
        Index(
            "idx_user_requests_status_created_at",
            "status",
            text("created_at DESC"),
        ),
        Index(
            "idx_user_requests_status_created_id",
            "status",
            text("created_at DESC"),
            text("id DESC"),
        ),
        Index(
            "idx_user_requests_open_pending",
            "status",
            postgresql_where=text("status = 'pending'"),
        ),
        Index(
            "idx_user_requests_citizen_hash",
            "citizen_id_hash",
            postgresql_where=text("citizen_id_hash IS NOT NULL"),
        ),
        Index(
            "idx_user_requests_employee_id",
            "employee_id",
            postgresql_where=text("employee_id IS NOT NULL"),
        ),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    ref_no: Mapped[str] = mapped_column(Text, nullable=False)
    req_type: Mapped[str] = mapped_column(
        Text, nullable=False, server_default=text("'ไม่ระบุ'")
    )
    name_th: Mapped[str | None] = mapped_column(Text, nullable=True)
    name_en: Mapped[str | None] = mapped_column(Text, nullable=True)
    employee_id: Mapped[str | None] = mapped_column(Text, nullable=True)
    citizen_id: Mapped[str | None] = mapped_column(Text, nullable=True)
    citizen_id_hash: Mapped[str | None] = mapped_column(CHAR(64), nullable=True)
    citizen_id_last4: Mapped[str | None] = mapped_column(CHAR(4), nullable=True)
    position: Mapped[str | None] = mapped_column(Text, nullable=True)
    department_affil: Mapped[str | None] = mapped_column(Text, nullable=True)
    division: Mapped[str | None] = mapped_column(Text, nullable=True)
    department: Mapped[str | None] = mapped_column(Text, nullable=True)
    additional_info: Mapped[str | None] = mapped_column(Text, nullable=True)
    submitter_name_th: Mapped[str | None] = mapped_column(Text, nullable=True)
    submitter_name_en: Mapped[str | None] = mapped_column(Text, nullable=True)
    submitter_employee_id: Mapped[str | None] = mapped_column(Text, nullable=True)
    proxy_parse_warning: Mapped[str | None] = mapped_column(Text, nullable=True)
    manually_edited_fields: Mapped[list[str]] = mapped_column(
        ARRAY(Text), nullable=False, server_default=text("'{}'::TEXT[]")
    )
    status: Mapped[str] = mapped_column(
        Text, nullable=False, server_default=text("'pending'")
    )
    completed_by: Mapped[int | None] = mapped_column(
        Integer,
        ForeignKey(
            "public.system_users.id",
            ondelete="SET NULL",
            name="fk_user_requests_completed_by",
        ),
        nullable=True,
    )
    completed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    auto_closed: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("FALSE")
    )
    auto_closed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    auto_closed_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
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

    hospitals: Mapped[list[RequestHospital]] = relationship(
        back_populates="request", cascade="all, delete-orphan"
    )
    accounts: Mapped[list[RequestAccount]] = relationship(
        back_populates="request", cascade="all, delete-orphan"
    )
    status_history: Mapped[list[RequestStatusHistory]] = relationship(
        back_populates="request", cascade="all, delete-orphan"
    )
    audit_trails: Mapped[list[RequestAuditTrail]] = relationship(
        back_populates="request", cascade="all, delete-orphan"
    )
    assignees: Mapped[list[RequestAssignee]] = relationship(
        back_populates="request", cascade="all, delete-orphan"
    )


class RequestHospital(Base):
    __tablename__ = "request_hospitals"
    __table_args__ = (
        UniqueConstraint("request_id", "hospital_id", name="uq_request_hospitals_pair"),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    request_id: Mapped[int] = mapped_column(
        BigInteger,
        ForeignKey(
            "public.user_requests.id",
            ondelete="CASCADE",
            name="fk_request_hospitals_request",
        ),
        nullable=False,
    )
    hospital_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey(
            "public.hospitals.id",
            ondelete="RESTRICT",
            name="fk_request_hospitals_hospital",
        ),
        nullable=False,
    )
    raw_label: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=text("CURRENT_TIMESTAMP"),
    )

    request: Mapped[UserRequest] = relationship(back_populates="hospitals")


class RequestAccount(Base):
    __tablename__ = "request_accounts"
    __table_args__ = (
        UniqueConstraint(
            "request_id", "account_type_id", name="uq_request_accounts_pair"
        ),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    request_id: Mapped[int] = mapped_column(
        BigInteger,
        ForeignKey(
            "public.user_requests.id",
            ondelete="CASCADE",
            name="fk_request_accounts_request",
        ),
        nullable=False,
    )
    account_type_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey(
            "public.account_types.id",
            ondelete="RESTRICT",
            name="fk_request_accounts_account_type",
        ),
        nullable=False,
    )
    raw_value: Mapped[str] = mapped_column(
        Text, nullable=False, server_default=text("'Y'")
    )
    provisioned_username: Mapped[str | None] = mapped_column(Text, nullable=True)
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

    request: Mapped[UserRequest] = relationship(back_populates="accounts")


class RequestStatusHistory(Base):
    __tablename__ = "request_status_history"

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    request_id: Mapped[int] = mapped_column(
        BigInteger,
        ForeignKey(
            "public.user_requests.id",
            ondelete="CASCADE",
            name="fk_req_status_history_request",
        ),
        nullable=False,
    )
    from_status: Mapped[str | None] = mapped_column(Text, nullable=True)
    to_status: Mapped[str] = mapped_column(Text, nullable=False)
    changed_by: Mapped[int | None] = mapped_column(
        Integer,
        ForeignKey(
            "public.system_users.id",
            ondelete="SET NULL",
            name="fk_req_status_history_changed_by",
        ),
        nullable=True,
    )
    changed_by_username: Mapped[str | None] = mapped_column(Text, nullable=True)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    changed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=text("CURRENT_TIMESTAMP"),
    )

    request: Mapped[UserRequest] = relationship(back_populates="status_history")


class RequestAuditTrail(Base):
    __tablename__ = "request_audit_trails"
    __table_args__ = (
        Index("idx_request_audit_trails_ref_no", "ref_no", "seq"),
        Index("idx_request_audit_trails_request_id", "request_id", "seq"),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    request_id: Mapped[int] = mapped_column(
        BigInteger,
        ForeignKey(
            "public.user_requests.id",
            ondelete="CASCADE",
            name="fk_request_audit_trails_request",
        ),
        nullable=False,
    )
    ref_no: Mapped[str] = mapped_column(Text, nullable=False)
    seq: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text("1"))
    action_by: Mapped[str] = mapped_column(
        Text, nullable=False, server_default=text("''")
    )
    action: Mapped[str] = mapped_column(Text, nullable=False, server_default=text("''"))
    status: Mapped[str] = mapped_column(Text, nullable=False, server_default=text("''"))
    comment: Mapped[str] = mapped_column(
        Text, nullable=False, server_default=text("''")
    )
    action_at: Mapped[str] = mapped_column(
        Text, nullable=False, server_default=text("''")
    )
    raw_data: Mapped[str] = mapped_column(
        Text, nullable=False, server_default=text("''")
    )
    synced_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=text("CURRENT_TIMESTAMP"),
    )

    request: Mapped[UserRequest] = relationship(back_populates="audit_trails")


class RequestAssignee(Base):
    __tablename__ = "request_assignees"
    __table_args__ = (
        UniqueConstraint("request_id", "user_id", name="uq_request_assignees_pair"),
        CheckConstraint(
            "assignment_source IN ('auto', 'manual')",
            name="source",
        ),
        Index("idx_request_assignees_user_request", "user_id", "request_id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    request_id: Mapped[int] = mapped_column(
        BigInteger,
        ForeignKey(
            "public.user_requests.id",
            ondelete="CASCADE",
            name="fk_request_assignees_request",
        ),
        nullable=False,
    )
    user_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey(
            "public.system_users.id",
            ondelete="CASCADE",
            name="fk_request_assignees_user",
        ),
        nullable=False,
    )
    assignment_source: Mapped[str] = mapped_column(
        Text, nullable=False, server_default=text("'auto'")
    )
    assigned_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=text("CURRENT_TIMESTAMP"),
    )

    request: Mapped[UserRequest] = relationship(back_populates="assignees")
