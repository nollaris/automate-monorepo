"""Section, spatial token, checkbox, and hospital extractors for PDF forms."""

import re

from pypdf import PdfReader

from .text_utils import (
    CHECK_REGEX,
    LABEL_PATTERNS,
    is_check_symbol,
    is_empty_or_no_data,
    is_other_label,
    is_print_header_or_footer,
    normalize_thai_text,
)


def extract_person_fields_from_text(section_text: str) -> dict[str, str]:
    """
    Extracts person fields sequentially from label-value text pairs.
    Handles same-line values, next-line values, and multi-column rows.
    """
    section_text = normalize_thai_text(section_text)
    lines = [
        re.sub(r"[ \t]+", " ", line_text).strip()
        for line_text in section_text.splitlines()
        if line_text.strip()
    ]
    data: dict[str, str] = {}

    for i, line in enumerate(lines):
        matches = []
        for key, pat in LABEL_PATTERNS:
            for m in re.finditer(pat, line):
                matches.append((m.start(), m.end(), key))

        if matches:
            # Sort by start position, preferring longer matches when starting at the same index,
            # then drop overlapping matches (e.g. 'แผนก' inside 'Code แผนก').
            matches.sort(key=lambda x: (x[0], -(x[1] - x[0])))
            filtered_matches = []
            last_end = -1
            for m_start, m_end, m_key in matches:
                if m_start >= last_end:
                    filtered_matches.append((m_start, m_end, m_key))
                    last_end = m_end
            matches = filtered_matches

            for idx, (_start, end, key) in enumerate(matches):
                if key in data and data[key]:
                    continue

                next_start = (
                    matches[idx + 1][0] if idx + 1 < len(matches) else len(line)
                )
                same_line_val = line[end:next_start].strip()
                same_line_val = re.sub(r"^[:\-\s]+", "", same_line_val).strip()

                if same_line_val and not is_other_label(same_line_val):
                    data[key] = same_line_val
                elif idx == len(matches) - 1:
                    if i + 1 < len(lines):
                        next_line = lines[i + 1].strip()
                        if not is_other_label(next_line):
                            next_val = re.sub(r"^[:\-\s]+", "", next_line).strip()
                            data[key] = next_val
                        else:
                            data[key] = ""
                    else:
                        data[key] = ""
                else:
                    data[key] = ""

    return data


def extract_page_tokens(page) -> list[tuple[str, float, float]]:
    """Extracts all text tokens and their (x, y) coordinates on a page."""
    tokens = []

    def visitor(text, cm, tm, font_dict, font_size):
        clean = text.strip()
        if clean:
            tokens.append((clean, tm[4], tm[5]))

    try:
        page.extract_text(visitor_text=visitor)
    except Exception:
        pass
    return tokens


REQUEST_TYPE_SPECS = [
    (
        "ขอ Username",
        [r"ขอ\s*Username", r"\bUsername\b"],
    ),
    (
        "ขอ Reset Password",
        [r"ขอ\s*Reset\s*Password", r"Reset\s*Password"],
    ),
    (
        "ขอเพิ่ม/เปลี่ยนสิทธิ์",
        [
            r"ขอ(?:สิทธิ์)?เพิ่ม(?:เติม)?(?:/เปลี่ยนสิทธิ์)?",
            r"ขอเพิ่ม/เปลี่ยนสิทธิ์",
            r"ขอเปลี่ยนแปลงสิทธิ์",
            r"เพิ่มสิทธิ์",
            r"ขอสิทธิ์",
        ],
    ),
    (
        "ขอยกเลิกผู้ใช้",
        [
            r"ขอยกเลิก(?:ผู้ใช้|สิทธิ์)?",
            r"ยกเลิกการใช้งาน",
            r"ยกเลิกผู้ใช้",
            r"ลบผู้ใช้",
        ],
    ),
]


