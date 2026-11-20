from pydantic import BaseModel


class UserResponse(BaseModel):
    id: int
    username: str
    full_name: str | None = None
    role: str
    must_change_password: bool
    is_active: bool
    hospital_codes: list[str] = []
    hospitals: list[dict[str, str]] = []
    created_at: str | None = None
    updated_at: str | None = None


class UserCreatedData(BaseModel):
    user_id: int
    username: str
    role: str


class UserResetPasswordData(BaseModel):
    user_id: int
    username: str
    temp_password: str
    must_change_password: bool


class UserCreateRequest(BaseModel):
    username: str
    password: str
    full_name: str | None = ""
    role: str = "operator"
    must_change_password: bool | None = True
    hospital_codes: list[str] = []


class UserUpdateRequest(BaseModel):
    full_name: str | None = ""
    role: str = "operator"
    is_active: bool = True
    hospital_codes: list[str] | None = None


class UserResetPasswordRequest(BaseModel):
    new_password: str
    must_change_password: bool | None = True
