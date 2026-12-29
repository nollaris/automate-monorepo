"""HTML, JsonForm, and DataTables parsers for Automate portal responses."""

import logging
import re
from typing import Any
from urllib.parse import urljoin

from bs4 import BeautifulSoup

from ...parsers.pdf_form import COLUMNS

logger = logging.getLogger("automate_sync_service")


def _clean_jsonform_text(val: str) -> str:
    """Normalizes JsonForm field values (e.g. trims trailing '/ -' placeholders)."""
    s = re.sub(r"\s+", " ", (val or "")).strip()
    s = re.sub(r"\s*/\s*-\s*$", "", s).strip()
    return "" if s == "-" else s


def _apply_infra_token(record: dict[str, str], text: str) -> None:
    """Maps an INFRA system label or token onto the standard 5 INFRA columns."""
    if not text:
        return
    if "AD" in text or "Domain" in text:
        record["Domain Phyathai (AD)"] = "Y"
    if "Internet" in text:
        record["Internet"] = "Y"
    if "E-mail" in text or "Email" in text:
        record["E-mail (มีค่าใช้จ่าย)"] = "Y"
    if "External" in text or "Web" in text:
        record["External Web App"] = "Y"
    if "VPN" in text:
        record["VPN (เฉพาะรังสีแพทย์)"] = "Y"


def _apply_request_type(
    record: dict[str, str],
    field_vals: dict[str, str],
    checked_items: list[tuple[str, str, str]],
) -> None:
    """Maps JsonForm S04_Requestion value or checked item to canonical request type."""
    req_raw = field_vals.get("S04_Requestion", "")
    if not req_raw:
        for n, lbl, v in checked_items:
            if "S04_Requestion" in n:
                req_raw = v or lbl
                break
    if not req_raw:
        return
    rl = req_raw.lower()
    if "reset" in rl:
        record["ประเภทการขอ"] = "ขอ Reset Password"
    elif "username" in rl:
        record["ประเภทการขอ"] = "ขอ Username"
    elif any(k in req_raw for k in ["เพิ่มสิทธิ์", "เปลี่ยนสิทธิ์", "ขอสิทธิ์"]):
        record["ประเภทการขอ"] = "ขอเพิ่ม/เปลี่ยนสิทธิ์"
    elif any(k in req_raw for k in ["ยกเลิก", "ลบ"]):
        record["ประเภทการขอ"] = "ขอยกเลิกผู้ใช้"


def _apply_infra_entitlements(
    record: dict[str, str],
    field_vals: dict[str, str],
    checked_items: list[tuple[str, str, str]],
) -> None:
    """Applies INFRA entitlement flags from field values and checked controls."""
    for key in ("SystemInfra", "ApproveSystemINFRA", "SystemAllApprove"):
        for token in field_vals.get(key, "").split(","):
            _apply_infra_token(record, token.strip())
    for n, lbl, v in checked_items:
        if "SystemInfra" in n or any(
            k in f"{lbl} {v}"
            for k in ("Domain", "E-mail", "Email", "External", "Internet", "VPN")
        ):
            _apply_infra_token(record, f"{lbl} {v}")


def _build_detail_with_submitter(
    field_vals: dict[str, str],
    requester_fields: dict[str, str],
    is_acting_on_behalf: bool,
) -> str:
    """Combines S04_Detail with proxy submitter attribution when acting on behalf."""
    detail_val = _clean_jsonform_text(field_vals.get("S04_Detail", ""))
    if not is_acting_on_behalf:
        return detail_val
    sub_name = requester_fields.get("ชื่อผู้ขอ (ภาษาไทย)") or requester_fields.get(
        "ชื่อผู้ขอ (ภาษาอังกฤษ)", ""
    )
    sub_id = requester_fields.get("รหัสพนักงานผู้ขอ", "")
    sub_parts = []
    if sub_name:
        sub_parts.append(sub_name)
    if sub_id:
        sub_parts.append(f"รหัสพนักงาน: {sub_id}")
    if not sub_parts:
        return detail_val
    submitter_str = (
        f"ยื่นคำขอแทนโดย: {' ('.join(sub_parts)}{')' if len(sub_parts) > 1 else ''}"
    )
    if not detail_val:
        return submitter_str
    if submitter_str not in detail_val:
        return f"{detail_val} ({submitter_str})"
    return detail_val


def _clean_html_field(raw_str: str) -> str:
    """Strips trailing sibling labels and punctuation from fallback HTML field text."""
    s = raw_str.strip()
    for stop_word in (
        "ฝ่าย",
        "แผนก",
        "สังกัด",
        "ตำแหน่ง",
        "เบอร์โทร",
        "E-mail",
        "Email",
        "Code แผนก",
        "ระบุผู้อนุมัติ",
        "Domain",
        "Internet",
        "VPN",
    ):
        if stop_word in s:
            s = s.split(stop_word)[0].strip()
    return re.sub(r"^[:\-\s/]+|[:\-\s/]+$", "", s).strip()


