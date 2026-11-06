from pydantic import BaseModel


class UserInfo(BaseModel):
    id: int
    username: str
    full_name: str | None = None
    role: str
    must_change_password: bool
    is_active: bool
    created_at: str | None = None


class TokenData(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user: UserInfo


class LoginRequest(BaseModel):
    username: str
    password: str


class ChangePasswordRequest(BaseModel):
    new_password: str
    confirm_password: str


class RefreshTokenRequest(BaseModel):
    refresh_token: str | None = None
