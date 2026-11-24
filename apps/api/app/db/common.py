"""Shared constants and value-normalization helpers."""

import ipaddress
import re
import uuid
from typing import Any

from ..form_parser import normalize_thai_text

COLUMNS = [
    "Ref No",
    "ประเภทการขอ",
    "ชื่อผู้ขอ (ภาษาไทย)",
    "ชื่อผู้ขอ (ภาษาอังกฤษ)",
    "รหัสพนักงานผู้ขอ",
    "เลขที่บัตรประชาชน",
    "ตำแหน่ง",
    "สังกัด",
    "ฝ่าย",
    "แผนก",
    "Domain Phyathai (AD)",
    "E-mail (มีค่าใช้จ่าย)",
    "External Web App",
    "Internet",
    "VPN (เฉพาะรังสีแพทย์)",
    "ข้อมูลเพิ่มเติม",
    "ชื่อผู้เขียน (ภาษาไทย)",
    "ชื่อผู้เขียน (ภาษาอังกฤษ)",
    "รหัสพนักงานผู้เขียน",
]

ACCOUNT_TYPE_KEY_MAP = {
    "AD": "Domain Phyathai (AD)",
    "EMAIL": "E-mail (มีค่าใช้จ่าย)",
    "EXT_WEB_APP": "External Web App",
    "INTERNET": "Internet",
    "VPN": "VPN (เฉพาะรังสีแพทย์)",
}

VALID_REQ_TYPES = (
    "ขอ Username",
    "ขอ Reset Password",
    "ขอเพิ่ม/เปลี่ยนสิทธิ์",
    "ขอยกเลิกผู้ใช้",
    "ไม่ระบุ",
)


def _clean_text(val: Any) -> str | None:
    """Converts blank strings, dashes, and placeholder nulls to None."""
    if val is None:
        return None
    s = str(val).strip()
    if (
        not s
        or re.fullmatch(r"[-—_]+", s)
        or s.lower() in ("no data", "n/a", "none", "null")
    ):
        return None
    return s


def _clean_emp_id(val: Any) -> str | None:
    s = _clean_text(val)
    if not s or re.fullmatch(r"0+", s):
        return None
    return s


def _normalize_req_type(val: Any) -> str:
    s = normalize_thai_text(val) if val else ""
    s = s.strip()
    return s if s in VALID_REQ_TYPES else "ไม่ระบุ"


def _coerce_uuid_str(val: str | None) -> str:
    s = (val or "").strip()
    try:
        return str(uuid.UUID(s))
    except Exception:
        return str(uuid.uuid5(uuid.NAMESPACE_DNS, f"automate:{s or uuid.uuid4().hex}"))


def _safe_inet(ip_address: str | None) -> str | None:
    s = (ip_address or "").strip()
    if not s or s.lower() == "internal":
        return None
    try:
        return str(ipaddress.ip_address(s))
    except ValueError:
        return None


def natural_sort_key(ref_no: str):
    """Generates a sorting key for Ref No like ITUPTP-26-00499."""
    if not ref_no:
        return ("", [])
    nums = [int(n) for n in re.findall(r"\d+", ref_no)]
    return (ref_no, nums)