def _extract_jsonform_fields(
    soup: BeautifulSoup,
    dom_controls: list[dict[str, Any]] | None,
    record: dict[str, str],
    hospital_hint: str,
) -> bool:
    """
    Extracts structured fields when the HTML comes from the Automate JsonForm
    card/endpoint (inputs like EmpID, S02_NameTH, RequestReplace, SystemInfra, etc.).
    Returns True if JsonForm controls were detected and applied.
    """
    field_vals: dict[str, str] = {}
    checked_items: list[tuple[str, str, str]] = []

    def _find_label(el) -> str:
        el_id = el.get("id")
        if el_id:
            lbl = soup.find("label", {"for": el_id})
            if lbl:
                return lbl.get_text(" ", strip=True)
        parent_lbl = el.find_parent("label")
        if parent_lbl:
            return parent_lbl.get_text(" ", strip=True)
        fg = el.find_parent(class_="form-group")
        if fg:
            lbl = fg.find(["label", "span"], class_=re.compile(r"control-label|label"))
            if lbl:
                return lbl.get_text(" ", strip=True)
        return ""

    for el in soup.find_all(["input", "textarea", "select"]):
        name = (el.get("name") or el.get("id") or "").strip()
        tag = el.name.lower()
        etype = (el.get("type") or "").lower()

        if etype in ("checkbox", "radio"):
            if el.has_attr("checked"):
                checked_items.append(
                    (name, _find_label(el), (el.get("value") or "").strip())
                )
            continue

        val = ""
        if tag == "textarea":
            val = el.get_text() or ""
        elif tag == "select":
            opt = el.find("option", selected=True)
            if opt:
                val = opt.get_text(" ", strip=True)
        else:
            val = el.get("value") or ""

        val = val.strip()
        if name and val and val != "กรุณาระบุ":
            field_vals[name] = val

    if dom_controls:
        for ctrl in dom_controls:
            name = (ctrl.get("name") or "").strip()
            ctype = (ctrl.get("type") or "").lower()
            val = (ctrl.get("value") or "").strip()
            label = (ctrl.get("label") or "").strip()
            checked = bool(ctrl.get("checked"))
            if ctype in ("checkbox", "radio"):
                if checked:
                    checked_items.append((name, label, val))
            elif name and val and val != "กรุณาระบุ":
                field_vals[name] = val

    jsonform_markers = {
        "requestnoData",
        "EmpID",
        "EmpName",
        "S02_NameTH",
        "S02_ID",
        "S04_Requestion",
        "SystemInfra",
        "S04_Detail",
    }
    if not any(k in field_vals for k in jsonform_markers):
        return False

    if field_vals.get("requestnoData"):
        record["Ref No"] = field_vals["requestnoData"]

    is_acting_on_behalf = (
        field_vals.get("RequestReplace", "").lower() == "true"
        or any(
            n == "checkbox-RequestReplace" or "ขอแทน" in lbl
            for n, lbl, _ in checked_items
        )
        or any(
            bool(field_vals.get(k))
            for k in ("S02_NameTH", "S02_NameENG", "S02_ID", "S02_IDCard")
        )
    )

    requester_fields = {
        "รหัสพนักงานผู้ขอ": _clean_jsonform_text(field_vals.get("EmpID", "")),
        "ชื่อผู้ขอ (ภาษาไทย)": _clean_jsonform_text(field_vals.get("EmpName", "")),
        "ชื่อผู้ขอ (ภาษาอังกฤษ)": _clean_jsonform_text(field_vals.get("EmpNameENG", "")),
        "ตำแหน่ง": _clean_jsonform_text(field_vals.get("EmpPosition", "")),
        "สังกัด": _clean_jsonform_text(field_vals.get("EmpHospital", "")),
        "ฝ่าย": _clean_jsonform_text(field_vals.get("EmpDivision", "")),
        "แผนก": _clean_jsonform_text(field_vals.get("EmpDepName", "")),
    }

    raw_s02_cid = re.sub(r"\D", "", field_vals.get("S02_IDCard", ""))
    proxy_fields = {
        "รหัสพนักงานผู้ขอ": _clean_jsonform_text(field_vals.get("S02_ID", "")),
        "ชื่อผู้ขอ (ภาษาไทย)": _clean_jsonform_text(field_vals.get("S02_NameTH", "")),
        "ชื่อผู้ขอ (ภาษาอังกฤษ)": _clean_jsonform_text(field_vals.get("S02_NameENG", "")),
        "เลขที่บัตรประชาชน": raw_s02_cid if len(raw_s02_cid) == 13 else "",
        "ตำแหน่ง": _clean_jsonform_text(field_vals.get("S02_Position", "")),
        "สังกัด": _clean_jsonform_text(
            field_vals.get("S02_Under._Display") or field_vals.get("S02_Under", "")
        ),
        "ฝ่าย": _clean_jsonform_text(
            field_vals.get("S02_Side._Display")
            or field_vals.get("S02_Side")
            or field_vals.get("S02_Part._Display")
            or field_vals.get("S02_Part", "")
        ),
        "แผนก": _clean_jsonform_text(
            field_vals.get("S02_Department._Display")
            or field_vals.get("S02_Department")
            or field_vals.get("S02_Unit._Display")
            or field_vals.get("S02_Unit", "")
        ),
    }

    if is_acting_on_behalf and any(proxy_fields.values()):
        person = dict(proxy_fields)
        for k, req_val in requester_fields.items():
            if not person.get(k) and req_val:
                person[k] = req_val
    else:
        person = dict(requester_fields)
        if proxy_fields.get("เลขที่บัตรประชาชน"):
            person["เลขที่บัตรประชาชน"] = proxy_fields["เลขที่บัตรประชาชน"]

    for k, v in person.items():
        if v:
            record[k] = v

    _apply_request_type(record, field_vals, checked_items)
    _apply_infra_entitlements(record, field_vals, checked_items)

    detail_val = _build_detail_with_submitter(
        field_vals, requester_fields, is_acting_on_behalf
    )
    if detail_val:
        record["ข้อมูลเพิ่มเติม"] = detail_val

    # Selected hospitals from checkboxes
    selected_hospitals: list[str] = []
    for n, lbl, _ in checked_items:
        if n.startswith("checkbox-Hospital") and lbl:
            selected_hospitals.append(lbl)
    if selected_hospitals:
        unique_hosps = list(dict.fromkeys(selected_hospitals))
        hosp_str = ", ".join(unique_hosps)
        record["โรงพยาบาล"] = hosp_str
        record["hospital"] = hosp_str
    elif hospital_hint:
        record["โรงพยาบาล"] = hospital_hint
        record["hospital"] = hospital_hint

    return True