def detect_request_type(reader: PdfReader, full_plain: str, full_layout: str) -> str:
    """
    Detects request type:
    - 'ขอ Username'
    - 'ขอ Reset Password'
    - 'ขอเพิ่ม/เปลี่ยนสิทธิ์'
    - 'ขอยกเลิกผู้ใช้'
    Uses spatial visitor analysis first, then regex stream analysis.
    """
    # 1. Spatial Coordinate Analysis on any page containing request types
    for page in reader.pages:
        tokens = extract_page_tokens(page)
        target_coords: list[tuple[str, float, float]] = []
        checkmarks: list[tuple[float, float]] = []

        for t, x, y in tokens:
            for type_name, pats in REQUEST_TYPE_SPECS:
                if any(re.search(p, t, re.IGNORECASE) for p in pats):
                    target_coords.append((type_name, x, y))
                    break
            if is_check_symbol(t):
                checkmarks.append((x, y))

        if target_coords and checkmarks:
            for cx, cy in checkmarks:
                best_match = None
                min_dist = 999999.0
                for type_name, tx, ty in target_coords:
                    if abs(cy - ty) <= 18:
                        dist = tx - cx
                        if 0 <= dist <= 60 and dist < min_dist:
                            min_dist = dist
                            best_match = type_name
                if best_match:
                    return best_match

    # 2. Text Stream & Proximity Regex Analysis
    combined_text = full_layout + "\n" + full_plain

    for type_name, pats in REQUEST_TYPE_SPECS:
        for p in pats:
            if re.search(rf"({CHECK_REGEX})\s*{p}", combined_text, re.IGNORECASE):
                return type_name
            if re.search(rf"{p}\s*({CHECK_REGEX})", combined_text, re.IGNORECASE):
                return type_name

    # 3. Check line patterns where checkmark is before one of the types
    for line in combined_text.splitlines():
        line = line.strip()
        m = re.search(CHECK_REGEX, line)
        if m:
            c_pos = m.start()
            found_types: list[tuple[int, str]] = []
            for type_name, pats in REQUEST_TYPE_SPECS:
                for p in pats:
                    pm = re.search(p, line, re.IGNORECASE)
                    if pm:
                        found_types.append((pm.start(), type_name))
                        break
            if found_types:
                found_after = [(pos, t) for pos, t in found_types if pos >= c_pos]
                if found_after:
                    found_after.sort(key=lambda x: x[0])
                    return found_after[0][1]
                else:
                    found_types.sort(key=lambda x: abs(x[0] - c_pos))
                    return found_types[0][1]

    return ""


def detect_infra_checkboxes(reader: PdfReader, full_layout: str) -> dict[str, str]:
    """
    Detects INFRA checkbox statuses across all pages using spatial coordinates and layout text.
    """
    targets = {
        "Domain Phyathai (AD)": ["Domain Phyathai", "(AD)"],
        "E-mail (มีค่าใช้จ่าย)": ["E-mail", "มีค่าใช้จ่าย"],
        "External Web App": ["External Web App"],
        "Internet": ["Internet"],
        "VPN (เฉพาะรังสีแพทย์)": ["VPN", "รังสีแพทย์"],
    }
    results = {k: "" for k in targets}

    # 1. Spatial Analysis across all pages that mention INFRA or any target keyword
    for page in reader.pages:
        tokens = extract_page_tokens(page)
        if not any(
            any(kw in t for kw in ["Domain", "Internet", "INFRA", "VPN", "External"])
            for t, _, _ in tokens
        ):
            continue

        label_coords = {}
        for target_key, keywords in targets.items():
            for t, x, y in tokens:
                if any(kw in t for kw in keywords):
                    if target_key not in label_coords:
                        label_coords[target_key] = (x, y)

        checkmarks = []
        for t, x, y in tokens:
            if is_check_symbol(t):
                checkmarks.append((x, y))

        for target_key, (lx, ly) in label_coords.items():
            for cx, cy in checkmarks:
                if abs(ly - cy) <= 15:
                    x_diff = lx - cx
                    if -10 <= x_diff <= 55:
                        results[target_key] = "Y"
                        break

    if any(results.values()):
        return results

    # 2. Layout Text Fallback
    layout_targets = [
        ("Domain Phyathai (AD)", ["Domain Phyathai", "(AD)"]),
        ("E-mail (มีค่าใช้จ่าย)", ["E-mail (มีค่าใช้จ่าย)", "มีค่าใช้จ่าย"]),
        ("External Web App", ["External Web App"]),
        ("Internet", ["Internet"]),
        ("VPN (เฉพาะรังสีแพทย์)", ["VPN", "รังสีแพทย์"]),
    ]

    for line in full_layout.splitlines():
        line_str = line.strip()
        if not line_str:
            continue
        cols = [c.strip() for c in re.split(r"\s{2,}|\t", line_str) if c.strip()]

        for key, keywords in layout_targets:
            for idx, c in enumerate(cols):
                if any(kw in c for kw in keywords):
                    if is_check_symbol(c) or (
                        idx > 0 and is_check_symbol(cols[idx - 1])
                    ):
                        results[key] = "Y"
                    elif re.search(
                        rf"({CHECK_REGEX})[^\S\r\n]{{0,4}}{re.escape(c)}", line_str
                    ):
                        results[key] = "Y"

    return results


