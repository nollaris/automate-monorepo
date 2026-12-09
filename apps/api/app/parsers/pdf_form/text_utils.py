"""Constants, regex patterns, and Thai text normalization for PDF form parsing."""

import re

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