def parse_printable_html(
    html_text: str,
    hospital_hint: str = "",
    dom_controls: list[dict[str, Any]] | None = None,
) -> dict[str, str]:
    """
    Extracts request form fields directly from Modal / JsonForm / Printable HTML
    using BeautifulSoup and optional live DOM control states, matching the
    standard 16 columns.
    """
    soup = BeautifulSoup(html_text, "html.parser")
    record: dict[str, str] = {col: "" for col in COLUMNS}
    record["hospital"] = hospital_hint
    record["โรงพยาบาล"] = hospital_hint

    if _extract_jsonform_fields(soup, dom_controls, record, hospital_hint):
        return record

    text = soup.get_text(separator="\n")

    # Ref No pattern: e.g. ITUPTP-26-00499 or similar
    ref_match = re.search(
        r"(?:Ref\s*No\.?|Request\s*No\.?|เลขที่(?:คำขอ|อ้างอิง)?)\s*[:.]?\s*([A-Za-z0-9_-]{5,30})",
        text,
        re.I,
    )
    if ref_match:
        record["Ref No"] = ref_match.group(1).strip()
    else:
        for td in soup.find_all(["td", "th", "span", "div"]):
            val = td.get_text(strip=True)
            if re.match(r"^[A-Za-z]{3,8}-\d{2}-\d{4,8}$", val):
                record["Ref No"] = val
                break

    # Employee ID: 4-12 digits
    emp_match = re.search(
        r"(?:รหัสพนักงาน(?:ผู้ขอ)?|Emp(?:\.|loyee)?\s*ID)\s*[:.]?\s*(\d{4,12})",
        text,
        re.I,
    )
    if emp_match:
        record["รหัสพนักงานผู้ขอ"] = emp_match.group(1).strip()

    # Thai Name: Supports titles/prefixes (นาย/นางสาว/นพ./พญ./ดร.), compound words, and spaced labels
    th_name_match = re.search(
        r"(?:ชื่อ\s*[-–]?\s*(?:นาม)?สกุล|ชื่อผู้ขอ(?:ใช้งาน)?|ชื่อพนักงาน)\s*(?:\(\s*ภาษาไทย\s*\))?\s*[:.]?\s*"
        r"((?:นาย|นางสาว|นาง|นพ\.|พญ\.|ดร\.|ทพ\.|ทพญ\.|ภก\.|ภญ\.|[ก-๙]{2,})[^\n\r<]{2,60})",
        text,
    )
    if th_name_match:
        raw_th = th_name_match.group(1).strip()
        for stop_word in [
            "รหัสพนักงาน",
            "Emp",
            "ตำแหน่ง",
            "เลขที่บัตร",
            "Citizen",
            "Name",
            "สังกัด",
            "ฝ่าย",
            "แผนก",
            "E-mail",
            "Email",
            "เลือกโรงพยาบาล",
        ]:
            if stop_word in raw_th:
                raw_th = raw_th.split(stop_word)[0].strip()
        record["ชื่อผู้ขอ (ภาษาไทย)"] = re.sub(r"[:\-\s]+$", "", raw_th).strip()

    # English Name: Supports full names and spaced labels
    en_name_match = re.search(
        r"(?:Name\s*[-–]?\s*Surname|Full\s*Name|Name\s*\(\s*English\s*\)|ชื่อผู้ขอ\s*\(\s*ภาษาอังกฤษ\s*\)|ชื่อ\s*[-–]?\s*(?:นาม)?สกุล\s*\(\s*ภาษาอังกฤษ\s*\))\s*[:.]?\s*"
        r"([A-Za-z.]{2,}(?:\s+[A-Za-z.]{2,}){1,5})",
        text,
        re.I,
    )
    if en_name_match:
        raw_en = en_name_match.group(1).strip()
        for stop_word in [
            "Emp",
            "Position",
            "Citizen",
            "Department",
            "Division",
            "Ref",
            "Hospital",
        ]:
            if stop_word in raw_en:
                raw_en = raw_en.split(stop_word)[0].strip()
        record["ชื่อผู้ขอ (ภาษาอังกฤษ)"] = re.sub(r"[:\-\s]+$", "", raw_en).strip()

    # Citizen ID: 13 digits
    cid_match = re.search(
        r"(?:เลขที่บัตรประชาชน|เลขประจำตัวประชาชน|Citizen\s*ID)\s*[:.]?\s*(\d[\d\-\s]{11,18}\d)",
        text,
        re.I,
    )
    if cid_match:
        clean_cid = re.sub(r"\D", "", cid_match.group(1))
        if len(clean_cid) == 13:
            record["เลขที่บัตรประชาชน"] = clean_cid

    clean_html_field = _clean_html_field

    pos_match = re.search(r"ตำแหน่ง\s*[:.]?\s*([^\n\r,]+)", text)
    if pos_match:
        record["ตำแหน่ง"] = clean_html_field(pos_match.group(1))

    affil_match = re.search(r"สังกัด(?:\s*/\s*ฝ่าย)?\s*[:.]?\s*([^\n\r,]+)", text)
    if affil_match:
        record["สังกัด"] = clean_html_field(affil_match.group(1))

    div_match = re.search(r"ฝ่าย(?:\s*/\s*(?:ส่วน|งาน))?\s*[:.]?\s*([^\n\r,]+)", text)
    if div_match:
        record["ฝ่าย"] = clean_html_field(div_match.group(1))

    dept_match = re.search(r"แผนก(?:\s*/\s*(?:คลินิก|หน่วย))?\s*[:.]?\s*([^\n\r,]+)", text)
    if dept_match:
        record["แผนก"] = clean_html_field(dept_match.group(1))

    sec_match = re.search(r"ส่วน(?:\s*/\s*งาน)?\s*[:.]?\s*([^\n\r,]+)", text)
    raw_sec = clean_html_field(sec_match.group(1)) if sec_match else ""

    # Priority hierarchy for ฝ่าย (Division): ฝ่าย > แผนก > ส่วน
    raw_div = record.get("ฝ่าย", "")
    raw_dept = record.get("แผนก", "")
    if raw_div:
        record["ฝ่าย"] = raw_div
    elif raw_dept:
        record["ฝ่าย"] = raw_dept
    elif raw_sec:
        record["ฝ่าย"] = raw_sec

    # Request Type from Radio/Checkbox or Text
    req_type = ""
    for cb in soup.find_all("input", {"type": ["checkbox", "radio"]}):
        is_checked = cb.has_attr("checked") or cb.get("value") in ("1", "true", "on")
        lbl_text = ""
        parent = cb.parent
        if parent:
            lbl_text = parent.get_text(strip=True)
        if not lbl_text and cb.get("id"):
            lbl = soup.find("label", {"for": cb.get("id")})
            if lbl:
                lbl_text = lbl.get_text(strip=True)
        if is_checked and lbl_text:
            if "Username" in lbl_text:
                req_type = "ขอ Username"
                break
            elif "Reset" in lbl_text:
                req_type = "ขอ Reset Password"
                break
            elif any(k in lbl_text for k in ["เพิ่มสิทธิ์", "เปลี่ยนสิทธิ์", "ขอสิทธิ์"]):
                req_type = "ขอเพิ่ม/เปลี่ยนสิทธิ์"
                break
            elif any(k in lbl_text for k in ["ยกเลิก", "ลบ"]):
                req_type = "ขอยกเลิกผู้ใช้"
                break

    if not req_type:
        from ..form_parser import CHECK_REGEX

        for type_name, pats in [
            ("ขอ Username", [r"ขอ\s*Username", r"\bUsername\b"]),
            ("ขอ Reset Password", [r"ขอ\s*Reset\s*Password", r"Reset\s*Password"]),
            ("ขอเพิ่ม/เปลี่ยนสิทธิ์", [r"ขอ(?:สิทธิ์)?เพิ่ม(?:เติม)?(?:/เปลี่ยนสิทธิ์)?", r"เพิ่มสิทธิ์"]),
            ("ขอยกเลิกผู้ใช้", [r"ขอยกเลิก(?:ผู้ใช้|สิทธิ์)?", r"ยกเลิกการใช้งาน", r"ยกเลิกผู้ใช้"]),
        ]:
            for p in pats:
                if re.search(
                    rf"({CHECK_REGEX})\s*{p}|{p}\s*({CHECK_REGEX})", text, re.I
                ):
                    req_type = type_name
                    break
            if req_type:
                break

    if req_type:
        record["ประเภทการขอ"] = req_type

    # Checkboxes / Request options
    for cb in soup.find_all("input", {"type": "checkbox"}):
        is_checked = cb.has_attr("checked") or cb.get("value") in ("1", "true", "on")
        label_text = ""
        parent = cb.parent
        if parent:
            label_text = parent.get_text(strip=True)
        if not label_text and cb.get("id"):
            lbl = soup.find("label", {"for": cb.get("id")})
            if lbl:
                label_text = lbl.get_text(strip=True)

        if is_checked and label_text:
            if "AD" in label_text or "Domain" in label_text:
                record["Domain Phyathai (AD)"] = "Y"
            if "Internet" in label_text:
                record["Internet"] = "Y"
            if "E-mail" in label_text or "Email" in label_text:
                record["E-mail (มีค่าใช้จ่าย)"] = "Y"
            if "External" in label_text or "Web" in label_text:
                record["External Web App"] = "Y"
            if "VPN" in label_text:
                record["VPN (เฉพาะรังสีแพทย์)"] = "Y"

    # Merge live DOM control states (JS-set values/checked states not reflected in innerHTML)
    if dom_controls:
        extra_notes: list[str] = []
        for ctrl in dom_controls:
            ctrl_type = (ctrl.get("type") or "").lower()
            tag = (ctrl.get("tag") or "").lower()
            label = (ctrl.get("label") or "").strip()
            name = (ctrl.get("name") or "").strip()
            val = (ctrl.get("value") or "").strip()
            checked = bool(ctrl.get("checked"))
            combined_label = f"{label} {name}".strip()

            if ctrl_type in ("checkbox", "radio"):
                if not checked:
                    continue
                if not record.get("ประเภทการขอ"):
                    if "Username" in combined_label:
                        record["ประเภทการขอ"] = "ขอ Username"
                    elif "Reset" in combined_label:
                        record["ประเภทการขอ"] = "ขอ Reset Password"
                    elif any(
                        k in combined_label for k in ["เพิ่มสิทธิ์", "เปลี่ยนสิทธิ์", "ขอสิทธิ์"]
                    ):
                        record["ประเภทการขอ"] = "ขอเพิ่ม/เปลี่ยนสิทธิ์"
                    elif any(k in combined_label for k in ["ยกเลิก", "ลบ"]):
                        record["ประเภทการขอ"] = "ขอยกเลิกผู้ใช้"

                if "AD" in combined_label or "Domain" in combined_label:
                    record["Domain Phyathai (AD)"] = "Y"
                if "Internet" in combined_label:
                    record["Internet"] = "Y"
                if "E-mail" in combined_label or "Email" in combined_label:
                    record["E-mail (มีค่าใช้จ่าย)"] = "Y"
                if "External" in combined_label or "Web" in combined_label:
                    record["External Web App"] = "Y"
                if "VPN" in combined_label:
                    record["VPN (เฉพาะรังสีแพทย์)"] = "Y"
            elif val:
                if not record.get("Ref No") and re.match(
                    r"^[A-Za-z]{3,8}-\d{2}-\d{4,8}$", val
                ):
                    record["Ref No"] = val
                elif not record.get("รหัสพนักงานผู้ขอ") and any(
                    k in combined_label.lower() for k in ["emp", "รหัสพนักงาน"]
                ):
                    if re.match(r"^\d{4,12}$", val):
                        record["รหัสพนักงานผู้ขอ"] = val
                elif not record.get("เลขที่บัตรประชาชน") and any(
                    k in combined_label.lower() for k in ["citizen", "บัตรประชาชน"]
                ):
                    clean_cid = re.sub(r"\D", "", val)
                    if len(clean_cid) == 13:
                        record["เลขที่บัตรประชาชน"] = clean_cid
                elif not record.get("ชื่อผู้ขอ (ภาษาไทย)") and any(
                    k in combined_label
                    for k in ["ภาษาไทย", "ชื่อผู้ขอ", "ชื่อ-นามสกุล", "ชื่อ - นามสกุล"]
                ):
                    if re.search(r"[ก-๙]", val):
                        record["ชื่อผู้ขอ (ภาษาไทย)"] = val
                elif not record.get("ชื่อผู้ขอ (ภาษาอังกฤษ)") and any(
                    k in combined_label.lower()
                    for k in ["english", "ภาษาอังกฤษ", "name - surname", "full name"]
                ):
                    if re.search(r"[A-Za-z]", val):
                        record["ชื่อผู้ขอ (ภาษาอังกฤษ)"] = val
                elif not record.get("ตำแหน่ง") and any(
                    k in combined_label.lower() for k in ["ตำแหน่ง", "position"]
                ):
                    record["ตำแหน่ง"] = val
                elif not record.get("สังกัด") and "สังกัด" in combined_label:
                    record["สังกัด"] = val
                elif not record.get("ฝ่าย") and any(
                    k in combined_label.lower() for k in ["ฝ่าย", "division"]
                ):
                    record["ฝ่าย"] = val
                elif not record.get("แผนก") and any(
                    k in combined_label.lower() for k in ["แผนก", "department"]
                ):
                    record["แผนก"] = val
                elif tag == "textarea" or any(
                    k in combined_label.lower()
                    for k in ["ข้อมูลเพิ่มเติม", "หมายเหตุ", "remark", "note", "detail"]
                ):
                    extra_notes.append(val)

        if extra_notes and not record.get("ข้อมูลเพิ่มเติม"):
            record["ข้อมูลเพิ่มเติม"] = " | ".join(dict.fromkeys(extra_notes))

    if not record.get("ข้อมูลเพิ่มเติม"):
        extra_match = re.search(
            r"(?:ข้อมูลเพิ่มเติม|รายละเอียดเพิ่มเติม|หมายเหตุ)\s*[:.]?\s*([^\n\r]{2,300})",
            text,
        )
        if extra_match:
            record["ข้อมูลเพิ่มเติม"] = extra_match.group(1).strip()

    return record


