import io
from unittest.mock import MagicMock, patch

from app.form_parser import (
    COLUMNS,
    extract_person_fields_from_text,
    extract_selected_hospitals,
    is_allowed_ref_no,
    is_empty_or_no_data,
    normalize_thai_text,
    parse_form_pdf,
)


def test_normalize_thai_text_pua_and_inversion():
    # 1. PUA Mai Ek (\uf70a) and Mai Tho (\uf70b)
    pua_text = "ช\u0e37\uf70a\u0e2d\u0e1c\u0e39\uf70b\u0e02\u0e2d \u0e2b\u0e19\uf70b\u0e32\u0e17\u0e35\uf705"
    normalized = normalize_thai_text(pua_text)
    assert "ชื่อผู้ขอ" in normalized
    assert "หน้าที่" in normalized

    # 2. Inverted tone mark before upper vowel
    inverted = "\u0e0a\u0e48\u0e37\u0e2d\u0e1c\u0e39\u0e49\u0e02\u0e2d"
    assert normalize_thai_text(inverted) == "ชื่อผู้ขอ"

    # 3. Inverted tone mark before lower vowel (e.g. ผ + Mai Tho + Sara Uu)
    inverted_lower = "\u0e1c\u0e49\u0e39\u0e02\u0e2d"
    assert normalize_thai_text(inverted_lower) == "ผู้ขอ"

    # 4. Decomposed Sara Am with tone mark (e.g. น + Nikhahit + Mai Tho + Sara Aa)
    decomposed_sara_am = "น\u0e4d\u0e49\u0e32"
    assert normalize_thai_text(decomposed_sara_am) == "น้ำ"

    # 5. Detached leading vowel
    detached = "เ จ้าหน้าที่ แ ผนก โ ครงการ"
    assert normalize_thai_text(detached) == "เจ้าหน้าที่ แผนก โครงการ"

    # 6. Descender-less ญ (\uf70f) and ฐ (\uf700) paired with lower vowels (e.g. วรัญญู, รัฐฐา)
    waranyu_pua = "วรัญ\uf70f\u0e39"  # ญ + ู where ญ is descender-less \uf70f
    assert normalize_thai_text(waranyu_pua) == "วรัญญู"

    rattha_pua = "รัฐ\uf700\u0e32"  # ฐ is descender-less \uf700
    assert normalize_thai_text(rattha_pua) == "รัฐฐา"

    # 7. Medical and person title abbreviations
    titles = "พญ . สมศรี นพ . ประวิทย์ ทพญ . สุภา ภก . อนุรักษ์ น . ส . วันเพ็ญ"
    cleaned_titles = normalize_thai_text(titles)
    assert "พญ. สมศรี" in cleaned_titles
    assert "นพ. ประวิทย์" in cleaned_titles
    assert "ทพญ. สุภา" in cleaned_titles
    assert "ภก. อนุรักษ์" in cleaned_titles
    assert "น.ส. วันเพ็ญ" in cleaned_titles


def test_extract_person_fields_same_line():
    text = """
    Ref No: REQ-2026-001
    รหัสพนักงานผู้ขอ: 54321
    ชื่อผู้ขอ (ภาษาไทย): นายประสิทธิ์ ดียิ่ง
    ชื่อผู้ขอ (ภาษาอังกฤษ): Mr. Prasit Deeying
    เลขที่บัตรประชาชน: 1234567890123
    ตำแหน่ง: Senior Software Engineer
    สังกัด: IT Department
    ฝ่าย: ฝ่ายพัฒนาระบบ
    แผนก: Data & AI
    """
    fields = extract_person_fields_from_text(text)
    assert fields.get("รหัสพนักงานผู้ขอ") == "54321"
    assert fields.get("ชื่อผู้ขอ (ภาษาไทย)") == "นายประสิทธิ์ ดียิ่ง"
    assert fields.get("ชื่อผู้ขอ (ภาษาอังกฤษ)") == "Mr. Prasit Deeying"
    assert fields.get("เลขที่บัตรประชาชน") == "1234567890123"
    assert fields.get("ตำแหน่ง") == "Senior Software Engineer"
    assert fields.get("สังกัด") == "IT Department"
    assert fields.get("ฝ่าย") == "ฝ่ายพัฒนาระบบ"
    assert fields.get("แผนก") == "Data & AI"


