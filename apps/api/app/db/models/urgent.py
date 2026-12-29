"""Urgent request ORM models."""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import (
    CHAR,
    BigInteger,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Identity,
    Index,
    Integer,
    SmallInteger,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import BYTEA
from sqlalchemy.orm import Mapped, mapped_column, relationship

from ..base import Base


class UrgentRequest(Base):
    __tablename__ = "urgent_requests"
    __table_args__ = (
        UniqueConstraint("urgent_code", name="uq_urgent_requests_code"),
        CheckConstraint("btrim(urgent_code) <> ''", name="code_not_blank"),
        CheckConstraint(
            "req_type IN ('ขอ Username', 'ขอ Reset Password', 'ขอเพิ่ม/เปลี่ยนสิทธิ์', 'ขอยกเลิกผู้ใช้', 'ไม่ระบุ')",
            name="req_type",
        ),
        CheckConstraint(
            "status IN ('pending', 'in_progress', 'completed', 'cancelled')",
            name="status",
        ),
        CheckConstraint(
            "match_status IN ('unmatched', 'needs_review', 'matched')",
            name="match_status",
        ),
        CheckConstraint(
            "pdf_size_bytes IS NULL OR pdf_size_bytes >= 0",
            name="pdf_size",
        ),
        CheckConstraint(
            "pdf_sha256 IS NULL OR pdf_sha256 ~ '^[0-9a-f]{64}$'",
            name="pdf_sha256",
        ),
        Index(
            "idx_urgent_requests_request_id_match",
            text("upper(btrim(request_id))"),
            postgresql_where=text("request_id IS NOT NULL AND btrim(request_id) <> ''"),
        ),
        Index(
            "idx_urgent_requests_status_created_at",
            "status",
            text("created_at DESC"),
        ),
        Index(
            "idx_urgent_requests_emp_match",
            "employee_id_norm",
            "req_type",
            postgresql_where=text(
                "match_status <> 'matched' AND employee_id_norm IS NOT NULL"
            ),
        ),
        Index(
            "idx_urgent_requests_pw_expires",
            "password_expires_at",
            postgresql_where=text("password_ciphertext IS NOT NULL"),
        ),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    urgent_code: Mapped[str] = mapped_column(Text, nullable=False)
    request_id: Mapped[str | None] = mapped_column(Text, nullable=True)
    req_type: Mapped[str] = mapped_column(
        Text, nullable=False, server_default=text("'ไม่ระบุ'")
    )
    name_th: Mapped[str | None] = mapped_column(Text, nullable=True)
    name_en: Mapped[str | None] = mapped_column(Text, nullable=True)
    employee_id: Mapped[str | None] = mapped_column(Text, nullable=True)
    employee_id_norm: Mapped[str | None] = mapped_column(Text, nullable=True)
    position: Mapped[str | None] = mapped_column(Text, nullable=True)
    department_affil: Mapped[str | None] = mapped_column(Text, nullable=True)
    division: Mapped[str | None] = mapped_column(Text, nullable=True)
    department: Mapped[str | None] = mapped_column(Text, nullable=True)
    provisioned_username: Mapped[str | None] = mapped_column(Text, nullable=True)
    provisioned_email: Mapped[str | None] = mapped_column(Text, nullable=True)
    additional_info: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(
        Text, nullable=False, server_default=text("'pending'")
    )
    match_status: Mapped[str] = mapped_column(
        Text, nullable=False, server_default=text("'unmatched'")
    )
    matched_request_id: Mapped[int | None] = mapped_column(
        BigInteger,
        ForeignKey(
            "public.user_requests.id",
            ondelete="SET NULL",
            name="fk_urgent_requests_matched_request",
        ),
        nullable=True,
    )
    matched_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    matched_by: Mapped[int | None] = mapped_column(
        Integer,
        ForeignKey(
            "public.system_users.id",
            ondelete="SET NULL",
            name="fk_urgent_requests_matched_by",
        ),
        nullable=True,
    )
    pdf_storage_key: Mapped[str | None] = mapped_column(Text, nullable=True)
    pdf_original_name: Mapped[str | None] = mapped_column(Text, nullable=True)
    pdf_size_bytes: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    pdf_sha256: Mapped[str | None] = mapped_column(CHAR(64), nullable=True)
    pdf_uploaded_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    password_ciphertext: Mapped[bytes | None] = mapped_column(BYTEA, nullable=True)
    password_key_version: Mapped[str | None] = mapped_column(Text, nullable=True)
    password_set_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    password_expires_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    password_purged_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_by: Mapped[int | None] = mapped_column(
        Integer,
        ForeignKey(
            "public.system_users.id",
            ondelete="SET NULL",
            name="fk_urgent_requests_created_by",
        ),
        nullable=True,
    )
    completed_by: Mapped[int | None] = mapped_column(
        Integer,
        ForeignKey(
            "public.system_users.id",
            ondelete="SET NULL",
            name="fk_urgent_requests_completed_by",
        ),
        nullable=True,
    )
    completed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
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

    hospitals: Mapped[list[UrgentRequestHospital]] = relationship(
        back_populates="urgent_request", cascade="all, delete-orphan"
    )
    accounts: Mapped[list[UrgentRequestAccount]] = relationship(
        back_populates="urgent_request", cascade="all, delete-orphan"
    )
    assignees: Mapped[list[UrgentRequestAssignee]] = relationship(
        back_populates="urgent_request", cascade="all, delete-orphan"
    )
    match_links: Mapped[list[UrgentMatchLink]] = relationship(
        back_populates="urgent_request", cascade="all, delete-orphan"
    )


class UrgentRequestHospital(Base):
    __tablename__ = "urgent_request_hospitals"
    __table_args__ = (
        UniqueConstraint(
            "urgent_request_id",
            "hospital_id",
            name="uq_urgent_request_hospitals_pair",
        ),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    urgent_request_id: Mapped[int] = mapped_column(
        BigInteger,
        ForeignKey(
            "public.urgent_requests.id",
            ondelete="CASCADE",
            name="fk_urgent_req_hospitals_urgent",
        ),
        nullable=False,
    )
    hospital_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey(
            "public.hospitals.id",
            ondelete="RESTRICT",
            name="fk_urgent_req_hospitals_hospital",
        ),
        nullable=False,
    )
    raw_label: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=text("CURRENT_TIMESTAMP"),
    )

    urgent_request: Mapped[UrgentRequest] = relationship(back_populates="hospitals")


class UrgentRequestAccount(Base):
    __tablename__ = "urgent_request_accounts"
    __table_args__ = (
        UniqueConstraint(
            "urgent_request_id",
            "account_type_id",
            name="uq_urgent_request_accounts_pair",
        ),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    urgent_request_id: Mapped[int] = mapped_column(
        BigInteger,
        ForeignKey(
            "public.urgent_requests.id",
            ondelete="CASCADE",
            name="fk_urgent_req_accounts_urgent",
        ),
        nullable=False,
    )
    account_type_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey(
            "public.account_types.id",
            ondelete="RESTRICT",
            name="fk_urgent_req_accounts_account_type",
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

    urgent_request: Mapped[UrgentRequest] = relationship(back_populates="accounts")


class UrgentRequestAssignee(Base):
    __tablename__ = "urgent_request_assignees"
    __table_args__ = (
        UniqueConstraint(
            "urgent_request_id",
            "user_id",
            name="uq_urgent_request_assignees_pair",
        ),
        CheckConstraint(
            "assignment_source IN ('auto', 'manual')",
            name="urgent_req_assignees_source",
        ),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    urgent_request_id: Mapped[int] = mapped_column(
        BigInteger,
        ForeignKey(
            "public.urgent_requests.id",
            ondelete="CASCADE",
            name="fk_urgent_req_assignees_urgent",
        ),
        nullable=False,
    )
    user_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey(
            "public.system_users.id",
            ondelete="CASCADE",
            name="fk_urgent_req_assignees_user",
        ),
        nullable=False,
    )
    assignment_source: Mapped[str] = mapped_column(
        Text, nullable=False, server_default=text("'manual'")
    )
    assigned_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=text("CURRENT_TIMESTAMP"),
    )

    urgent_request: Mapped[UrgentRequest] = relationship(back_populates="assignees")


class UrgentMatchLink(Base):
    __tablename__ = "urgent_match_links"
    __table_args__ = (
        UniqueConstraint(
            "urgent_request_id",
            "request_id",
            name="uq_urgent_match_links_pair",
        ),
        CheckConstraint(
            "link_status IN ('suggested', 'confirmed', 'rejected', 'unlinked')",
            name="status",
        ),
        Index(
            "uq_urgent_match_confirmed_request",
            "request_id",
            unique=True,
            postgresql_where=text("link_status = 'confirmed'"),
        ),
        Index(
            "uq_urgent_match_confirmed_urgent",
            "urgent_request_id",
            unique=True,
            postgresql_where=text("link_status = 'confirmed'"),
        ),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    urgent_request_id: Mapped[int] = mapped_column(
        BigInteger,
        ForeignKey(
            "public.urgent_requests.id",
            ondelete="CASCADE",
            name="fk_urgent_match_links_urgent",
        ),
        nullable=False,
    )
    request_id: Mapped[int] = mapped_column(
        BigInteger,
        ForeignKey(
            "public.user_requests.id",
            ondelete="CASCADE",
            name="fk_urgent_match_links_request",
        ),
        nullable=False,
    )
    link_status: Mapped[str] = mapped_column(Text, nullable=False)
    match_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    match_score: Mapped[int] = mapped_column(
        SmallInteger, nullable=False, server_default=text("0")
    )
    decided_by: Mapped[int | None] = mapped_column(
        Integer,
        ForeignKey(
            "public.system_users.id",
            ondelete="SET NULL",
            name="fk_urgent_match_links_decided_by",
        ),
        nullable=True,
    )
    decided_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=text("CURRENT_TIMESTAMP"),
    )

    urgent_request: Mapped[UrgentRequest] = relationship(back_populates="match_links")
