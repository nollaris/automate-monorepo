"""
Form Parser Module: Universal extractor for User Request Form PDFs.
Dynamically locates sections, spatial coordinates, and checkboxes across all pages
without any hardcoded page indices or demo-specific conditions.
"""

import csv
import os
import re
import sys
from typing import BinaryIO

from pypdf import PdfReader

if sys.platform == "win32" and hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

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

ALLOWED_REF_NO_PREFIX = "ITU"

CHECK_CHARS = {"✓", "✔", "☑", "\uf00c", "√", "[x]", "[X]", "[✓]", "[✔]"}
CHECK_REGEX = r"[\u2713\u2714\u2611\uf00c\u221a]|\[[xX✓✔]\]"

PRINT_HEADER_FOOTER_PATTERNS = [
    re.compile(
        r"^(?:https?://\S+|file:///\S+|about:blank|(?:[a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}(?::\d+)?(?:/\S*)?)$",
        re.IGNORECASE,
    ),
    re.compile(
        r"^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}(?:[,\s]+\d{1,2}:\d{2}(?::\d{2})?(?:\s*(?:AM|PM|am|pm|น\.))?)?$",
        re.IGNORECASE,
    ),
    re.compile(
        r"^\d{4}[/-]\d{1,2}[/-]\d{1,2}(?:[T\s]\d{1,2}:\d{2}(?::\d{2})?)?$",
        re.IGNORECASE,
    ),
    re.compile(r"^(?:หน้า|Page)?\s*\d+\s*(?:/|of|จาก)\s*\d+$", re.IGNORECASE),
    re.compile(r"^(?:หน้า|Page)\s*\d+$", re.IGNORECASE),
    re.compile(
        r"^(?:แบบฟอร์มขอใช้บริการระบบเทคโนโลยีสารสนเทศ|แบบฟอร์ม|System Request Form|IT Service Request|ใบคำขอ).*$",
        re.IGNORECASE,
    ),
]


def is_empty_or_no_data(val: str | None) -> bool:
    """
    Checks if a field value is empty, dashes, all-zeros, or explicit null phrases.
    """
    if val is None:
        return True
    s = str(val).strip()
    if not s:
        return True
    if re.match(r"^[-—_]+$", s):
        return True
    if re.match(r"^0+$", s):
        return True
    if s.lower() in ("no data", "n/a", "none", "null"):
        return True
    return False


def is_allowed_ref_no(ref_no: str | None) -> bool:
    """Returns True only when ref_no is a non-empty Ref No starting with 'ITU' (case-insensitive)."""
    if not ref_no:
        return False
    cleaned = str(ref_no).strip().upper()
    if not cleaned or cleaned == "NO DATA":
        return False
    return cleaned.startswith(ALLOWED_REF_NO_PREFIX)


def is_print_header_or_footer(line: str) -> bool:
    s = line.strip()
    if not s:
        return True
    return any(p.match(s) for p in PRINT_HEADER_FOOTER_PATTERNS)


# Mapping table for Thai Private Use Area (PUA) glyphs to standard Unicode Thai code points
THAI_PUA_MAP = {
    # Descender-less consonant variants (for collision avoidance when combined with lower vowels like ุ / ู)
    0xF700: 0x0E10,  # ฐ Tho Than (descender-less variant)
    0xF70F: 0x0E0D,  # ญ Yo Ying (descender-less variant, e.g. 'วรัญญู' where ญ combines with ู)
    # Lowered / upper tone marks and diacritics (\uf701 - \uf71a)
    0xF701: 0x0E48,  # Mai Ek (shifted)
    0xF702: 0x0E49,  # Mai Tho (lowered)
    0xF703: 0x0E49,  # Mai Tho (shifted)
    0xF704: 0x0E4A,  # Mai Tri (lowered)
    0xF705: 0x0E48,  # Mai Ek (top)
    0xF706: 0x0E49,  # Mai Tho (top)
    0xF707: 0x0E4A,  # Mai Tri (top)
    0xF708: 0x0E4B,  # Mai Chattawa (top)
    0xF709: 0x0E4C,  # Thanthakhat / Karan (top)
    0xF70A: 0x0E48,  # Mai Ek (left-shifted)
    0xF70B: 0x0E49,  # Mai Tho (left-shifted)
    0xF70C: 0x0E4A,  # Mai Tri (left-shifted)
    0xF70D: 0x0E4B,  # Mai Chattawa (left-shifted)
    0xF70E: 0x0E4C,  # Thanthakhat / Karan (left-shifted)
    0xF710: 0x0E31,  # Mai Han-Akat (shifted up)
    0xF711: 0x0E34,  # Sara I (shifted up)
    0xF712: 0x0E35,  # Sara Ii (shifted up)
    0xF713: 0x0E36,  # Sara Ue (shifted up)
    0xF714: 0x0E37,  # Sara Uee (shifted up)
    0xF715: 0x0E4E,  # Yamakkan
    0xF716: 0x0E47,  # Maitaikhu (shifted up)
    0xF717: 0x0E4C,  # Thanthakhat
    0xF718: 0x0E38,  # Sara U (lowered)
    0xF719: 0x0E39,  # Sara Uu (lowered)
    0xF71A: 0x0E3A,  # Phinthu (lowered)
}
THAI_PUA_TRANSLATION_TABLE = str.maketrans(THAI_PUA_MAP)


