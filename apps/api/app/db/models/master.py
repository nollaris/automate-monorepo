"""Master tables: hospitals, account_types, system_users, user_hospitals."""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import (
    BigInteger,
    Boolean,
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
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.orm import Mapped, mapped_column, relationship

from ..base import Base


class Hospital(Base):
    __tablename__ = "hospitals"
    __table_args__ = (
        UniqueConstraint("code", name="uq_hospitals_code"),
        UniqueConstraint("name_th", name="uq_hospitals_name_th"),
        CheckConstraint(
            "code = upper(btrim(code)) AND btrim(code) <> ''",
            name="code_format",
        ),
        CheckConstraint("btrim(name_th) <> ''", name="name_th_not_blank"),
        CheckConstraint(
            "name_en IS NULL OR btrim(name_en) <> ''",
            name="name_en_not_blank",
        ),
        CheckConstraint(
            "hospital_group IN ('phyathai', 'paolo', 'prasit', 'other')",
            name="group",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, Identity(always=True), primary_key=True)
    code: Mapped[str] = mapped_column(Text, nullable=False)
    name_th: Mapped[str] = mapped_column(Text, nullable=False)
    name_en: Mapped[str | None] = mapped_column(Text, nullable=True)
    hospital_group: Mapped[str] = mapped_column(Text, nullable=False)
    name_patterns: Mapped[list[str]] = mapped_column(
        ARRAY(Text), nullable=False, server_default=text("'{}'::TEXT[]")
    )
    ref_no_patterns: Mapped[list[str]] = mapped_column(
        ARRAY(Text), nullable=False, server_default=text("'{}'::TEXT[]")
    )
    is_active: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("TRUE")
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

    user_links: Mapped[list[UserHospital]] = relationship(
        back_populates="hospital", cascade="all, delete-orphan"
    )


class AccountType(Base):
    __tablename__ = "account_types"
    __table_args__ = (
        UniqueConstraint("code", name="uq_account_types_code"),
        UniqueConstraint("name_th", name="uq_account_types_name_th"),
        CheckConstraint(
            "code = upper(btrim(code)) AND btrim(code) <> ''",
            name="code_format",
        ),
        CheckConstraint("btrim(name_th) <> ''", name="name_th_not_blank"),
        CheckConstraint(
            "name_en IS NULL OR btrim(name_en) <> ''",
            name="name_en_not_blank",
        ),
        CheckConstraint("sort_order >= 0", name="sort_order"),
    )

    id: Mapped[int] = mapped_column(Integer, Identity(always=True), primary_key=True)
    code: Mapped[str] = mapped_column(Text, nullable=False)
    name_th: Mapped[str] = mapped_column(Text, nullable=False)
    name_en: Mapped[str | None] = mapped_column(Text, nullable=True)
    sort_order: Mapped[int] = mapped_column(
        SmallInteger, nullable=False, server_default=text("0")
    )
    is_active: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("TRUE")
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


class SystemUser(Base):
    __tablename__ = "system_users"
    __table_args__ = (
        UniqueConstraint("username", name="uq_system_users_username"),
        CheckConstraint(
            "username = lower(btrim(username)) AND btrim(username) <> ''",
            name="username_lower",
        ),
        CheckConstraint(
            "btrim(password_hash) <> ''",
            name="password_hash_not_blank",
        ),
        CheckConstraint(
            "full_name IS NULL OR btrim(full_name) <> ''",
            name="full_name_not_blank",
        ),
        CheckConstraint(
            "role IN ('admin', 'operator', 'audit')",
            name="role",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, Identity(always=True), primary_key=True)
    username: Mapped[str] = mapped_column(Text, nullable=False)
    password_hash: Mapped[str] = mapped_column(Text, nullable=False)
    full_name: Mapped[str | None] = mapped_column(Text, nullable=True)
    role: Mapped[str] = mapped_column(Text, nullable=False)
    must_change_password: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("TRUE")
    )
    is_active: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("TRUE")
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

    hospital_links: Mapped[list[UserHospital]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )


class UserHospital(Base):
    __tablename__ = "user_hospitals"
    __table_args__ = (
        UniqueConstraint("user_id", "hospital_id", name="uq_user_hospitals_pair"),
        Index("idx_user_hospitals_hospital_user", "hospital_id", "user_id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    user_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey(
            "public.system_users.id", ondelete="CASCADE", name="fk_user_hospitals_user"
        ),
        nullable=False,
    )
    hospital_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey(
            "public.hospitals.id", ondelete="CASCADE", name="fk_user_hospitals_hospital"
        ),
        nullable=False,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=text("CURRENT_TIMESTAMP"),
    )

    user: Mapped[SystemUser] = relationship(back_populates="hospital_links")
    hospital: Mapped[Hospital] = relationship(back_populates="user_links")