def _extract_row_data_url(tr) -> str:
    """Extracts the JsonForm detail URL from a table row or its clickable cells."""
    data_url = (tr.get("data-url") or "").strip()
    if data_url:
        return data_url
    el_with_url = tr.find(attrs={"data-url": True})
    if el_with_url:
        return (el_with_url.get("data-url") or "").strip()
    for cell in tr.find_all("td"):
        classes = cell.get("class") or []
        if "not-open-card" in classes:
            continue
        link = cell.find("a", href=True)
        if link:
            href = (link.get("href") or "").strip()
            if href and not href.startswith("#") and not href.startswith("javascript:"):
                return href
    return ""


def _extract_table_rows(
    html_text: str, page_url: str = ""
) -> tuple[list[dict[str, str]], int, str | None]:
    """
    Parses `#table-primary` (or fallback table) rows, total entry count from
    `#table-primary_info`, and optional next-page href from `li#table-primary_next`.
    """
    soup = BeautifulSoup(html_text, "html.parser")
    has_primary = soup.select_one("#table-primary") is not None
    if has_primary:
        tr_list = soup.select("#table-primary tbody tr.form-card")
        if not tr_list:
            tr_list = soup.select("#table-primary tbody tr")
    else:
        tr_list = soup.select("table tbody tr")

    rows: list[dict[str, str]] = []
    for tr in tr_list:
        if tr.select_one(".dataTables_empty") is not None:
            continue
        raw_row_text = tr.get_text("\n", strip=True)
        row_text = re.sub(r"\s+", " ", raw_row_text).strip()
        if not row_text or "no data" in row_text.lower() or "ไม่พบข้อมูล" in row_text:
            continue
        rows.append(
            {
                "row_text": row_text,
                "raw_row_text": raw_row_text,
                "data_url": _extract_row_data_url(tr),
            }
        )

    total_rows = 0
    info_el = soup.select_one("#table-primary_info")
    if info_el is not None:
        info_text = info_el.get_text(" ", strip=True)
        total_match = re.search(
            r"จาก\s+(\d[\d,]*)\s+รายการ|of\s+(\d[\d,]*)\s+entries",
            info_text,
            re.I,
        )
        if total_match:
            raw_total = total_match.group(1) or total_match.group(2)
            total_rows = int(raw_total.replace(",", ""))

    if total_rows == 0:
        total_rows = len(rows)
    elif not rows:
        total_rows = 0

    next_page_url: str | None = None
    next_link = soup.select_one("li#table-primary_next:not(.disabled) a[href]")
    if next_link is not None:
        href = (next_link.get("href") or "").strip()
        if href and not href.startswith("#") and not href.startswith("javascript:"):
            next_page_url = urljoin(page_url, href) if page_url else href

    return rows, total_rows, next_page_url