def is_check_symbol(token: str) -> bool:
    if not token:
        return False
    return (
        token in CHECK_CHARS
        or any(c in CHECK_CHARS for c in token)
        or bool(re.search(CHECK_REGEX, token))
    )


def normalize_thai_text(text: str) -> str:
    """
    Normalizes Thai text:
    - Remaps Thai Private Use Area (PUA) diacritics and tone marks (\uf700-\uf71a) to standard Unicode.
    - Repairs inverted glyph orders (e.g. Tone marks extracted before upper vowels).
    - Repairs split vowels and tone marks caused by PDF font glyph separation.
    - Fixes null bytes and zero-width spaces from printer drivers.
    - Recombines detached leading vowels (เ, แ, โ, ใ, ไ) and trailing vowels (ะ, า, ำ).
    - Fixes detached tone marks (เช่น 'เจ ้า' -> 'เจ้า', 'หน ้า' -> 'หน้า', 'ให ้' -> 'ให้').
    - Cleans up abbreviations (เช่น 'พญ . ' -> 'พญ. ', 'พ . ย .' -> 'พ.ย.').
    """
    if not text:
        return ""
    text = str(text)

    # 1. Remap Thai PUA characters from embedded fonts
    text = text.translate(THAI_PUA_TRANSLATION_TABLE)

    # 2. Clean up zero-width and invisible control characters
    text = (
        text.replace("\u200b", "")
        .replace("\u200c", "")
        .replace("\u200d", "")
        .replace("\ufeff", "")
    )

    # 3. Handle special null-byte diacritics and decomposed Sara Am from Thai PDF fonts
    text = text.replace("ศักดิ\x00", "ศักดิ์")
    text = text.replace("พื\x00น", "พื้น")
    text = text.replace("ทั\x00ว", "ทั่ว")

    # Decomposed SARA AM with or without tone mark:
    # Nikhahit (\u0e4d) + Tone Mark (\u0e48-\u0e4b) + Sara Aa (\u0e32) -> Tone Mark + Sara Am (\u0e33)
    text = re.sub(r"\u0e4d([\u0e48-\u0e4b])\u0e32", r"\g<1>" + "\u0e33", text)
    # Tone Mark (\u0e48-\u0e4b) + Nikhahit (\u0e4d) + Sara Aa (\u0e32) -> Tone Mark + Sara Am (\u0e33)
    text = re.sub(r"([\u0e48-\u0e4b])\u0e4d\u0e32", r"\g<1>" + "\u0e33", text)
    # Plain Nikhahit + Sara Aa -> Sara Am
    text = text.replace("\u0e4d\u0e32", "\u0e33")

    # Generic null byte after vowel/consonant -> Mai Ek
    text = re.sub(
        r"([\u0e34\u0e35\u0e36\u0e37\u0e31]\s*)\x00",
        lambda m: m.group(1) + "\u0e48",
        text,
    )
    text = text.replace("\x00", "")

    # 4. Canonical Thai ordering fix:
    # Tone marks / top diacritics (\u0e47-\u0e4e) extracted before vowels (\u0e31\u0e34-\u0e3a)
    text = re.sub(r"([\u0e47-\u0e4e])([\u0e31\u0e34-\u0e3a])", r"\2\1", text)

    # 5. Fix duplicated tone marks or vowels
    text = re.sub(r"([\u0e31\u0e34-\u0e3a\u0e47-\u0e4e])\1+", r"\1", text)

    # 6. Fix detached leading vowels: 'เ จ้า' -> 'เจ้า', 'แ ผนก' -> 'แผนก', 'โ ครง' -> 'โครง'
    text = re.sub(r"([เแโใไ])\s+([ก-ฮ])", r"\1\2", text)

    # 7. Fix tone marks / diacritics preceded by space: 'ให ้' -> 'ให้', 'หน ้า' -> 'หน้า', 'ได ้' -> 'ได้', 'ใช ้' -> 'ใช้'
    text = re.sub(r"([ก-๙])\s+([\u0e31\u0e34-\u0e3a\u0e47-\u0e4e]+)", r"\1\2", text)

    # 8. Fix tone marks attached to SARA AA/AM/AH preceded by space: 'เจ ้า' -> 'เจ้า', 'สร ้าง' -> 'สร้าง'
    text = re.sub(r"([ก-ฮ])\s+([\u0e48-\u0e4b][\u0e30\u0e32\u0e33])", r"\1\2", text)

    # 9. Fix consonant separated from trailing vowels: 'ต ำแหน่ง' -> 'ตำแหน่ง'
    text = re.sub(r"([ก-ฮ])\s+([าาะำอำ])", r"\1\2", text)

    # 10. Fix floating Karan: 'เเพทย ์' -> 'เเพทย์'
    text = re.sub(r"([ก-๙])\s+([์])", r"\1\2", text)

    # 11. Common Thai compound fixes when tone mark is dropped by printer font
    text = re.sub(r"เจ\s*้า\s*หน\s*้า\s*ที(?![่้๊๋])", "เจ้าหน้าที่", text)
    text = re.sub(r"หน\s*้า\s*ที(?![่้๊๋ก-ฮ])", "หน้าที่", text)
    text = re.sub(r"เลข\s*ที(?![่้๊๋ก-ฮ])", "เลขที่", text)
    text = re.sub(r"วัน\s*ที(?![่้๊๋ก-ฮ])", "วันที่", text)

    # 12. Thai doctor / title abbreviations: 'พญ .' -> 'พญ. ', 'พ . ย . 69' -> 'พ.ย.69'
    text = re.sub(r"([ก-ฮ])\s*\.\s*([ก-ฮ])\s*\.\s*([ก-ฮ])\s*\.", r"\1.\2.\3.", text)
    text = re.sub(r"([ก-ฮ])\s*\.\s*([ก-ฮ])\s*\.", r"\1.\2.", text)
    text = re.sub(r"([ก-ฮ]{2,})\s*\.\s*", r"\1. ", text)

    # 13. Repair missing tone marks on common words dropped by PDF printer fonts
    word_repairs = [
        (r"\bเนืองจาก", "เนื่องจาก"),
        (r"\bเพือ\b", "เพื่อ"),
        (r"\bเพือนำ", "เพื่อนำ"),
        (r"\bเพือสืบ", "เพื่อสืบ"),
        (r"\bขณะนี\b", "ขณะนี้"),
        (r"\bเมือ\b", "เมื่อ"),
        (r"\bชือ\b", "ชื่อ"),
        (r"\bเพิม\b", "เพิ่ม"),
        (r"\bเพิมเติม\b", "เพิ่มเติม"),
        (r"\bเริม\b", "เริ่ม"),
        (r"\bสิทธิ(?=\s|$)", "สิทธิ์"),
    ]
    for pat, repl in word_repairs:
        text = re.sub(pat, repl, text)

    # 14. Normalize multiple spaces
    text = re.sub(r"[ \t]+", " ", text).strip()
    return text