def extract_additional_info(
    reader: PdfReader, pages_plain: list[str], pages_layout: list[str]
) -> str:
    """
    Extracts additional information (ข้อมูลเพิ่มเติม) regardless of which page it appears on.
    Handles character separation, floating tone marks, null bytes, and spatial tokens.
    Excludes browser and PDF printout headers (URLs, timestamps) and footers (page numbers, audit trails).
    Returns 'No Data' if no content remains.
    """
    info_regex = r"ข\s*[้อ\s]*ม\s*[ู\s]*ล\s*เ?\s*พ\s*[ิ่ืิีึ\s]*ม\s*(เ?\s*ต\s*[ิิีึ\s]*ม)?\s*:?"

    def clean_collected_lines(raw_lines: list[str]) -> str:
        cleaned = []
        for line_item in raw_lines:
            l_str = line_item.replace("\x00", "").strip()
            if not l_str:
                continue
            if is_print_header_or_footer(l_str):
                continue
            if re.match(r"^[_\-=\s]{3,}$", l_str):
                continue
            l_str = re.sub(r"^[:\-\s]+", "", l_str).strip()
            if l_str and not is_empty_or_no_data(l_str):
                cleaned.append(l_str)
        if cleaned:
            res = " ".join(cleaned)
            res = re.sub(r"[ \t]+", " ", res).strip()
            if not is_empty_or_no_data(res):
                return res
        return "No Data"

    for i in range(len(pages_plain)):
        plain = pages_plain[i].replace("\x00", "")
        layout = (pages_layout[i] if i < len(pages_layout) else plain).replace(
            "\x00", ""
        )

        m = re.search(info_regex, plain)
        if not m:
            m = re.search(info_regex, layout)

        if m:
            source_text = layout if m.string == layout else plain
            sub = source_text[m.end() :]
            lines = []
            for line_item in sub.splitlines():
                l_str = line_item.replace("\x00", "").strip()
                if not l_str:
                    continue
                # Stop if hitting another major section or table header or collapse icon
                if re.search(
                    r"[\uf077]|Audit Trails|ตารางประวัติ|ประวัติการดำเนินการ|รายการแนบ|สถานะคำขอ|ผู้อนุมัติ|ลงชื่อ",
                    l_str,
                ):
                    break
                lines.append(l_str)

            cleaned_res = clean_collected_lines(lines)
            if cleaned_res != "No Data":
                return cleaned_res

    # Spatial token fallback across pages
    for page in reader.pages:
        tokens = extract_page_tokens(page)
        header_y = None
        for t, _x, y in tokens:
            t_clean = t.replace("\x00", "").strip()
            if re.search(info_regex, t_clean):
                header_y = y
                break

        if header_y is not None:
            collected = []
            for t, _x, y in tokens:
                t_clean = t.replace("\x00", "").strip()
                if y > header_y:
                    if re.search(
                        r"[\uf077]|Audit Trails|ตารางประวัติ|ประวัติการดำเนินการ|รายการแนบ|สถานะคำขอ",
                        t_clean,
                    ):
                        break
                    collected.append(t_clean)
            cleaned_res = clean_collected_lines(collected)
            if cleaned_res != "No Data":
                return cleaned_res

    return "No Data"


def extract_selected_hospitals(reader: PdfReader, pages_layout: list[str]) -> str:
    """
    Extracts checked hospital(s) from the 'เลือกโรงพยาบาล' section.
    Supports single or multiple checked hospitals.
    """
    selected = []

    # 1. Spatial Token Analysis
    for page in reader.pages:
        tokens = extract_page_tokens(page)
        header_y = None
        for t, _x, y in tokens:
            if "เลือกโรงพยาบาล" in t:
                header_y = y
                break
        if header_y is None:
            continue

        end_y = None
        for t, _x, y in tokens:
            if y > header_y and any(
                s in t for s in ["ประเภทการขอ", "HIS", "CIS", "INFRA"]
            ):
                end_y = y
                break
        if end_y is None:
            end_y = header_y + 350

        checkmarks = []
        for t, x, y in tokens:
            if header_y <= y <= end_y and is_check_symbol(t):
                checkmarks.append((x, y))

        hosp_lines = {}
        for t, x, y in tokens:
            if header_y < y < end_y and not is_check_symbol(t) and t != "*":
                bucket = round(y / 15.0) * 15
                if bucket not in hosp_lines:
                    hosp_lines[bucket] = []
                hosp_lines[bucket].append((x, y, t))

        for cx, cy in checkmarks:
            for bucket, t_list in hosp_lines.items():
                if abs(bucket - cy) <= 25:
                    right_tokens = sorted(
                        [
                            item
                            for item in t_list
                            if item[0] >= cx - 5 and item[0] <= cx + 350
                        ],
                        key=lambda i: i[0],
                    )
                    if right_tokens:
                        dist = right_tokens[0][0] - cx
                        if 0 <= dist <= 65:
                            hosp_name = " ".join(i[2] for i in right_tokens)
                            selected.append(hosp_name)

    if selected:
        unique_selected = list(dict.fromkeys(selected))
        return ", ".join(normalize_thai_text(s) for s in unique_selected)

    # 2. Layout Text Fallback
    for p_layout in pages_layout:
        if "เลือกโรงพยาบาล" in p_layout:
            idx = p_layout.find("เลือกโรงพยาบาล")
            sub = p_layout[idx:]
            if "ประเภทการขอ" in sub:
                sub = sub[: sub.find("ประเภทการขอ")]
            for line in sub.splitlines():
                line_str = line.strip()
                matches = re.finditer(
                    rf"({CHECK_REGEX})\s*((?:รพ\.|โรงพยาบาล|Phyathai|Paolo|BDMS).*?)(?=\s{{2,}}|\s*(?:{CHECK_REGEX})|$)",
                    line_str,
                )
                for m in matches:
                    hosp = m.group(2).strip()
                    if hosp:
                        selected.append(hosp)

    if selected:
        unique_selected = list(dict.fromkeys(selected))
        return ", ".join(normalize_thai_text(s) for s in unique_selected)

    return ""