def test_extract_person_fields_space_separated_and_doctor_titles():
    text = """
    รหัสพนักงานผู้ขอ 98765
    ชื่อผู้ขอ (ภาษาไทย) พญ. วรางคณา ดำรงศักดิ์
    ตำแหน่ง แพทย์ประจำบ้าน
    สังกัด ฝ่ายการแพทย์
    แผนก แผนกอายุรกรรม
    """
    fields = extract_person_fields_from_text(text)
    assert fields.get("รหัสพนักงานผู้ขอ") == "98765"
    assert fields.get("ชื่อผู้ขอ (ภาษาไทย)") == "พญ. วรางคณา ดำรงศักดิ์"
    assert fields.get("ตำแหน่ง") == "แพทย์ประจำบ้าน"
    assert fields.get("สังกัด") == "ฝ่ายการแพทย์"
    assert fields.get("แผนก") == "แผนกอายุรกรรม"


def test_extract_person_fields_next_line():
    text = """
    รหัสพนักงานผู้ขอ
    54321
    ชื่อผู้ขอ (ภาษาไทย)
    นายประสิทธิ์ ดียิ่ง
    ตำแหน่ง
    Data Specialist
    สังกัด
    ฝ่ายเทคโนโลยี
    """
    fields = extract_person_fields_from_text(text)
    assert fields.get("รหัสพนักงานผู้ขอ") == "54321"
    assert fields.get("ชื่อผู้ขอ (ภาษาไทย)") == "นายประสิทธิ์ ดียิ่ง"
    assert fields.get("ตำแหน่ง") == "Data Specialist"
    assert fields.get("สังกัด") == "ฝ่ายเทคโนโลยี"


def test_extract_person_fields_multi_column():
    text = """
    รหัสพนักงานผู้ขอ: 54321   ชื่อผู้ขอ (ภาษาไทย): นายประสิทธิ์ ดียิ่ง
    ตำแหน่ง: Lead Developer   สังกัด: BDMS Group
    """
    fields = extract_person_fields_from_text(text)
    assert fields.get("รหัสพนักงานผู้ขอ") == "54321"
    assert fields.get("ชื่อผู้ขอ (ภาษาไทย)") == "นายประสิทธิ์ ดียิ่ง"
    assert fields.get("ตำแหน่ง") == "Lead Developer"
    assert fields.get("สังกัด") == "BDMS Group"


def test_extract_selected_hospitals_variations():
    mock_reader = MagicMock()
    mock_reader.pages = []  # Fallback to layout text
    layout = [
        """
        เลือกโรงพยาบาล
        ✓ รพ.พญาไท 1    ✓ โรงพยาบาลเปาโล พหลโยธิน
        ประเภทการขอ
        """
    ]
    hospitals = extract_selected_hospitals(mock_reader, layout)
    assert "พญาไท 1" in hospitals
    assert "โรงพยาบาลเปาโล พหลโยธิน" in hospitals


def test_parse_form_pdf_mock_reader():
    # Test with mock PdfReader to verify section routing without relying on external system fonts
    mock_page = MagicMock()
    mock_text = """
    Ref No: REQ-2026-999
    รายละเอียดผู้ขอ
    รหัสพนักงานผู้ขอ: EMP8888
    ชื่อผู้ขอ (ภาษาไทย): นายสมศักดิ์ มั่นคง
    ชื่อผู้ขอ (ภาษาอังกฤษ): Somsak Munkong
    เลขที่บัตรประชาชน: 1100500123456
    ตำแหน่ง: System Administrator
    ✓ ขอ Username
    ขอแทน
    """
    mock_page.extract_text.return_value = mock_text

    with patch("app.parsers.pdf_form.parser.PdfReader") as MockReader:
        instance = MockReader.return_value
        instance.pages = [mock_page]

        record = parse_form_pdf(io.BytesIO(b"%PDF-1.4 test"))
        assert record["Ref No"] == "REQ-2026-999"
        assert record["รหัสพนักงานผู้ขอ"] == "EMP8888"
        assert record["ชื่อผู้ขอ (ภาษาไทย)"] == "นายสมศักดิ์ มั่นคง"
        assert record["ชื่อผู้ขอ (ภาษาอังกฤษ)"] == "Somsak Munkong"
        assert record["เลขที่บัตรประชาชน"] == "1100500123456"
        assert record["ตำแหน่ง"] == "System Administrator"
        assert record["ประเภทการขอ"] == "ขอ Username"
        for col in COLUMNS:
            assert col in record
        assert record["ฝ่าย"] == "No Data"
        assert record["Domain Phyathai (AD)"] == ""