LABEL_PATTERNS = [
    ("รหัสพนักงานผู้ขอ", r"รหัสพนักงาน(?:ผู้ขอ)?(?::|-|\s+|$)"),
    (
        "ชื่อผู้ขอ (ภาษาไทย)",
        r"ช[ื่ิือ]+\s*(?:ผู้ขอ)?\s*\(\s*ภาษาไทย\s*\)(?::|-|\s+|$)|"
        r"\bช[ื่ิือ]+\s*[-–]\s*(?:นาม)?สกุล\s*(?:\(\s*ภาษาไทย\s*\))?(?::|-|\s+|$)|"
        r"\bช[ื่ิือ]+\s*ผู้ขอ(?:ใช้งาน)?(?::|-|\s+|$)|"
        r"\bช[ื่ิือ]+พนักงาน(?::|-|\s+|$)",
    ),
    (
        "ชื่อผู้ขอ (ภาษาอังกฤษ)",
        r"ช[ื่ิือ]+\s*(?:ผู้ขอ)?\s*\(\s*ภาษาอังกฤษ\s*\)(?::|-|\s+|$)|"
        r"\bName\s*[-–]\s*Surname(?::|-|\s+|$)|"
        r"\bFull\s*Name(?::|-|\s+|$)|"
        r"\bName\s*\(English\)(?::|-|\s+|$)|"
        r"\bEnglish\s*Name(?::|-|\s+|$)",
    ),
    (
        "เลขที่บัตรประชาชน",
        r"เลข[ทิี่]+\s*บัตรประชาชน(?::|-|\s+|$)|"
        r"\bเลขประจำตัวประชาชน(?::|-|\s+|$)",
    ),
    ("ตำแหน่ง", r"ต[ำาํ]+แหน่ง(?::|-|\s+|$)"),
    ("สังกัด", r"สังกัด(?:\s*/\s*ฝ่าย)?(?::|-|\s+|$)"),
    ("Code แผนก", r"Code\s*แผนก(?::|-|\s+|$)"),
    ("แผนก", r"แผนก(?:\s*/\s*(?:คลินิก|หน่วย|ส่วน))?(?::|-|\s+|$)"),
    ("ฝ่าย", r"[ฝฟ][่้ิา]*ย(?:\s*/\s*(?:ส่วน|งาน))?(?::|-|\s+|$)"),
    ("ส่วน", r"ส่วน(?::|-|\s+|$)"),
    ("หน่วย", r"หน่วย(?::|-|\s+|$)"),
    ("E-mail", r"E-mail(?::|-|\s+|$)"),
    ("เบอร์โทรศัพท์", r"เบอร์โทรศัพท์(?::|-|\s+|$)"),
    ("ระบุผู้อนุมัติ", r"ระบุผู้อนุมัติ(?::|-|\s+|$)"),
    ("ขอแทน", r"ขอแทน(?::|-|\s+|$)"),
]


