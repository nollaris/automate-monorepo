"""Main PDF user request form parser entrypoint."""

import re
from typing import BinaryIO

from pypdf import PdfReader

from .extractors import (
    detect_infra_checkboxes,
    detect_request_type,
    extract_additional_info,
    extract_page_tokens,
    extract_person_fields_from_text,
    extract_selected_hospitals,
    split_requester_and_proxy_sections,
)
from .text_utils import (
    CHECK_REGEX,
    COLUMNS,
    is_check_symbol,
    is_empty_or_no_data,
    normalize_thai_text,
)


def parse_form_pdf(pdf_source: str | BinaryIO) -> dict[str, str]:
    """
    Universal form parser for User Request PDFs.
    """
    reader = PdfReader(pdf_source)
    pages_plain: list[str] = []
    pages_layout: list[str] = []

    for page in reader.pages:
        t_plain = page.extract_text() or ""
        try:
            t_layout = page.extract_text(extraction_mode="layout") or t_plain
        except Exception:
            t_layout = t_plain
        pages_plain.append(normalize_thai_text(t_plain))
        pages_layout.append(normalize_thai_text(t_layout))

    full_plain = "\n".join(pages_plain)
    full_layout = "\n".join(pages_layout)

    result = {col: "" for col in COLUMNS}

    # 1. Ref No
    ref_patterns = [
        r"(?:Ref\s*\.?\s*No\.?|Request\s*No\.?|เลขที่คำขอ|เลขที่อ้างอิง)\s*[:\-]?\s*([A-Za-z0-9\-_/]+)",
        r"\b(REQ[\-_]?[A-Za-z0-9\-_/]+)\b",
        r"Ref\s*:\s*([A-Za-z0-9\-_/]+)",
    ]
    for pat in ref_patterns:
        ref_m = re.search(pat, full_plain, re.IGNORECASE)
        if ref_m:
            result["Ref No"] = ref_m.group(1).strip()
            break

    # 2. Check if "ขอแทน" is checked and locate sections
    is_acting_on_behalf = False

    # Check AcroForm / annotations if present
    try:
        fields = reader.get_fields()
        if fields:
            for f_name, f_data in fields.items():
                if "ขอแทน" in str(f_name) or "proxy" in str(f_name).lower():
                    val = str(f_data.get("/V", "")).lower()
                    if val in ("/yes", "/1", "/true", "/on", "yes", "true", "1"):
                        is_acting_on_behalf = True
    except Exception:
        pass

    # Spatial check for 'ขอแทน' checkbox across pages
    for page in reader.pages:
        tokens = extract_page_tokens(page)
        proxy_coords = []
        checkmarks = []
        for t, x, y in tokens:
            if "ขอแทน" in t:
                proxy_coords.append((x, y))
            elif is_check_symbol(t):
                checkmarks.append((x, y))
        for px, py in proxy_coords:
            for cx, cy in checkmarks:
                if abs(py - cy) <= 18 and (
                    0 <= (px - cx) <= 60 or 0 <= (cx - px) <= 60
                ):
                    is_acting_on_behalf = True
                    break

    for i, p_plain in enumerate(pages_plain):
        p_layout = pages_layout[i] if i < len(pages_layout) else p_plain

        # Check for 'ขอแทน' checkbox (same line or checkmark alone on immediate next line)
        proxy_cb_pat = (
            rf"({CHECK_REGEX})[^\S\r\n]*ขอแทน"
            rf"|ขอแทน[^\S\r\n]*({CHECK_REGEX})"
            rf"|ขอแทน[^\S\r\n]*\r?\n[^\S\r\n]*({CHECK_REGEX})[^\S\r\n]*(?:\r?\n|$)"
        )
        if re.search(proxy_cb_pat, p_layout) or re.search(proxy_cb_pat, p_plain):
            is_acting_on_behalf = True

    # Separate Requester Section and Proxy Section
    requester_text, proxy_text = split_requester_and_proxy_sections(
        full_plain, pages_plain
    )

    requester_fields = (
        extract_person_fields_from_text(requester_text) if requester_text else {}
    )
    proxy_fields = extract_person_fields_from_text(proxy_text) if proxy_text else {}

    # Fall back to page 0 if requester section header wasn't found or yielded no valid identity data
    if not any(
        requester_fields.get(k)
        for k in [
            "ชื่อผู้ขอ (ภาษาไทย)",
            "รหัสพนักงานผู้ขอ",
            "ชื่อผู้ขอ (ภาษาอังกฤษ)",
            "เลขที่บัตรประชาชน",
        ]
    ):
        requester_fields = extract_person_fields_from_text(
            pages_plain[0] if pages_plain else ""
        )

    # 3. Person Information
    # If "ขอแทน" is checked: prioritize target user from proxy section, fallback to requester
    # (never copy citizen ID from submitter to proxy target user).
    # If NOT checked: prioritize target user from requester section.
    has_proxy_identity = any(
        not is_empty_or_no_data(proxy_fields.get(k))
        for k in [
            "ชื่อผู้ขอ (ภาษาไทย)",
            "ชื่อผู้ขอ (ภาษาอังกฤษ)",
            "รหัสพนักงานผู้ขอ",
            "เลขที่บัตรประชาชน",
        ]
    )
    if is_acting_on_behalf and has_proxy_identity:
        person = dict(proxy_fields)
        for k in [
            "ชื่อผู้ขอ (ภาษาไทย)",
            "ชื่อผู้ขอ (ภาษาอังกฤษ)",
            "รหัสพนักงานผู้ขอ",
            "ตำแหน่ง",
            "สังกัด",
            "ฝ่าย",
            "แผนก",
            "ส่วน",
        ]:
            if is_empty_or_no_data(person.get(k)) and not is_empty_or_no_data(
                requester_fields.get(k)
            ):
                person[k] = requester_fields[k]
    else:
        person = dict(requester_fields)
        if is_acting_on_behalf and not has_proxy_identity:
            result["proxy_parse_warning"] = (
                "ตรวจพบการติ๊ก 'ขอแทน' แต่ไม่พบข้อมูลผู้ขอแทนใน PDF "
                "ระบบจึงดึงข้อมูลผู้ยื่นมาแสดงแทน กรุณาตรวจสอบไฟล์ PDF ต้นฉบับ"
            )

    if is_acting_on_behalf:
        sub_th = requester_fields.get("ชื่อผู้ขอ (ภาษาไทย)", "")
        sub_en = requester_fields.get("ชื่อผู้ขอ (ภาษาอังกฤษ)", "")
        sub_id = requester_fields.get("รหัสพนักงานผู้ขอ", "")
        result["ชื่อผู้เขียน (ภาษาไทย)"] = "" if is_empty_or_no_data(sub_th) else sub_th
        result["ชื่อผู้เขียน (ภาษาอังกฤษ)"] = "" if is_empty_or_no_data(sub_en) else sub_en
        result["รหัสพนักงานผู้เขียน"] = "" if is_empty_or_no_data(sub_id) else sub_id

    # 4. Department / Division / Section hierarchy: ฝ่าย > แผนก > ส่วน
    raw_div = person.get("ฝ่าย", "")
    raw_dept = person.get("แผนก", "")
    raw_sec = person.get("ส่วน", "")

    selected_division = ""
    if not is_empty_or_no_data(raw_div):
        selected_division = raw_div
    elif not is_empty_or_no_data(raw_dept):
        selected_division = raw_dept
    elif not is_empty_or_no_data(raw_sec):
        selected_division = raw_sec

    result["ฝ่าย"] = re.sub(r"^[:\-\s/]+", "", selected_division).strip()
    result["แผนก"] = re.sub(r"^[:\-\s/]+", "", raw_dept).strip()

    for k in [
        "ชื่อผู้ขอ (ภาษาไทย)",
        "ชื่อผู้ขอ (ภาษาอังกฤษ)",
        "รหัสพนักงานผู้ขอ",
        "เลขที่บัตรประชาชน",
        "ตำแหน่ง",
        "สังกัด",
    ]:
        if k in person:
            val = person[k]
            if k == "สังกัด":
                val = re.sub(r"^[:\-\s/]+", "", val).strip()
            result[k] = val

    # 5. ประเภทการขอ (Universal Search)
    result["ประเภทการขอ"] = detect_request_type(reader, full_plain, full_layout)

    # 6. INFRA Checkboxes (Universal Spatial + Layout Search)
    infra_results = detect_infra_checkboxes(reader, full_layout)
    for k in [
        "Domain Phyathai (AD)",
        "E-mail (มีค่าใช้จ่าย)",
        "External Web App",
        "Internet",
        "VPN (เฉพาะรังสีแพทย์)",
    ]:
        result[k] = infra_results.get(k, "")

    # 7. ข้อมูลเพิ่มเติม (Universal Search across all pages)
    add_info = extract_additional_info(reader, pages_plain, pages_layout)
    if is_acting_on_behalf:
        submitter_name = (
            requester_fields.get("ชื่อผู้ขอ (ภาษาไทย)")
            or requester_fields.get("ชื่อผู้ขอ (ภาษาอังกฤษ)")
            or ""
        )
        submitter_id = requester_fields.get("รหัสพนักงานผู้ขอ") or ""

        submitter_parts = []
        if submitter_name and not is_empty_or_no_data(submitter_name):
            submitter_parts.append(submitter_name)
        if submitter_id and not is_empty_or_no_data(submitter_id):
            submitter_parts.append(f"รหัสพนักงาน: {submitter_id}")

        if submitter_parts:
            submitter_str = f"ยื่นคำขอแทนโดย: {' ('.join(submitter_parts)}{')' if len(submitter_parts) > 1 else ''}"
            if add_info == "No Data" or not add_info:
                add_info = submitter_str
            elif submitter_str not in add_info:
                add_info = f"{add_info} ({submitter_str})"
    result["ข้อมูลเพิ่มเติม"] = add_info

    # 7. โรงพยาบาล (Hospital Selection)
    result["โรงพยาบาล"] = extract_selected_hospitals(reader, pages_layout)

    # 8. Normalize Thai text across all text fields and map empty/dash/zeros to 'No Data'
    TEXT_COLUMNS = {
        "Ref No",
        "ชื่อผู้ขอ (ภาษาไทย)",
        "ชื่อผู้ขอ (ภาษาอังกฤษ)",
        "รหัสพนักงานผู้ขอ",
        "เลขที่บัตรประชาชน",
        "ตำแหน่ง",
        "สังกัด",
        "ฝ่าย",
        "แผนก",
        "ประเภทการขอ",
        "ข้อมูลเพิ่มเติม",
    }

    for col in COLUMNS:
        if col in [
            "Domain Phyathai (AD)",
            "E-mail (มีค่าใช้จ่าย)",
            "External Web App",
            "Internet",
            "VPN (เฉพาะรังสีแพทย์)",
        ]:
            result[col] = (result.get(col) or "").strip()
        elif col in TEXT_COLUMNS:
            normalized = normalize_thai_text(result.get(col, ""))
            result[col] = "No Data" if is_empty_or_no_data(normalized) else normalized
        else:
            result[col] = normalize_thai_text(result.get(col, ""))

    hosp = normalize_thai_text(result.get("โรงพยาบาล", ""))
    result["โรงพยาบาล"] = "No Data" if is_empty_or_no_data(hosp) else hosp

    return result