def test_is_empty_or_no_data():
    assert is_empty_or_no_data(None) is True
    assert is_empty_or_no_data("") is True
    assert is_empty_or_no_data("   ") is True
    assert is_empty_or_no_data("-") is True
    assert is_empty_or_no_data("--") is True
    assert is_empty_or_no_data("—") is True
    assert is_empty_or_no_data("0") is True
    assert is_empty_or_no_data("00") is True
    assert is_empty_or_no_data("0000") is True
    assert is_empty_or_no_data("No Data") is True
    assert is_empty_or_no_data("no data") is True
    assert is_empty_or_no_data("N/A") is True
    assert is_empty_or_no_data("none") is True

    assert is_empty_or_no_data("John") is False
    assert is_empty_or_no_data("EMP123") is False
    assert is_empty_or_no_data("0001") is False


def test_no_data_field_mapping_and_additional_info_cleaning():
    mock_page = MagicMock()
    mock_text = """
    Ref No: REQ-2026-101
    รหัสพนักงานผู้ขอ: 0000
    ชื่อผู้ขอ (ภาษาไทย): สมคิด จิตแจ่มใส
    ชื่อผู้ขอ (ภาษาอังกฤษ): Somkid Jitjamsai
    เลขที่บัตรประชาชน: -
    ตำแหน่ง: พยาบาลวิชาชีพ
    สังกัด: -
    ฝ่าย: 00000
    แผนก: 
    ✓ Domain Phyathai (AD)
    ข้อมูลเพิ่มเติม:
    https://intranet.hospital.local/forms/view?id=999
    11/06/2026 16:30 น.
    แบบฟอร์มขอใช้บริการระบบเทคโนโลยีสารสนเทศ
    ขอเปิดสิทธิ์ใช้งานระบบ HIS วอร์ด 5 เพิ่มเติม
    หน้า 1/2
    """
    mock_page.extract_text.return_value = mock_text

    with patch("app.parsers.pdf_form.parser.PdfReader") as MockReader:
        instance = MockReader.return_value
        instance.pages = [mock_page]

        record = parse_form_pdf(io.BytesIO(b"%PDF-1.4 test"))
        assert record["Ref No"] == "REQ-2026-101"
        assert record["ชื่อผู้ขอ (ภาษาไทย)"] == "สมคิด จิตแจ่มใส"
        assert record["ชื่อผู้ขอ (ภาษาอังกฤษ)"] == "Somkid Jitjamsai"
        # 0000 mapped to No Data
        assert record["รหัสพนักงานผู้ขอ"] == "No Data"
        # '-' mapped to No Data
        assert record["เลขที่บัตรประชาชน"] == "No Data"
        assert record["สังกัด"] == "No Data"
        assert record["ฝ่าย"] == "No Data"
        assert record["แผนก"] == "No Data"
        # Service checkbox preserves checkmark value ('Y')
        assert record["Domain Phyathai (AD)"] == "Y"
        # Unchecked services preserve empty string
        assert record["External Web App"] == ""
        # ข้อมูลเพิ่มเติม: stripped browser URL, timestamp, form title, and pagination
        assert record["ข้อมูลเพิ่มเติม"] == "ขอเปิดสิทธิ์ใช้งานระบบ HIS วอร์ด 5 เพิ่มเติม"