def _extract_card_rows(html_text: str) -> tuple[list[dict[str, str]], str | None]:
    """
    Parses `.form-card` elements returned by `/th/Task/LoadMore`, returning
    `(rows, last_modified)` for cursor-based pagination.
    """
    soup = BeautifulSoup(html_text, "html.parser")
    cards = soup.select(".form-card")
    rows: list[dict[str, str]] = []
    last_modified: str | None = None

    for card in cards:
        raw_row_text = card.get_text("\n", strip=True)
        row_text = re.sub(r"\s+", " ", raw_row_text).strip()
        if not row_text:
            continue
        data_url = (card.get("data-url") or "").strip()
        rows.append(
            {
                "row_text": row_text,
                "raw_row_text": raw_row_text,
                "data_url": data_url,
            }
        )
        mod = (card.get("data-modified") or "").strip()
        if mod:
            last_modified = mod

    return rows, last_modified


def _discover_datatables_ajax(
    html_text: str, page_url: str
) -> tuple[str, str, dict[str, str]] | None:
    """
    Inspects inline <script> blocks for DataTables `ajax` configuration
    (`#table-primary` or `.datatablesTableView`), returning
    `(full_ajax_url, http_method, extra_params)` if found.
    """
    soup = BeautifulSoup(html_text, "html.parser")
    scripts = "\n".join(s.get_text() or "" for s in soup.find_all("script"))
    if not scripts:
        return None

    # Locate DataTable initialization (either .datatablesTableView or #table-primary)
    dt_match = re.search(
        r"(?:\.datatablesTableView|#table-primary)[^;]{0,200}\.DataTable\s*\(",
        scripts,
        re.I,
    )
    if dt_match:
        snippet = scripts[dt_match.start() : dt_match.start() + 6000]
    else:
        idx = scripts.find("table-primary")
        snippet = scripts[idx : idx + 6000] if idx != -1 else scripts

    # Match "ajax": { ... } or ajax: { ... } (allowing one level of nested braces like data: function(d) { ... })
    ajax_key = re.search(r"""['"]?ajax['"]?\s*:\s*\{""", snippet, re.I)
    if ajax_key:
        start = ajax_key.end() - 1
        depth = 0
        end = start
        for pos in range(start, min(len(snippet), start + 3000)):
            ch = snippet[pos]
            if ch == "{":
                depth += 1
            elif ch == "}":
                depth -= 1
                if depth == 0:
                    end = pos + 1
                    break
        body = snippet[start:end]
        url_m = re.search(r"""['"]?url['"]?\s*:\s*['"]([^'"]+)['"]""", body, re.I)
        if url_m:
            method_m = re.search(
                r"""['"]?(?:type|method)['"]?\s*:\s*['"](GET|POST)['"]""",
                body,
                re.I,
            )
            method = method_m.group(1).upper() if method_m else "GET"

            extra_params: dict[str, str] = {}
            filter_m = re.search(r"""d\.filter\s*=\s*['"]([^'"]+)['"]""", body)
            if filter_m:
                extra_params["filter"] = filter_m.group(1)

            return urljoin(page_url, url_m.group(1).strip()), method, extra_params

    str_match = re.search(
        r"""['"]?ajax['"]?\s*:\s*['"]([^'"]+)['"]""",
        snippet,
        re.I,
    )
    if str_match:
        return urljoin(page_url, str_match.group(1).strip()), "GET", {}

    return None