def is_other_label(text: str) -> bool:
    if not text:
        return False
    clean = re.sub(r"^[:\-\s]+", "", text).strip()
    if any(re.match(rf"^{pat}", clean) for _, pat in LABEL_PATTERNS):
        return True
    if re.search(CHECK_REGEX, text):
        return True
    if any(
        s in clean
        for s in [
            "Domain",
            "E-mail",
            "External Web",
            "Internet",
            "VPN",
            "ข้อมูลเพิ่มเติม",
            "เลือกโรงพยาบาล",
            "INFRA",
            "HIS",
            "CIS",
        ]
    ):
        return True
    return False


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
        result["ชื่อผู้เขียน (ภาษาไทย)"] = (
            "" if is_empty_or_no_data(sub_th) else sub_th
        )
        result["ชื่อผู้เขียน (ภาษาอังกฤษ)"] = (
            "" if is_empty_or_no_data(sub_en) else sub_en
        )
        result["รหัสพนักงานผู้เขียน"] = (
            "" if is_empty_or_no_data(sub_id) else sub_id
        )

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


def export_forms_to_csv(
    forms_data: list[dict[str, str]], output_csv: str = "Test.csv", mode: str = "w"
) -> int:
    file_exists = os.path.exists(output_csv)
    write_header = (
        (mode == "w") or (not file_exists) or (os.path.getsize(output_csv) == 0)
    )

    with open(output_csv, mode=mode, newline="", encoding="utf-8-sig") as f:
        writer = csv.DictWriter(f, fieldnames=COLUMNS)
        if write_header:
            writer.writeheader()
        for row in forms_data:
            clean_row = {col: row.get(col, "") for col in COLUMNS}
            writer.writerow(clean_row)

    return len(forms_data)


if __name__ == "__main__":
    import json

    if len(sys.argv) < 2:
        print("Usage: python form_parser.py <path_to_pdf>")
        sys.exit(1)
    target = sys.argv[1]
    res = parse_form_pdf(target)
    print(json.dumps(res, indent=2, ensure_ascii=False))