def test_parse_form_pdf_acting_on_behalf_reads_proxy_section():
    # Page 1: Requester profile (Submitter)
    page1 = MagicMock()
    page1.extract_text.return_value = """
    Ref No: ITUPLK-26-09999
    รายละเอียดผู้ขอ
    รหัสพนักงานผู้ขอ: 629995
    ชื่อผู้ขอ (ภาษาไทย): นพ. ธนา บารมี
    ชื่อผู้ขอ (ภาษาอังกฤษ): Dr. Thana Baramee
    เลขที่บัตรประชาชน: 1100200345678
    ตำแหน่ง: แพทย์
    สังกัด: รพ. เปาโล เกษตร
    ฝ่าย: การแพทย์
    แผนก / คลินิก: ศัลยกรรม
    [X] ขอแทน
    ✓ Domain Phyathai (AD)
    ✓ E-mail (มีค่าใช้จ่าย)
    """

    # Page 2: Proxy section (Target user who needs the account)
    page2 = MagicMock()
    page2.extract_text.return_value = """
    ข้อมูลผู้ขอแทน
    ขอแทน
    รหัสพนักงาน: 780114
    ชื่อผู้ขอ (ภาษาไทย): นาย วิทวินทร์ ชนะ
    ตำแหน่ง: เจ้าหน้าที่แผนกนิติการและติดตามหนี้อื่น 1
    """

    with patch("app.parsers.pdf_form.parser.PdfReader") as MockReader:
        instance = MockReader.return_value
        instance.pages = [page1, page2]
        instance.get_fields.return_value = None

        record = parse_form_pdf(io.BytesIO(b"%PDF-1.4 test"))
        # Must extract target user (Wittawin) from proxy section
        assert record["Ref No"] == "ITUPLK-26-09999"
        assert record["ชื่อผู้ขอ (ภาษาไทย)"] == "นาย วิทวินทร์ ชนะ"
        assert record["รหัสพนักงานผู้ขอ"] == "780114"
        assert record["ตำแหน่ง"] == "เจ้าหน้าที่แผนกนิติการและติดตามหนี้อื่น 1"

        # Missing fields in proxy section fallback to requester profile,
        # except citizen ID which must never be copied from submitter.
        assert record["ชื่อผู้ขอ (ภาษาอังกฤษ)"] == "Dr. Thana Baramee"
        assert record["เลขที่บัตรประชาชน"] == "No Data"
        assert record["สังกัด"] == "รพ. เปาโล เกษตร"
        assert record["ฝ่าย"] == "การแพทย์"
        assert record["แผนก"] == "ศัลยกรรม"

        assert record["Domain Phyathai (AD)"] == "Y"
        assert record["E-mail (มีค่าใช้จ่าย)"] == "Y"

        # Structured submitter fields populated
        assert record["ชื่อผู้เขียน (ภาษาไทย)"] == "นพ. ธนา บารมี"
        assert record["ชื่อผู้เขียน (ภาษาอังกฤษ)"] == "Dr. Thana Baramee"
        assert record["รหัสพนักงานผู้เขียน"] == "629995"

        # Submitter note included in ข้อมูลเพิ่มเติม
        assert "ยื่นคำขอแทนโดย" in record["ข้อมูลเพิ่มเติม"]
        assert "ธนา บารมี" in record["ข้อมูลเพิ่มเติม"]
        assert "629995" in record["ข้อมูลเพิ่มเติม"]


def test_parse_form_pdf_not_acting_on_behalf_reads_requester_profile():
    page1 = MagicMock()
    page1.extract_text.return_value = """
    Ref No: ITUPLK-26-09998
    รายละเอียดผู้ขอ
    รหัสพนักงานผู้ขอ: 629995
    ชื่อผู้ขอ (ภาษาไทย): นพ. ธนา บารมี
    ชื่อผู้ขอ (ภาษาอังกฤษ): Dr. Thana Baramee
    เลขที่บัตรประชาชน: 1100200345678
    ตำแหน่ง: แพทย์
    สังกัด: รพ. เปาโล เกษตร
    ฝ่าย: การแพทย์
    แผนก: ศัลยกรรม
    [ ] ขอแทน
    ✓ Domain Phyathai (AD)
    """

    with patch("app.parsers.pdf_form.parser.PdfReader") as MockReader:
        instance = MockReader.return_value
        instance.pages = [page1]
        instance.get_fields.return_value = None

        record = parse_form_pdf(io.BytesIO(b"%PDF-1.4 test"))
        assert record["Ref No"] == "ITUPLK-26-09998"
        assert record["ชื่อผู้ขอ (ภาษาไทย)"] == "นพ. ธนา บารมี"
        assert record["รหัสพนักงานผู้ขอ"] == "629995"
        assert record["ชื่อผู้เขียน (ภาษาไทย)"] == ""
        assert record["ชื่อผู้เขียน (ภาษาอังกฤษ)"] == ""
        assert record["รหัสพนักงานผู้เขียน"] == ""
        assert "ยื่นคำขอแทนโดย" not in record["ข้อมูลเพิ่มเติม"]


