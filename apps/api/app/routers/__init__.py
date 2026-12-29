from .auth import router as auth_router
from .export import router as export_router
from .hospitals import router as hospitals_router
from .logs import router as logs_router
from .requests import router as requests_router
from .settings import router as settings_router
from .sync import router as sync_router
from .sync_patterns import router as sync_patterns_router
from .upload import router as upload_router
from .urgent import router as urgent_router
from .users import router as users_router

__all__ = [
    "auth_router",
    "export_router",
    "hospitals_router",
    "logs_router",
    "requests_router",
    "settings_router",
    "sync_patterns_router",
    "sync_router",
    "upload_router",
    "urgent_router",
    "users_router",
]