def _extract_rows_from_datatables_json(
    payload: dict[str, Any],
) -> tuple[list[dict[str, str]], int]:
    """Extracts row dicts and total record count from a DataTables JSON response."""
    raw_items = payload.get("data") or []
    total = int(
        payload.get("recordsFiltered")
        or payload.get("recordsTotal")
        or len(raw_items)
        or 0
    )
    rows: list[dict[str, str]] = []
    for item in raw_items:
        data_url = ""
        text_parts: list[str] = []

        if isinstance(item, dict):
            for key in ("dataUrl", "data_url", "url", "detailUrl", "detail_url"):
                if item.get(key):
                    data_url = str(item[key]).strip()
                    break
            if not data_url and item.get("FormURL") and item.get("FormManagementID"):
                form_url = f"/th{item['FormURL']}".replace("//", "/")
                sep = "&" if "?" in form_url else "?"
                data_url = (
                    f"{form_url}{sep}formManagementID={item['FormManagementID']}"
                    "&isPartial=true"
                )
            dt_attr = item.get("DT_RowAttr")
            if not data_url and isinstance(dt_attr, dict) and dt_attr.get("data-url"):
                data_url = str(dt_attr["data-url"]).strip()
            for v in item.values():
                if isinstance(v, str):
                    if "<" in v and ">" in v:
                        cell_soup = BeautifulSoup(v, "html.parser")
                        if not data_url:
                            el = cell_soup.find(attrs={"data-url": True})
                            if el:
                                data_url = (el.get("data-url") or "").strip()
                            else:
                                a_tag = cell_soup.find("a", href=True)
                                if a_tag:
                                    href = (a_tag.get("href") or "").strip()
                                    if href and not href.startswith("#"):
                                        data_url = href
                        text_parts.append(cell_soup.get_text(" ", strip=True))
                    else:
                        text_parts.append(v.strip())
                elif isinstance(v, (int, float)) and not isinstance(v, bool):
                    text_parts.append(str(v))
        elif isinstance(item, list):
            for cell in item:
                cell_str = str(cell or "")
                if "<" in cell_str and ">" in cell_str:
                    cell_soup = BeautifulSoup(cell_str, "html.parser")
                    if not data_url:
                        el = cell_soup.find(attrs={"data-url": True})
                        if el:
                            data_url = (el.get("data-url") or "").strip()
                        else:
                            a_tag = cell_soup.find("a", href=True)
                            if a_tag:
                                href = (a_tag.get("href") or "").strip()
                                if href and not href.startswith("#"):
                                    data_url = href
                    text_parts.append(cell_soup.get_text(" ", strip=True))
                else:
                    text_parts.append(cell_str.strip())

        raw_row_text = "\n".join(p for p in text_parts if p)
        row_text = re.sub(r"\s+", " ", raw_row_text).strip()
        if row_text:
            rows.append(
                {
                    "row_text": row_text,
                    "raw_row_text": raw_row_text,
                    "data_url": data_url,
                }
            )
    return rows, total


