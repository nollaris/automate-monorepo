# แผนดำเนินงาน: Import PDF ต้องดึงข้อมูลผู้ถูกขอแทน + แสดงผู้เขียน (ผู้ยื่น) บนหน้าเว็บ

> ข้อยกเว้น AGENTS.md ที่ผู้ใช้อนุมัติแล้ว: ครั้งนี้แก้ `apps/api` ได้ (parser, DB, schema)
> ส่วน `apps/web` ต้องทำตาม Design system "Provisioning Desk" เดิมทุกข้อ

## 0. ศัพท์ที่ใช้

- **ผู้เขียน / ผู้ยื่น (submitter)** = คนกรอกฟอร์ม (section "รายละเอียดผู้ขอ")
- **ผู้ถูกขอแทน (proxy / target)** = เจ้าของ account ที่จะสร้าง (section "ข้อมูลผู้ขอแทน")
- ถ้าติ๊ก "ขอแทน" → account สร้างให้ proxy, submitter เป็นแค่ผู้ยื่น

## 1. สาเหตุที่วิเคราะห์ได้ (ยังไม่ได้ยืนยันกับ PDF จริง)

ตรรกะอยู่ที่ `apps/api/app/form_parser.py` ฟังก์ชัน `parse_form_pdf` (~บรรทัด 905):
`if is_acting_on_behalf and proxy_fields: person = proxy_fields else: person = requester_fields`
เงื่อนไขเงียบ ๆ ตกไปใช้ผู้เขียนเมื่อ:

| # | สมมติฐาน | จุดในโค้ด |
|---|----------|-----------|
| H1 | ตรวจ checkbox ขอแทนไม่เจอ (`is_acting_on_behalf=False`) เช่น glyph ✓ แยก token / อยู่คนละบรรทัด / ใช้ vector ไม่ใช่ตัวอักษร | ~832-876 |
| H2 | แยก section proxy ไม่ได้ → `proxy_fields` ว่าง: header ไม่ใช่ `ข้อมูลผู้ขอแทน/รายละเอียดผู้ขอแทน/ผู้ขอแทน`, หรือ `is_proxy_section_text` ล้มเหลว | 718-795 |
| H3 | แยกได้แต่ label ใน section proxy ไม่ตรง `LABEL_PATTERNS` (เช่น `ชื่อ-สกุล`) จึงอ่านค่าไม่ออก | 237-346 |
| H4 | `split_requester_and_proxy_sections`: หน้าเดียวกันมีทั้งสอง section แต่ `m_req`/`m_proxy` จับไม่ครบ | 753-795 |

**ข้อสังเกตเพิ่ม (บั๊กแฝง):** โค้ด fallback ค่าที่ proxy ไม่มี (เช่น เลขบัตรประชาชน, สังกัด, ฝ่าย, แผนก) ไปเอาจากผู้เขียน (~907-921)
ทำให้ account ของ proxy อาจได้เลขบัตร/สังกัดของ**ผู้เขียน**ปนมา → ต้องตัดสินใจนโยบายใหม่ (ดู Phase 2.3)

## 2. Phase 1 — Reproduce และ diagnose (ทำก่อน ห้ามแก้ logic)

1. ขอ PDF จริงจากผู้ใช้ที่ติ๊กขอแทน (redact ข้อมูลได้ แต่คง layout) วางที่ `apps/api/tests/fixtures/proxy_*.pdf`
   - ถ้ายังไม่มี PDF: ใช้ mock แบบใน `apps/api/tests/test_form_parser.py` (test ที่ ~240-291) สร้างกรณี H1-H4 ทีละข้อ
2. เขียน script debug ชั่วคราวใน `apps/api/scripts/` (ลบหลังเสร็จ) ที่พิมพ์สำหรับ PDF นั้น:
   `is_acting_on_behalf`, ค่า `requester_text`/`proxy_text`, `requester_fields`, `proxy_fields`, `extract_page_tokens` รอบ "ขอแทน"
3. สรุปว่าเป็น H1/H2/H3/H4 ข้อไหน รายงานผู้ใช้ก่อนเข้า Phase 2
4. เพิ่ม failing test ที่ตรงกับสาเหตุจริง (regression test) ใน `test_form_parser.py`

**Done เมื่อ:** มี test ที่ fail ด้วยเหตุผลเดียวกับที่ผู้ใช้เจอ

## 3. Phase 2 — แก้ parser (`apps/api/app/form_parser.py`)

