"""Shared internal TypedDict definitions for backend layers."""

from typing import TypedDict


class CurrentUser(TypedDict, total=False):
    id: int
    username: str
    full_name: str | None
    role: str
    must_change_password: bool | int
    is_active: bool | int
    hospital_codes: list[str]
    hospitals: list[dict[str, str]]
    session_id: str
