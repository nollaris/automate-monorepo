"""SQLAlchemy 2.0 ORM models registry (importing this registers all 22 tables on Base.metadata)."""

from .audit import AuditLog
from .auth import RefreshToken, UserSession
from .master import AccountType, Hospital, SystemUser, UserHospital
from .requests import (
    RequestAccount,
    RequestAssignee,
    RequestAuditTrail,
    RequestHospital,
    RequestStatusHistory,
    UserRequest,
)
from .sync import (
    AutoSyncSettings,
    LogRetentionSettings,
    SyncHistory,
    SyncJobLog,
    SyncPattern,
)
from .urgent import (
    UrgentMatchLink,
    UrgentRequest,
    UrgentRequestAccount,
    UrgentRequestAssignee,
    UrgentRequestHospital,
)

__all__ = [
    "AccountType",
    "AuditLog",
    "AutoSyncSettings",
    "Hospital",
    "LogRetentionSettings",
    "RefreshToken",
    "RequestAccount",
    "RequestAssignee",
    "RequestAuditTrail",
    "RequestHospital",
    "RequestStatusHistory",
    "SyncHistory",
    "SyncJobLog",
    "SyncPattern",
    "SystemUser",
    "UrgentMatchLink",
    "UrgentRequest",
    "UrgentRequestAccount",
    "UrgentRequestAssignee",
    "UrgentRequestHospital",
    "UserHospital",
    "UserRequest",
    "UserSession",
]