2.1 แก้ตามสาเหตุที่ยืนยันใน Phase 1 (ขยาย regex / spatial threshold / header alias / label alias เท่าที่จำเป็น อย่าเขียนใหม่ทั้งไฟล์)
2.2 **เพิ่ม field ผู้เขียนแบบมีโครงสร้าง** ใน `COLUMNS` และผลลัพธ์ของ `parse_form_pdf`:
   - `ชื่อผู้เขียน (ภาษาไทย)`, `ชื่อผู้เขียน (ภาษาอังกฤษ)`, `รหัสพนักงานผู้เขียน`
   - ตัวเลือกเสริม ถามผู้ใช้ก่อนทำ: `ตำแหน่งผู้เขียน`, `สังกัดผู้เขียน`
   - เติมเฉพาะเมื่อ `is_acting_on_behalf` เป็นจริง; ถ้าไม่ได้ขอแทน ปล่อยว่าง (ผู้เขียน = เจ้าของ account อยู่แล้ว)
   - ระวัง: `COLUMNS` ถูกใช้ใน CSV export (`export_forms_to_csv`) และ `UploadResultData.columns` → ตรวจว่าไม่ทำ test เดิมพัง
2.3 นโยบาย fallback: เมื่อขอแทน ห้ามเอา **เลขบัตรประชาชน** ของผู้เขียนมาใส่ให้ proxy (ข้อมูลส่วนบุคคลคนละคน)
   ส่วน สังกัด/ฝ่าย/แผนก ให้ถามผู้ใช้ว่าจะ fallback หรือปล่อยว่าง (**ต้องยืนยันก่อนเปลี่ยน behavior**)
2.4 คงข้อความ `ยื่นคำขอแทนโดย: ...` ใน `ข้อมูลเพิ่มเติม` ไว้ (test เดิมที่ ~289-291 พึ่งอยู่) เพื่อ backward compatible
2.5 ถ้าติ๊กขอแทนแต่ `proxy_fields` ว่าง → ใส่ warning ใน result (ดู 3.4) แทนการ fallback เงียบ

**Done เมื่อ:** test ใหม่ผ่าน, `pytest apps/api/tests/test_form_parser.py` ผ่านทั้งหมด

## 4. Phase 3 — Database / API

ไฟล์: `apps/api/app/database.py`, `apps/api/app/schemas/*`, `apps/api/app/routers/upload.py`

3.1 Migration แบบ idempotent ต่อจากบรรทัด ~429 (แบบเดียวกับ `citizen_id`):
```sql
ALTER TABLE public.user_requests ADD COLUMN IF NOT EXISTS submitter_name_th TEXT;
ALTER TABLE public.user_requests ADD COLUMN IF NOT EXISTS submitter_name_en TEXT;
ALTER TABLE public.user_requests ADD COLUMN IF NOT EXISTS submitter_employee_id TEXT;
ALTER TABLE public.user_requests ADD COLUMN IF NOT EXISTS proxy_parse_warning TEXT; -- ถ้าทำ 2.5
```
3.2 `save_or_update_batch` (~บรรทัด 844-876): map field ใหม่ลง INSERT และ `ON CONFLICT ... DO UPDATE`
   ใช้ `COALESCE(EXCLUDED.x, user_requests.x)` ตามแบบ `additional_info` เพื่อไม่ทับค่าเดิมด้วย null
3.3 `get_all_records` (~บรรทัด 1056-1080): คืน key ใหม่ใน record (ชื่อ key ให้ตรงกับ COLUMNS)
3.4 ตรวจ response schema ใน `schemas/` ให้ผ่าน field ใหม่ (ไม่ทำลาย contract เดิม — เพิ่ม optional เท่านั้น)
3.5 `services/paolo_sync_service.py` เรียก `save_or_update_batch` เหมือนกัน: field ใหม่ต้องเป็น optional และไม่ error ถ้า record ไม่มี
3.6 เพิ่ม/อัปเดต test: `test_db_concurrency.py` / test ที่เกี่ยวกับ record shape (ตรวจว่า upload แล้ว field ผู้เขียนถูกเก็บและอ่านกลับได้)

**Done เมื่อ:** upload PDF ขอแทน → `GET` request คืนทั้งข้อมูล proxy (เจ้าของ account) และ submitter fields

## 5. Phase 4 — Web (`apps/web` เท่านั้น ห้ามเปลี่ยนชื่อ route/props ที่ test ใช้)

ไฟล์หลัก: `apps/web/lib/api.ts` (type), `apps/web/app/(app)/requests/[ref_no]/_components/request-detail-view.tsx`
(บรรทัด ~236 อ่าน `ข้อมูลเพิ่มเติม`), `apps/web/app/(app)/requests/_components/requests-table.tsx`

