"""Domain exceptions mapped to the API error envelope by `error_handlers`."""


class AppError(Exception):
    """Base class for expected, client-facing domain errors."""

    status_code: int = 500
    error_code: str = "INTERNAL_SERVER_ERROR"
    default_message: str = "Internal server error"

    def __init__(self, message: str | None = None, *, details: object | None = None):
        self.message = message or self.default_message
        self.details = details
        super().__init__(self.message)


class ValidationError(AppError, ValueError):
    """Invalid input or violated business rule (HTTP 400)."""

    status_code = 400
    error_code = "BAD_REQUEST"
    default_message = "Invalid request"


class AuthenticationError(AppError):
    status_code = 401
    error_code = "UNAUTHORIZED"
    default_message = "Authentication required"


class AuthorizationError(AppError):
    status_code = 403
    error_code = "FORBIDDEN"
    default_message = "You do not have permission to perform this action"


class NotFoundError(AppError):
    status_code = 404
    error_code = "NOT_FOUND"
    default_message = "Resource not found"


class ConflictError(AppError):
    """Operation conflicts with current state (HTTP 409)."""

    status_code = 409
    error_code = "CONFLICT"
    default_message = "Operation conflicts with current state"


class TooManyRequestsError(AppError):
    """Rate limit or queue capacity exceeded (HTTP 429)."""

    status_code = 429
    error_code = "TOO_MANY_REQUESTS"
    default_message = "Too many requests"


class ExternalServiceError(AppError):
    """Upstream portal/service failure (HTTP 502)."""

    status_code = 502
    error_code = "EXTERNAL_SERVICE_ERROR"
    default_message = "External service error"


class DatabaseOperationError(AppError):
    """Unexpected database failure; internal details are never exposed (HTTP 500)."""

    status_code = 500
    error_code = "INTERNAL_SERVER_ERROR"
    default_message = "Database operation failed"