def parse_audit_trails_from_html(html_text: str) -> list[dict[str, Any]]:
    """Extracts Audit Trails table rows from the modal / JsonForm HTML."""
    soup = BeautifulSoup(html_text, "html.parser")
    trails: list[dict[str, Any]] = []

    target_table = None
    # Prefer the exact JsonForm history container if present
    hist_div = soup.find("div", id=re.compile(r"^section-history-JsonForm_"))
    if hist_div:
        target_table = hist_div.find("table")

    # Fallback: locate heading/link mentioning Audit Trails and its associated table
    if not target_table:
        for marker in soup.find_all(["a", "h1", "h2", "h3", "h4", "h5", "div", "span"]):
            txt = marker.get_text(" ", strip=True)
            if re.search(r"\bAudit\s*Trails?\b", txt, re.I):
                panel = marker.find_parent(["div", "section"])
                if panel:
                    tbl = panel.find("table")
                    if tbl:
                        target_table = tbl
                        break
                nxt_tbl = marker.find_next("table")
                if nxt_tbl:
                    target_table = nxt_tbl
                    break

    if not target_table:
        return trails

    headers: list[str] = []
    thead = target_table.find("thead")
    if thead:
        headers = [th.get_text(" ", strip=True) for th in thead.find_all(["th", "td"])]

    tbody = target_table.find("tbody") or target_table
    for _idx, tr in enumerate(tbody.find_all("tr"), start=1):
        td_els = tr.find_all(["td", "th"])
        cells = []
        cell_titles = []
        for cell_el in td_els:
            cells.append(cell_el.get_text(" ", strip=True))
            titled_span = cell_el.find(attrs={"title": True})
            cell_titles.append(
                (titled_span.get("title") or "").strip() if titled_span else ""
            )

        if not cells or all(not c for c in cells):
            continue
        # Skip header row if tbody contains <th>
        if tr.find("th") and not tr.find("td"):
            if not headers:
                headers = cells
            continue

        row_map: dict[str, str] = {}
        for c_idx, val in enumerate(cells):
            key = (
                headers[c_idx]
                if c_idx < len(headers) and headers[c_idx]
                else f"col_{c_idx + 1}"
            )
            row_map[key] = val

        action_by = ""
        action = ""
        status = ""
        comment = ""
        action_at = ""

        for c_idx, (k, v) in enumerate(row_map.items()):
            kl = k.lower()
            # Check timestamp headers BEFORE "กระทำ" because "วันที่กระทำ" contains "กระทำ",
            # and match "at"/"by" as whole words so substrings like "status" never match "at".
            if not action_at and (
                any(
                    w in kl
                    for w in ["วันที่", "date", "time", "เวลา", "created_at", "action_at"]
                )
                or bool(re.search(r"\bat\b", kl))
            ):
                action_at = cell_titles[c_idx] or v
            elif not action_by and (
                any(w in kl for w in ["user", "actor", "ผู้ดำเนินการ", "ชื่อ", "พนักงาน"])
                or bool(re.search(r"\bby\b", kl))
            ):
                action_by = v
            elif (
                not status
                and "สถานะล่าสุด" not in kl
                and any(w in kl for w in ["status", "state", "สถานะ", "result"])
            ):
                status = v
            elif not action and any(
                w in kl
                for w in ["action", "activity", "การดำเนินการ", "กระทำ", "ขั้นตอน", "step"]
            ):
                action = v
            elif not comment and any(
                w in kl
                for w in [
                    "comment",
                    "remark",
                    "note",
                    "หมายเหตุ",
                    "รายละเอียด",
                    "สถานะล่าสุด",
                ]
            ):
                comment = v

        # Positional fallback if headers weren't descriptive
        if not any([action_by, action, status, action_at]) and cells:
            action = cells[0] if len(cells) > 0 else ""
            action_by = cells[1] if len(cells) > 1 else ""
            status = cells[2] if len(cells) > 2 else ""
            action_at = cells[3] if len(cells) > 3 else ""
            comment = cells[4] if len(cells) > 4 else ""

        trails.append(
            {
                "seq": len(trails) + 1,
                "action_by": action_by,
                "action": action,
                "status": status,
                "comment": comment,
                "action_at": action_at,
                "raw_data": row_map,
            }
        )

    return trails