4.1 เพิ่ม type ของ field ใหม่ใน `lib/api.ts` (optional)
4.2 **หน้า request view (`/requests/[ref_no]/view`)** ส่วน identity:
   - ถ้ามี submitter: แสดงแถว "ยื่นคำขอแทนโดย" = ชื่อ + รหัสพนักงาน (รหัสใช้ JetBrains Mono)
   - แยกชัดว่า "เจ้าของ account" (proxy) คือใคร, "ผู้ยื่นคำขอ" คือใคร — ใช้ชื่อเดียวกันตลอด flow
   - ถ้ามี warning (ขอแทนแต่ไม่พบข้อมูลผู้ขอแทน) → แสดง inline message บอกว่าเกิดอะไรและให้ตรวจ PDF/แก้ข้อมูลอย่างไร (สี amber ไม่ใช่ red)
   - ไม่ซ้ำข้อความ "ยื่นคำขอแทนโดย" ที่ปนอยู่ใน `ข้อมูลเพิ่มเติม` (ตัดบรรทัดนั้นออกเมื่อแสดง field ใหม่แล้ว)
4.3 **ตารางรายการ (ถ้าผู้ใช้ต้องการ):** เพิ่มคอลัมน์/ไอคอนเล็กบอกว่า "ขอแทน" + ชื่อผู้ยื่นใน tooltip หรือบรรทัดรอง ตารางต้องหนาแน่นและตัวเลขชิดขวาตามเดิม
4.4 ข้อกำหนด design ที่ต้องเช็ก: sentence case, ไม่ใช้ all-caps tracked label, ไม่ใช้ `slate-*/rose-*/emerald-*/rounded-xl/2xl`,
   บรรทัดไม่เกิน 80 ตัวอักษร, focus มองเห็นได้, contrast AA, ตรวจทั้ง light/dark และมือถือ, ไม่มี animation ตอนโหลดหน้า
4.5 เพิ่ม/อัปเดต test ใน `apps/web/tests/` สำหรับกรณี: มี submitter / ไม่มี submitter / มี warning

**Done เมื่อ:** เปิด request ที่ขอแทน เห็นทั้งเจ้าของ account และผู้ยื่นชัดเจน; request ปกติหน้าตาไม่เปลี่ยน

## 6. Phase 5 — ตรวจสอบก่อนรายงานว่าเสร็จ

```powershell
pnpm --filter web test
pnpm --filter web lint
pnpm --filter web typecheck   # ชื่อ script ตรวจจาก apps/web/package.json
cd apps/api; .venv\Scripts\python -m pytest tests -q
```
- ทดสอบมือ: upload PDF ขอแทน 1 ฉบับ + PDF ปกติ 1 ฉบับ แล้วเปิดหน้า view
- ลบ script debug ชั่วคราว, ไม่ commit PDF จริงที่มีข้อมูลส่วนบุคคล

## 7. ประเด็นที่ต้องถามผู้ใช้ก่อน/ระหว่างทำ

1. PDF ตัวอย่างที่ติ๊กขอแทน (blocker ของ Phase 1)
2. field ผู้เขียนที่ต้องเก็บ: ชื่อ + รหัสพนักงาน เพียงพอไหม หรือเอา ตำแหน่ง/สังกัดด้วย
3. แสดงที่ไหน: หน้า view อย่างเดียว หรือรวมตารางรายการ
4. นโยบาย fallback ของ proxy: เลขบัตร = ว่าง (แนะนำ), สังกัด/ฝ่าย/แผนก = fallback จากผู้เขียน หรือว่าง
5. record เก่าที่ import ไปแล้ว: ต้อง re-import เพื่อเติม field ใหม่ หรือ backfill จาก `additional_info` ("ยื่นคำขอแทนโดย: ...") ด้วย script ครั้งเดียว

## 8. ลำดับและความเสี่ยง

Phase 1 → 2 → 3 → 4 → 5 (ต้องทำตามลำดับ; Phase 4 เริ่มคู่ขนานได้เมื่อ 3.3 ตกลง key เสร็จ)

| ความเสี่ยง | การป้องกัน |
|------------|-----------|
| แก้ regex แล้วกระทบ PDF รูปแบบอื่น | รัน test parser ทั้งไฟล์ + เพิ่ม case ไม่ขอแทน |
| เพิ่ม `COLUMNS` ทำ CSV/test เดิมเพี้ยน | ตรวจการใช้ `COLUMNS` ก่อนแก้ (`upload.py`, `export_forms_to_csv`) |
| Migration กับ DB ที่มีข้อมูลอยู่ | ใช้ `ADD COLUMN IF NOT EXISTS`, nullable ทั้งหมด |
| ข้อมูลส่วนบุคคลใน fixture | redact ก่อน commit |