def is_proxy_section_text(page_text: str) -> bool:
    """Checks if text contains an actual proxy user section (not just a checkbox)."""
    if any(h in page_text for h in ["ข้อมูลผู้ขอแทน", "รายละเอียดผู้ขอแทน", "ผู้ขอแทน"]):
        return True
    # Strip any checkbox line containing ขอแทน e.g. [X] ขอแทน, ✓ ขอแทน, or ขอแทน\n✓
    cleaned = re.sub(
        rf"(?:{CHECK_REGEX}|\[\s*\])\s*ขอแทน|ขอแทน\s*(?:{CHECK_REGEX}|\[\s*\])",
        "",
        page_text,
    )
    if "ขอแทน" in cleaned and any(
        k in cleaned for k in ["ชื่อผู้ขอ", "รหัสพนักงาน", "เลขที่บัตร", "ตำแหน่ง"]
    ):
        return True
    return False


def split_requester_and_proxy_sections(
    full_plain: str, pages_plain: list[str]
) -> tuple[str, str]:
    """
    Identifies and separates the Requester Profile section and Proxy section.
    Handles both multi-page forms and single-page forms where both sections reside together.
    """
    requester_text = ""
    proxy_text = ""

    for p_plain in pages_plain:
        if (
            "รายละเอียดผู้ขอ" in p_plain or "Requester Profile" in p_plain
        ) and not requester_text:
            requester_text = p_plain
        if is_proxy_section_text(p_plain) and not proxy_text:
            proxy_text = p_plain

    # If both ended up in the same page or both headers are in full_plain
    if (requester_text and requester_text == proxy_text) or (
        ("รายละเอียดผู้ขอ" in full_plain or "Requester Profile" in full_plain)
        and is_proxy_section_text(full_plain)
    ):
        text_to_split = (
            requester_text
            if (requester_text and requester_text == proxy_text)
            else full_plain
        )

        m_req = re.search(r"(?:รายละเอียดผู้ขอ|Requester\s*Profile)", text_to_split)
        m_proxy = re.search(r"(?:ข้อมูลผู้ขอแทน|รายละเอียดผู้ขอแทน|ผู้ขอแทน)", text_to_split)
        if not m_proxy:
            # Match ขอแทน that is not part of a checkbox (including multi-line checkmarks)
            for m in re.finditer(r"ขอแทน", text_to_split):
                start = m.start()
                prefix = text_to_split[max(0, start - 15) : start]
                suffix = text_to_split[m.end() : min(len(text_to_split), m.end() + 15)]
                if not re.search(
                    rf"(?:{CHECK_REGEX}|\[\s*\])\s*$", prefix
                ) and not re.search(rf"^\s*(?:{CHECK_REGEX}|\[\s*\])", suffix):
                    m_proxy = m
                    break

        if m_req and m_proxy:
            idx_req = m_req.start()
            idx_proxy = m_proxy.start()

            boundary_pattern = r"(?:ประเภทการขอ|เลือกโรงพยาบาล|ส่วน\s*INFRA|ข้อมูลเพิ่มเติม)"

            if idx_req < idx_proxy:
                requester_text = text_to_split[idx_req:idx_proxy]
                remainder = text_to_split[idx_proxy:]
                b_match = re.search(boundary_pattern, remainder)
                proxy_text = remainder[: b_match.start()] if b_match else remainder
            else:
                proxy_text = text_to_split[idx_proxy:idx_req]
                remainder = text_to_split[idx_req:]
                b_match = re.search(boundary_pattern, remainder)
                requester_text = remainder[: b_match.start()] if b_match else remainder

    return requester_text, proxy_text