def test_parse_form_pdf_multiline_proxy_checkbox_and_section_header():
    """Regression test for Automate.pdf layout:
    - Page 1 has `ขอแทน\\n\\uf00c` (checkmark on next line) and `Code แผนก` before `แผนก / หน่วย`.
    - Page 2 has `\\uf077ขอแทน` section with target user fields.
    """
    page1 = MagicMock()
    page1.extract_text.return_value = """
    \uf077รายละเอียดผู้ขอ (Requester Profile)
    รหัสพนักงานผู้ขอ
    750457
    ชื่อผู้ขอ ( ภาษาไทย )
    พิมพ์ลดา รวีเลิศกุลภัทร์
    ชื่อผู้ขอ ( ภาษาอังกฤษ )
    PIMLADA RAWEELOESKULLAPAT
    ตำแหน่ง
    ผู้จัดการแผนกผู้ป่วยวิกฤต
    สังกัด
    PYTN
    Code แผนก
    2602
    แผนก / หน่วย
    แผนกผู้ป่วยวิกฤต / -
    ฝ่าย
    ฝ่ายการพยาบาล / ส่วนบริการพยาบาล 1
    ขอแทน
    \uf00c
    Ref No: ITUPYTN-26-00835
    """

    page2 = MagicMock()
    page2.extract_text.return_value = """
    \uf077ขอแทน
    มี Account AD\uf00c ไม่มี Account AD
    ชื่อผู้ขอ ( ภาษาไทย )
    ปรียาพร จำรัสกุล
    ชื่อผู้ขอ ( ภาษาอังกฤษ )
    PREEYAPHON CHAMRATKUN
    รหัสพนักงานผู้ขอ
    597034
    เลขที่บัตรประชาชน
    1301701350578
    ตำแหน่ง
    พยาบาลวิชาชีพ
    สังกัด
    โรงพยาบาลพญาไท นวมินทร์
    ฝ่าย
    ฝ่ายการพยาบาล
    แผนก
    แผนกผู้ป่วยวิกฤต
    """

    with patch("app.parsers.pdf_form.parser.PdfReader") as MockReader:
        instance = MockReader.return_value
        instance.pages = [page1, page2]
        instance.get_fields.return_value = None

        record = parse_form_pdf(io.BytesIO(b"%PDF-1.4 test"))
        assert record["Ref No"] == "ITUPYTN-26-00835"
        assert record["ชื่อผู้ขอ (ภาษาไทย)"] == "ปรียาพร จำรัสกุล"
        assert record["ชื่อผู้ขอ (ภาษาอังกฤษ)"] == "PREEYAPHON CHAMRATKUN"
        assert record["รหัสพนักงานผู้ขอ"] == "597034"
        assert record["เลขที่บัตรประชาชน"] == "1301701350578"
        assert record["ตำแหน่ง"] == "พยาบาลวิชาชีพ"
        assert record["สังกัด"] == "โรงพยาบาลพญาไท นวมินทร์"
        assert record["ฝ่าย"] == "ฝ่ายการพยาบาล"
        assert record["แผนก"] == "แผนกผู้ป่วยวิกฤต"
        assert record["ชื่อผู้เขียน (ภาษาไทย)"] == "พิมพ์ลดา รวีเลิศกุลภัทร์"
        assert record["ชื่อผู้เขียน (ภาษาอังกฤษ)"] == "PIMLADA RAWEELOESKULLAPAT"
        assert record["รหัสพนักงานผู้เขียน"] == "750457"
        assert not record.get("proxy_parse_warning")


def test_parse_form_pdf_proxy_checked_but_missing_proxy_section_sets_warning():
    page1 = MagicMock()
    page1.extract_text.return_value = """
    Ref No: ITUPLK-26-09997
    รายละเอียดผู้ขอ
    รหัสพนักงานผู้ขอ: 629995
    ชื่อผู้ขอ (ภาษาไทย): นพ. ธนา บารมี
    ชื่อผู้ขอ (ภาษาอังกฤษ): Dr. Thana Baramee
    ขอแทน
    \uf00c
    """

    with patch("app.parsers.pdf_form.parser.PdfReader") as MockReader:
        instance = MockReader.return_value
        instance.pages = [page1]
        instance.get_fields.return_value = None

        record = parse_form_pdf(io.BytesIO(b"%PDF-1.4 test"))
        assert record["ชื่อผู้ขอ (ภาษาไทย)"] == "นพ. ธนา บารมี"
        assert record["ชื่อผู้เขียน (ภาษาไทย)"] == "นพ. ธนา บารมี"
        assert record["รหัสพนักงานผู้เขียน"] == "629995"
        assert record.get("proxy_parse_warning")


def test_division_department_section_hierarchy():
    # 1. Has ฝ่าย, แผนก, ส่วน -> ฝ่าย gets ฝ่าย
    page1 = MagicMock()
    page1.extract_text.return_value = """
    Ref No: REQ-001
    ชื่อผู้ขอ (ภาษาไทย): สมศักดิ์ มีดี
    รหัสพนักงานผู้ขอ: 10001
    ฝ่าย: ฝ่ายพัฒนาระบบ
    แผนก: แผนกไอที
    ส่วน: ส่วนงานพัฒนา
    """
    with patch("app.parsers.pdf_form.parser.PdfReader") as MockReader:
        MockReader.return_value.pages = [page1]
        MockReader.return_value.get_fields.return_value = None
        record = parse_form_pdf(io.BytesIO(b"%PDF-1.4 test"))
        assert record["ฝ่าย"] == "ฝ่ายพัฒนาระบบ"
        assert record["แผนก"] == "แผนกไอที"

    # 2. No ฝ่าย, has แผนก & ส่วน -> ฝ่าย gets แผนก
    page2 = MagicMock()
    page2.extract_text.return_value = """
    Ref No: REQ-002
    ชื่อผู้ขอ (ภาษาไทย): สมศักดิ์ มีดี
    รหัสพนักงานผู้ขอ: 10001
    แผนก: แผนกไอที
    ส่วน: ส่วนงานพัฒนา
    """
    with patch("app.parsers.pdf_form.parser.PdfReader") as MockReader:
        MockReader.return_value.pages = [page2]
        MockReader.return_value.get_fields.return_value = None
        record = parse_form_pdf(io.BytesIO(b"%PDF-1.4 test"))
        assert record["ฝ่าย"] == "แผนกไอที"
        assert record["แผนก"] == "แผนกไอที"

    # 3. No ฝ่าย, No แผนก, has ส่วน -> ฝ่าย gets ส่วน
    page3 = MagicMock()
    page3.extract_text.return_value = """
    Ref No: REQ-003
    ชื่อผู้ขอ (ภาษาไทย): สมศักดิ์ มีดี
    รหัสพนักงานผู้ขอ: 10001
    ส่วน: ส่วนงานพัฒนา
    """
    with patch("app.parsers.pdf_form.parser.PdfReader") as MockReader:
        MockReader.return_value.pages = [page3]
        MockReader.return_value.get_fields.return_value = None
        record = parse_form_pdf(io.BytesIO(b"%PDF-1.4 test"))
        assert record["ฝ่าย"] == "ส่วนงานพัฒนา"
        assert record["แผนก"] == "No Data"


def test_detect_request_type_all_categories():
    page_add = MagicMock()
    page_add.extract_text.return_value = """
    Ref No: REQ-101
    ✓ ขอเพิ่ม/เปลี่ยนสิทธิ์
    """
    with patch("app.parsers.pdf_form.parser.PdfReader") as MockReader:
        MockReader.return_value.pages = [page_add]
        MockReader.return_value.get_fields.return_value = None
        record = parse_form_pdf(io.BytesIO(b"%PDF-1.4 test"))
        assert record["ประเภทการขอ"] == "ขอเพิ่ม/เปลี่ยนสิทธิ์"

    page_del = MagicMock()
    page_del.extract_text.return_value = """
    Ref No: REQ-102
    [x] ขอยกเลิกผู้ใช้
    """
    with patch("app.parsers.pdf_form.parser.PdfReader") as MockReader:
        MockReader.return_value.pages = [page_del]
        MockReader.return_value.get_fields.return_value = None
        record = parse_form_pdf(io.BytesIO(b"%PDF-1.4 test"))
        assert record["ประเภทการขอ"] == "ขอยกเลิกผู้ใช้"


def test_is_allowed_ref_no():
    assert is_allowed_ref_no("ITUPYT-26-00123") is True
    assert is_allowed_ref_no("ITUPTP-26-00499") is True
    assert is_allowed_ref_no("  ituplk-26-01202 ") is True

    assert is_allowed_ref_no("ITNPYT-26-00123") is False
    assert is_allowed_ref_no("ITN-26-00001") is False
    assert is_allowed_ref_no("REQ-2026-001") is False
    assert is_allowed_ref_no("No Data") is False
    assert is_allowed_ref_no("") is False
    assert is_allowed_ref_no(None) is False
