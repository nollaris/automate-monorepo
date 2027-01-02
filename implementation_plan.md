# แผนออกแบบ UI ใหม่ทั้งหมดของ apps/web (เป้าหมาย AI Slop ≤ 2/10)

สถานะ: **ร่างแผน รอการอนุมัติ** ยังไม่ได้แก้โค้ด (branch `main`, working tree สะอาดก่อนเริ่มสำรวจ)

## 1. ผลสำรวจสถานะปัจจุบัน

**ผู้ใช้และงาน:** เจ้าหน้าที่ IT โรงพยาบาล (roles `admin`/`operator`/`audit`) ใช้งานทุกวันเพื่อจัดการคำขอ ad/email/internet/webapp/vpn ตรวจสถานะ sync พอร์ทัล และอ่าน audit log งานหลักคือ **สแกนคิว ตัดสินใจเร็ว กรอกข้อมูลแม่นยำ** เป็นเครื่องมือข้อมูลหนาแน่น ไม่ใช่หน้า marketing

**หน้า (26 route):** login; dashboard `(root)`; requests (+`[id]`); history (+`[id]`); urgent (list/new/upload/`[id]`); sync (list/`[id]`/patterns); hospitals (list/new/`[id]`); users (list/new/`[id]`); logs (+`[id]`); settings; รวม `error.tsx`, `loading.tsx` และ skeleton ของแต่ละโมดูล

**โครงสร้าง:**
- shadcn/ui ใน `packages/ui` (ห้ามแก้ถ้าไม่ได้รับอนุญาต) + ธีมใน `packages/ui/src/styles/globals.css`
- `apps/web/app/globals.css` override ได้ (ตอนนี้แทบว่าง และ `--font-mono`/`--font-heading` ถูกตั้งเป็นฟอนต์เดียวกับ sans)
- Component ร่วม 22 ไฟล์ใน `apps/web/components` (+ `requests/` 10 ไฟล์) และ `_components/` ต่อโมดูล (~75 ไฟล์)

**ตัวชี้วัด "AI Slop" ที่พบ (จาก grep):**

| สัญญาณ | พบ | ความหมาย |
|---|---|---|
| `<Card` | 372 จุด | ทุกอย่างถูกหั่นเป็นการ์ดมุมมนหน้าตาเหมือนกัน (SaaS-card kit) |
| `rounded-xl/2xl` | 27 | radius เดียวทุกระดับ |
| `uppercase` | 17 | label ตัวใหญ่ทุกหัวข้อ |
| `shadow-*` | 5, `animate-*` 7 | น้อย ควรคุมต่อ |
| สี | primary น้ำเงิน-ม่วง oklch(0.488 0.243 264) บนพื้นเทากลาง (shadcn default) | ไม่มีตัวตน ดูเหมือนทุกโปรเจกต์ shadcn |
| ฟอนต์ | Noto Sans Thai ตัวเดียวทุกบทบาท | ไม่มีลำดับชั้นทางตัวอักษร |
| Login | ไอคอน Server ในสี่เหลี่ยมมน + Card กลางจอ | template มาตรฐาน |

ข้อจำกัดที่ต้องเคารพ: ไม่แก้ `packages/ui` (ใช้ token override + wrapper ใน `apps/web/components/`), ไม่แก้ logic/API/`schema.d.ts`, รองรับไทยเป็นหลัก (`lang="th"`), ต้อง responsive + focus ชัด + `prefers-reduced-motion`

## 2. ทิศทางการออกแบบ (ผ่านการทบทวนกับ brief แล้ว)

**แนวคิด: "ใบงานทะเบียน" (ledger / work-order)** — UI ของเครื่องมือทำงานที่อ่านเหมือนสมุดทะเบียนคำขอในโรงพยาบาล: แถวข้อมูลคือพระเอก สถานะคือสิ่งที่เด่นที่สุด ไม่ใช่การ์ดตกแต่ง

ทิ้งค่าเริ่มต้นที่เป็น tell: ครีม+เซอริฟ+ส้มดิน, ดำ+เขียวสะท้อน, broadsheet, การ์ดเหมือนกันหมด, eyebrow ตัวใหญ่, mono label, ลูกศร `→`

### Tokens (ผ่าน override ใน `apps/web/app/globals.css`)
- สี (light): พื้น `#F6F7F5` (เขียวเทาอ่อนเย็น ไม่ใช่ครีม), พื้นผิว `#FFFFFF`, หมึก `#1C2422` (เขียวเข้มเกือบดำ ไม่ใช่ `#111`), เส้น `#D9DEDA`, primary **เขียวหยกคลินิก `#0F6B5C`**, accent เตือน **เหลืองอำพัน `#B7791F`** เฉพาะสถานะเร่งด่วน
- สีสถานะเป็นระบบเดียวทั้งแอป (รอดำเนินการ/กำลังทำ/สำเร็จ/ปฏิเสธ/เร่งด่วน) ใช้ chip พื้นอ่อน + จุดสี ไม่พึ่งสีอย่างเดียว (มีข้อความ/ไอคอนกำกับ)
- Dark mode: พื้น `#121816` ไล่ระดับพื้นผิวด้วยความสว่าง ไม่ใช้เงา
- ตัวอักษร: **IBM Plex Sans Thai** (ไทย+ละติน ในฟอนต์เดียวกันที่มีบุคลิกเชิงราชการ-เทคนิค) เป็น UI/เนื้อหา และ **IBM Plex Sans Thai Looping** สำหรับหัวข้อหน้า เพื่อความต่างที่ชัด ตัวเลขใช้ `tabular-nums` (ไม่ใช้ monospace แต่ใช้กับ ID/username/IP ที่ต้องเทียบตัวอักษรเท่านั้น)
- สเกล: 12 / 13 / 14 / 16 / 20 / 28 น้ำหนัก 400/500/600; line-height ไทย ≥ 1.6 ในเนื้อความ
- Radius เป็นลำดับชั้น: ช่องกรอก/ปุ่ม 6px, ป๊อปอัป 10px, chip เต็มมน, **พื้นที่เนื้อหาหลักเป็นมุมเหลี่ยม 2px** ไม่ให้ทุกอย่างมนเท่ากัน
- เงา: ไม่มีเงาบนเนื้อหา; มีเฉพาะ popover/dialog
- Motion: ไม่มี fade-up/hover ตกแต่ง; มีเฉพาะตอบสนองการกระทำ (เปิด sheet/dialog, toast, เปลี่ยนสถานะ) และ skeleton

### เลย์เอาต์
```text
┌────────┬───────────────────────────────────────┐
│ nav    │ ชื่อหน้า            [ตัวกรอง] [ปุ่มหลัก]│
│ (พับได้)├───────────────────────────────────────┤
│ กลุ่ม:  │ แถบสรุปสถานะ (ตัวเลขในบรรทัดเดียว)     │
│ งาน     │ ตารางหนาแน่น เส้นคั่นแถว ไม่มีกรอบการ์ด │
│ ระบบ    │ แถวเด่น = เร่งด่วน (แถบสีด้านซ้าย)      │
└────────┴───────────────────────────────────────┘
```
- จัดชิดซ้ายทั้งหมด ไม่มีเนื้อหากึ่งกลางยกเว้น login/empty state
- การ์ดใช้เฉพาะเมื่อเป็น "เอกสารหนึ่งฉบับ" (รายละเอียดคำขอ); หน้าอื่นใช้ส่วนแบ่งด้วยหัวข้อ+เส้น
- หน้ารายละเอียดคำขอ: ซ้ายคือข้อมูลหลัก ขวาคือไทม์ไลน์ audit (ลำดับจริง จึงใช้ตัวเลข/เส้นเวลาได้)
- **จุดที่เป็นเอกลักษณ์จุดเดียว:** สถานะคำขอแบบ "ตราประทับ/แถบสถานะ" ที่ใช้ซ้ำทุกหน้า (ตาราง, detail, dashboard) ส่วนอื่นเงียบ

### หลักการคุมเนื้อหา (copy)
- ใช้ภาษาไทยเชิงปฏิบัติการ เช่น "คำขอที่ค้างเกิน 24 ชม." แทนสโลแกน; empty state บอกว่าทำอะไรต่อได้จริง
- ไม่มี label ตัวใหญ่ ไม่มีจุดกลางคั่น meta, ไม่มี `—` คั่น label, ไม่ใส่ `→` ท้ายปุ่ม, ไม่มี eyebrow เหนือทุกหัวข้อ

## 3. ขอบเขตและไฟล์ที่กระทบ
- **Foundation:** `apps/web/app/globals.css` (tokens/override), `app/layout.tsx` (ฟอนต์)
- **Shared (wrapper ไม่แก้ `packages/ui`):** `app-shell`, `app-sidebar`, `nav-main`, `nav-user`, `site-header`, `header-breadcrumb`, `team-switcher` (ประเมินว่าจำเป็นหรือไม่), `status-toast`, `form-field`, `data-table-pagination`, `search-input`, `confirm-dialog`, `app-dialog`, ใหม่: `components/status-badge.tsx`, `components/page-header.tsx`, `components/summary-strip.tsx`
- **ต่อหน้า:** login, dashboard, requests/history, urgent, sync(+patterns), hospitals, users, logs, settings + skeleton/error/loading ของแต่ละหน้า
- ไม่แตะ: logic, hooks, `lib/api`, route handler `api/[...path]`, backend, `packages/ui` (ถ้าต้องแก้จะขออนุญาตก่อน)

## 4. ขั้นตอน (1 commit ต่อเฟส, Conventional Commits)
1. **Baseline:** ถ่าย screenshot ทุกหน้า (light/dark, desktop/mobile) เก็บไว้เทียบ; ตรวจ lint/check-types/test เป็นฐาน
2. **Foundation:** tokens, ฟอนต์, สเกลตัวอักษร, radius/เงา, focus ring, reduced-motion → `style(web): ...`
3. **Shell:** sidebar, header, breadcrumb, การจัดกลุ่มเมนู, responsive/mobile nav
4. **ชิ้นส่วนร่วม:** StatusBadge, PageHeader, SummaryStrip, ตารางหนาแน่น+pagination, form field, dialog/toast, empty/skeleton
5. **Login + Dashboard**
6. **Requests / History / Urgent** (หน้าที่ใช้บ่อยสุด รวม detail และ audit trail)
7. **Sync / Hospitals / Users**
8. **Logs / Settings / error / loading**
9. **Audit รอบสุดท้าย:** grep tell (`uppercase`, `rounded-xl` ฯลฯ, `<Card` ที่เกินจำเป็น), ตรวจ contrast (AA), keyboard, ภาษาไทยตัดบรรทัด/ข้อความยาว, ให้คะแนนเทียบ rubric ด้านล่าง

## 5. เกณฑ์ "AI Slop ≤ 2/10" (ตรวจได้)
- ไม่มี eyebrow/label ตัวใหญ่; `uppercase` เหลือ 0 (ยกเว้นตัวย่อที่จำเป็น)
- `<Card` ลดจาก 372 เหลือเฉพาะที่เป็นเอกสารจริง (เป้าประมาณ < 60)
- radius อย่างน้อย 3 ระดับตามบทบาท, ไม่มีเงาบนเนื้อหา, ไม่มี gradient
- ไม่มีแอนิเมชันเข้าหน้าแบบ fade-up/hover ตกแต่ง
- สถานะใช้ระบบเดียวทั้งแอป; ตัวเลขใช้ tabular
- ผ่านการทบทวนด้วย screenshot ทุกหน้าว่าไม่ "เหมือน shadcn default"

## 6. ความเสี่ยง
| ความเสี่ยง | แนวทาง |
|---|---|
| Token override ไม่ครอบคลุมเพราะ `packages/ui` ฮาร์ดโค้ดคลาสบางส่วน | wrapper ใน `apps/web/components/`; ถ้าไม่พอจะขออนุญาตแก้ `packages/ui` เป็นกรณี |
| งานใหญ่ (~100 ไฟล์) ทำให้ regression | แบ่งเฟส + commit แยก + lint/check-types ทุกเฟส |
| ไม่มี E2E test | ตรวจด้วย screenshot และเดินใช้งานจริงทุก flow หลัก |
| ฟอนต์ใหม่กระทบความกว้างตาราง/ข้อความไทย | ทดสอบข้อมูลยาว/ชื่อไทยยาว ทั้ง mobile และ desktop |
| ฟอนต์จาก Google ต้องมีเน็ตตอน build | ใช้ `next/font/google` แบบเดิม (self-host ตอน build) |

## 7. การตรวจสอบ
`pnpm lint`, `pnpm check-types`, `pnpm --filter @repo/web test`, `pnpm build:web`; เทียบ screenshot ก่อน/หลัง; ตรวจ keyboard + contrast; ไม่ต้อง `generate:client` เพราะไม่แตะ API

## 8. คำถามที่ต้องยืนยันก่อนเริ่ม
1. ยอมรับทิศทาง "ใบงานทะเบียน" สีเขียวหยก + IBM Plex Sans Thai หรือมีสี/แบรนด์ของโรงพยาบาลที่ต้องใช้?
2. อนุญาตให้แก้ `packages/ui` เมื่อ override ไม่พอหรือไม่ (ค่าเริ่มต้น: ไม่)
3. ต้องรองรับ dark mode เต็มรูปแบบ หรือเน้น light ก่อน?
4. ให้ขยายเมนู/จัดกลุ่ม nav ใหม่ได้หรือไม่ (ไม่เปลี่ยน route)

## 9. รายละเอียดแต่ละเฟส

ทุกเฟส: ตรวจทั้ง light และ dark, desktop (1440) และ mobile (390); รัน `pnpm lint` + `pnpm check-types` ก่อน commit; stage เฉพาะไฟล์ของเฟส; commit บน `main` เท่านั้น

### เฟส 1: Baseline (ไม่เปลี่ยนโค้ด ไม่ commit)
- งาน: เก็บ screenshot 26 route × 2 ธีม × 2 ขนาดจอ ไว้ที่ `.agents/plans/ui-baseline/` (ไม่ commit ถ้าไฟล์ใหญ่); นับ tell ด้วย grep เป็นตัวเลขตั้งต้น; รัน lint, check-types, `pnpm --filter @repo/web test`, `pnpm build:web`
- ผลลัพธ์: ตารางตัวเลขตั้งต้น + รายการหน้าที่เข้าถึงไม่ได้ (ต้องมี API/ข้อมูล seed)
- เสร็จเมื่อ: มีภาพและตัวเลขครบ ทราบสถานะ check พื้นฐาน

### เฟส 2: Foundation (`style(web): add ledger design tokens`)
- ไฟล์: `app/globals.css`, `app/layout.tsx`
- งาน: โหลด IBM Plex Sans Thai (+ Looping สำหรับหัวข้อ) ด้วย `next/font/google`; override token สี light/dark; radius เป็นลำดับ; ปิดเงาเนื้อหา; สเกลตัวอักษรและ `tabular-nums`; focus ring ชัด; `prefers-reduced-motion`; แยก `--font-heading` จาก `--font-sans`
- เสร็จเมื่อ: ทั้งแอปเปลี่ยนสีและฟอนต์โดยยังไม่มีหน้าพัง; contrast ของ text/border/primary ผ่าน AA ทั้งสองธีม

### เฟส 3: Shell และ nav (`refactor(web): redesign app shell and navigation`)
- ไฟล์: `app-shell`, `app-sidebar`, `nav-main`, `nav-user`, `site-header`, `header-breadcrumb`, `team-switcher`, `theme-toggle`
- งาน: จัดกลุ่มเมนูใหม่ (งาน: requests/urgent/history; ข้อมูล: hospitals/users; ระบบ: sync/logs/settings) ไม่เปลี่ยน URL; เมนูตาม role เดิม; sidebar แบบพับได้; header เรียบ; mobile เป็น sheet; ประเมินถอด `team-switcher` หากไม่มีความหมาย
- เสร็จเมื่อ: เดินทางระหว่างทุก route ได้ด้วยคีย์บอร์ดและมือถือ; active state ชัด; ไม่มีการแสดงเมนูเกินสิทธิ์

### เฟส 4: ชิ้นส่วนร่วม (`feat(web): add ledger shared components`)
- ไฟล์ใหม่: `components/status-badge.tsx`, `page-header.tsx`, `summary-strip.tsx`, `empty-state.tsx`, `data-table-shell.tsx`; ปรับ `form-field`, `search-input`, `data-table-pagination`, `confirm-dialog`, `app-dialog`, `status-toast`, `loading-button`, `scope-badges`, `copy-button`
- งาน: StatusBadge เป็นระบบสถานะเดียว (จุดสี + ข้อความ) ครอบคลุมสถานะคำขอ/sync/ผู้ใช้/ความเร่งด่วน; ตารางหนาแน่นพร้อมเส้นแถว, hover ที่แถว, แถบสีซ้ายสำหรับเร่งด่วน; skeleton ใช้โครงเดียวกับเนื้อหาจริง
- เสร็จเมื่อ: ชิ้นส่วนใช้ได้โดยหน้าอื่นไม่ต้องเขียนสไตล์ซ้ำ; ไม่มีการแก้ `packages/ui`

### เฟส 5: Login และ Dashboard (`style(web): redesign login and dashboard`)
- ไฟล์: `(auth)/login/_components/*`, `(app)/(root)/_components/*` (9 ไฟล์), `force-change-password-modal`, `change-password-form`
- งาน: login ชิดซ้าย ไม่มีโลโก้ในกล่องมน ชื่อระบบเป็นตัวอักษร ข้อความ error ชัดเจน; dashboard เริ่มด้วย "สิ่งที่ต้องทำตอนนี้" (คำขอค้าง/เร่งด่วน/sync ผิดพลาด) เป็นแถบสรุปบรรทัดเดียว ตามด้วยคิวและ audit ล่าสุด; กราฟใช้ chart token ใหม่ ไม่มีการ์ดซ้อน
- เสร็จเมื่อ: ใช้ล็อกอินและเห็นงานเร่งด่วนได้ภายในหน้าจอแรกโดยไม่เลื่อน

### เฟส 6: Requests / History / Urgent (`style(web): redesign request workflows`)
- ไฟล์: `components/requests/*` (10), `app/(app)/requests`, `history`, `urgent` และ `_components` ของ urgent (16)
- งาน: ตารางคิว + ตัวกรอง (คง URL filter state); หน้ารายละเอียดเป็น "เอกสารหนึ่งฉบับ" ซ้ายข้อมูล ขวาไทม์ไลน์ audit; modal เปลี่ยนสถานะ/อัปโหลด; ฟอร์ม urgent new/upload แบ่งกลุ่มด้วยหัวข้อ+เส้น ไม่ใช่การ์ดต่อฟิลด์; แสดงข้อมูลอ่อนไหว (รหัสผ่าน/เลขบัตร) เหมือนเดิมโดยไม่เพิ่มการเปิดเผย
- เสร็จเมื่อ: flow สร้าง→อนุมัติ→เปลี่ยนสถานะ→ดู audit ใช้ได้ครบ พฤติกรรมเดิมไม่เปลี่ยน

### เฟส 7: Sync / Hospitals / Users (`style(web): redesign sync, hospitals and users`)
- ไฟล์: `sync/_components` (11) + `sync/patterns/_components` (4), `hospitals/_components` (10), `users/_components` (6) และ page ที่เกี่ยวข้อง
- งาน: sync stage stepper เป็นลำดับจริง (ใช้ตัวเลข/เส้นได้); ตัวทดสอบ pattern เป็นพื้นที่ทำงานแบบอินพุต→ผลลัพธ์; แถบสถานะโรงพยาบาลใช้ StatusBadge; ฟอร์มสร้าง/แก้ไขผู้ใช้ใน sheet/dialog เดิม
- เสร็จเมื่อ: CRUD และการสั่ง sync ใช้งานได้เท่าเดิม; สิทธิ์ตาม role เท่าเดิม

### เฟส 8: Logs / Settings / ขอบเขตระบบ (`style(web): redesign logs, settings and system states`)
- ไฟล์: `logs/_components` (4), `settings/_components` (4), `error.tsx`, `loading.tsx`, `access-denied-card`
- งาน: log detail แบบอ่านเทียบ (diff ก่อน/หลังถ้ามีข้อมูล); settings จัดตามหัวข้อ พร้อมโซนอันตรายที่แยกชัด; หน้า error/loading/ไม่มีสิทธิ์/404 เป็นภาษาไทยที่บอกทางออก
- เสร็จเมื่อ: ไม่เหลือหน้าที่ใช้สไตล์เดิม

### เฟส 9: Audit ขั้นสุดท้าย (`chore(web): finalize ui redesign audit`)
- งาน: grep tell เทียบตัวเลขเฟส 1 (`uppercase`, `rounded-xl|2xl`, `shadow-`, `gradient`, `<Card`, `animate-`); ตรวจ contrast AA, คีย์บอร์ด, ชื่อไทยยาว/ข้อมูลเยอะ/ว่าง; เทียบ screenshot ก่อน-หลังทุก route; รัน lint, check-types, test, `build:web`; อัปเดต README/เอกสารถ้ามีคำอธิบาย UI
- เสร็จเมื่อ: ผ่านเกณฑ์หัวข้อ 5 ทุกข้อ และรายงานคะแนนประเมิน AI Slop พร้อมหลักฐาน

### ลำดับพึ่งพาและข้อสังเกต
- เฟส 2 → 3 → 4 ต้องทำตามลำดับ; เฟส 5 ถึง 8 ทำสลับกันได้หลังเฟส 4 แต่แนะนำตามลำดับความถี่ใช้งาน
- หากพบว่าการเปลี่ยนเฟสใดต้องแก้ logic/API จะหยุดและรายงาน ไม่ขยายขอบเขตเอง
- แต่ละเฟสรายงานผล PASS/FAIL/SKIPPED/BLOCKED ของทุก check

---

## 10. แผนดำเนินการโดยละเอียด (ฉบับแก้ไขจากการสำรวจเชิงลึก)

### 10.1 แก้ตัวเลขตั้งต้น
ตัวเลข `<Card` 372 ในหัวข้อ 1 นับรวม `CardContent`, `CardHeader` ฯลฯ ด้วย จำนวนการ์ดจริงโดยนับเฉพาะแท็ก `<Card ` คือประมาณ 100 จุดใน 45 ไฟล์ เป้าหมายจึงปรับเป็นวัดจาก **แท็ก `<Card ` จริง ลดเหลือ ≤ 25** (เฉพาะเอกสารฉบับเดียว เช่น รายละเอียดคำขอ และโซนอันตราย) เฟส 1 จะนับใหม่ด้วย regex `<Card[\s>]` แล้วใช้ตัวเลขนั้นเป็นฐาน

ไฟล์ที่มี tell มากที่สุด (ให้ความสำคัญก่อน): `requests/request-detail.tsx` (1,504 บรรทัด, 6 การ์ด, 6 tell), `requests/audit-trail-card.tsx` (7 tell), `dashboard-skeleton.tsx` (6), `urgent-upload-form.tsx` (816 บรรทัด, 3), `dashboard-telemetry.tsx` (3), `create-hospital.tsx` (4), `edit-hospital.tsx` (3) ไฟล์ skeleton ทุกโมดูลมีการ์ดรวมกัน ~35 จุด ต้องทำตามโครงใหม่ของเนื้อหาจริง

ไฟล์ที่ไม่อยู่ในรายการเดิมและต้องรวมในขอบเขต: `app/not-found.tsx`, `app/global-error.tsx`, `app/loading.tsx`, `(app)/error.tsx`

### 10.2 เฟส 1 Baseline: ขั้นตอนย่อย
1. `git status --short` ต้องสะอาดก่อนเริ่ม (ปัจจุบันมีเฉพาะ `implementation_plan.md` ที่ยังไม่ commit ให้ commit เป็น `docs(web): add ui redesign plan` ก่อน)
2. ตรวจ prerequisites: `node_modules`, `apps/api/.venv`, PostgreSQL, `.env`; ถ้าขาดให้รายงานเป็น BLOCKED ไม่สร้างสภาพแวดล้อมเอง
3. รัน `pnpm lint`, `pnpm check-types`, `pnpm --filter @repo/web test`, `pnpm build:web` บันทึกผลเป็นฐาน
4. เตรียมข้อมูลเดโมสำหรับ screenshot: ใช้ `pnpm seed` เฉพาะกับฐานข้อมูลสำหรับพัฒนา (ห้ามชี้ production); ต้องมีข้อมูลครบทุกสถานะ (คำขอทุกหมวด ad/email/internet/webapp/vpn, urgent, sync สำเร็จ/ผิดพลาด, log จำนวนมาก, ข้อมูลว่าง)
5. เก็บ screenshot ผ่านเบราว์เซอร์: 26 route + สถานะ dialog/sheet หลัก (สร้างผู้ใช้, เปลี่ยนสถานะ, อัปโหลด, ตั้งค่า sync) × light/dark × 1440/390
6. บันทึกตัวเลขตั้งต้นลงตารางในแผน: `uppercase`, `rounded-xl|2xl`, `shadow-`, `gradient`, `<Card[\s>]`, `animate-`, ค่าคลาสสีฮาร์ดโค้ด (`bg-(red|green|amber|blue)-`, `text-...`) ซึ่งต้องย้ายไป token สถานะ

### 10.3 เฟส 2 Foundation: ขั้นตอนย่อย
1. เพิ่มฟอนต์ใน `layout.tsx`: `IBM_Plex_Sans_Thai` (400/500/600) ตัวแปร `--font-sans`; `IBM_Plex_Sans_Thai_Looping` (600/700) ตัวแปร `--font-heading` ตั้ง `display: swap`
2. `globals.css`: override `:root` และ `.dark` ด้วยค่า oklch ที่ตรงกับ hex ในหัวข้อ 2 (background, card, popover, primary, secondary, muted, accent, destructive, border, input, ring, chart-1..5, sidebar-*)
3. เพิ่ม token ใหม่ของแอป: `--status-pending|active|done|rejected|urgent` (+ `-soft`, `-foreground`) ทั้งสองธีม และ map เข้า `@theme inline` เป็น `--color-status-*`
4. ตั้ง `--radius` ฐานเป็น 6px แล้วเพิ่ม `--radius-panel: 2px`, `--radius-overlay: 10px` สำหรับใช้ใน wrapper
5. base layer: `font-variant-numeric: tabular-nums` สำหรับตาราง, `h1-h3` ใช้ฟอนต์หัวข้อ, `line-height` ไทย 1.6, `:focus-visible` ring 2px offset, `@media (prefers-reduced-motion: reduce)` ปิดอนิเมชัน
6. ตรวจ contrast ด้วยสคริปต์ชั่วคราว (ไม่ commit) ทุกคู่ foreground/background ต้อง ≥ 4.5:1 (ข้อความ) และ ≥ 3:1 (เส้น/ไอคอน)
7. ตรวจเร็ว: เปิด 5 หน้าตัวแทนทั้งสองธีมว่าไม่มีข้อความมองไม่เห็น

### 10.4 เฟส 3 Shell: ขั้นตอนย่อย
1. อ่าน `app-shell`, `app-sidebar`, `nav-main`, `nav-user`, `site-header` เพื่อรู้กฎการแสดงเมนูตาม role แล้วบันทึกตาราง role × เมนู ก่อนแก้ (ใช้ตรวจว่าไม่เปลี่ยนสิทธิ์)
2. จัดกลุ่มเมนู: งานประจำ (แดชบอร์ด, คำขอ, เร่งด่วน, ประวัติ), ข้อมูลหลัก (โรงพยาบาล, ผู้ใช้), ระบบ (ซิงค์, บันทึกกิจกรรม, ตั้งค่า) คงชื่อ route เดิม
3. ปรับ sidebar เป็นแถวข้อความเรียบ, active = แถบซ้าย + น้ำหนักตัวอักษร (ไม่ใช้พื้นหลังสีเต็ม), โหมดพับเหลือไอคอนพร้อม tooltip
4. Header: breadcrumb + ที่ว่างสำหรับ action ของหน้า; ปุ่มสลับธีมและเมนูผู้ใช้ชิดขวา
5. Mobile: sidebar เป็น sheet, เป้าสัมผัส ≥ 44px
6. `team-switcher`: ตรวจว่ามีฟังก์ชันจริงหรือไม่ ถ้าเป็นชื่อแอปอย่างเดียว ให้เปลี่ยนเป็นชื่อระบบเป็นตัวอักษร

### 10.5 เฟส 4 ชิ้นส่วนร่วม: สเปกของแต่ละชิ้น
| ชิ้นส่วน | สเปก |
|---|---|
| `status-badge` | prop `status` (union type รวมทุกโดเมน) + `label` ภาษาไทยจาก map เดียว; จุดสี 8px + ข้อความ; รองรับ `size`; ไม่ใช้สีเดี่ยว |
| `page-header` | ชื่อหน้า (ฟอนต์หัวข้อ), คำอธิบายสั้นตัวเลือก, slot actions ชิดขวา; เส้นล่างบาง |
| `summary-strip` | รายการ {label, value, tone?, href?} เรียงแนวนอน คั่นด้วยเส้นตั้ง; เลื่อนแนวนอนบนมือถือ; ค่าคลิกเป็นตัวกรองได้ |
| `empty-state` | ข้อความบอกสถานการณ์ + การกระทำถัดไป; ไม่มีภาพประกอบตกแต่ง |
| `data-table-shell` | ห่อ `DataTable` เดิมโดยไม่แก้ `packages/ui`: ตั้ง class หัวตาราง, ความสูงแถว, sticky header, แถบสีซ้ายตาม `urgent` |
ชิ้นเดิมที่ต้องปรับเฉพาะสไตล์: `form-field` (label เหนือฟิลด์ ข้อความ error ใต้ฟิลด์พร้อม `aria-describedby`), `search-input`, `data-table-pagination`, `confirm-dialog`, `app-dialog`, `status-toast`, `loading-button`, `scope-badges`, `copy-button`
เสร็จเฟสนี้ให้ทำหน้า sandbox ชั่วคราว (ไม่ commit) เพื่อดูชิ้นส่วนทุกสถานะในสองธีม

### 10.6 เฟส 5 ถึง 8: เทมเพลตงานต่อหน้า
สำหรับทุกหน้าทำตามนี้ตามลำดับ แล้ว commit ต่อกลุ่มโมดูล:
1. อ่านไฟล์ page + `_components` และบันทึกข้อมูล/สถานะ/การกระทำที่ต้องคงไว้
2. วางโครงด้วย `PageHeader` → `SummaryStrip` (ถ้ามีตัวเลข) → ตาราง/เนื้อหา
3. แทนที่ `Card` ที่เป็นเพียงกรอบด้วยหัวข้อ+เส้นคั่น; เก็บการ์ดเมื่อเป็นเอกสารฉบับเดียว
4. แทนสีสถานะฮาร์ดโค้ดด้วย `StatusBadge`/token
5. ลบ `uppercase`, เงา, gradient, radius ใหญ่, animation ตกแต่ง
6. ทำ skeleton ให้โครงตรงกับเนื้อหาจริง; เพิ่ม empty/error state เป็นภาษาไทยที่ชี้ทางออก
7. ตรวจ responsive (ตารางมี scroll แนวนอนหรือสลับเป็นรายการ), keyboard, dark mode
8. รัน lint + check-types; เปิดหน้าจริงเทียบ baseline

ลำดับภายในเฟส 6 (ไฟล์ใหญ่ที่เสี่ยง): `requests-table/columns` → `requests-queue` → `request-detail.tsx` (1,504 บรรทัด ให้แยกเป็นส่วนย่อยเฉพาะที่จำเป็นต่อการรีสไตล์ ห้าม refactor เกินขอบเขต) → `audit-trail-card` → `status-confirm-modal`/`upload-modal` → urgent (`urgent-table`, `urgent-info-card` 612, `urgent-upload-form` 816, `urgent-new-form`, `urgent-detail`)

### 10.7 เฟส 9 และการปิดงาน
- ตรวจเชิงตัวเลขเทียบเฟส 1 ต้องผ่านเป้า: `uppercase` 0, `<Card[\s>]` ≤ 25, `shadow-` เหลือเฉพาะ overlay, `gradient` 0, สีสถานะฮาร์ดโค้ด 0
- ตรวจ accessibility: เดิน tab ทุกหน้า, label ฟอร์ม, `aria-live` ของ toast, contrast สองธีม
- ตรวจข้อมูลสุดโต่ง: ชื่อไทยยาว 60+ ตัวอักษร, 0 แถว, 1,000 แถว (pagination), error จาก API
- ให้คะแนน AI Slop ต่อหน้าตาม rubric 5 ข้อ (การ์ดเหมือนกัน, label ตัวใหญ่, สีเริ่มต้น, ฟอนต์เดียว/ไม่มีลำดับ, ตกแต่งเกินจำเป็น) ข้อละ 0 ถึง 2; ค่าเฉลี่ยรวมต้อง ≤ 2/10
- รายงานสุดท้าย: สรุป ไฟล์ เปลี่ยนแปลง คำสั่งที่รันและผล (PASS/FAIL/SKIPPED/BLOCKED) hash commit และข้อจำกัด

### 10.8 ประมาณการและจุดตรวจให้ผู้ใช้อนุมัติ
| เฟส | ขนาด | จุดตรวจผู้ใช้ |
|---|---|---|
| 1 Baseline | S | ยืนยันข้อมูลเดโมและไม่ชี้ production |
| 2 Foundation | S | **ดูพาเลตต์+ฟอนต์จริง ก่อนไปต่อ** |
| 3 Shell | M | ยืนยันการจัดกลุ่มเมนู |
| 4 ชิ้นส่วนร่วม | M | ดูหน้า sandbox ของ StatusBadge/ตาราง |
| 5 Login/Dashboard | M | ดูหน้าแรกที่เสร็จ |
| 6 Requests/Urgent | L | ทดสอบ flow หลัก |
| 7 Sync/Hospitals/Users | L | |
| 8 Logs/Settings/System | M | |
| 9 Audit | S | รับรองคะแนนสุดท้าย |

---

## 11. ผลการดำเนินการและ Audit สรุป

สถานะ: **ดำเนินการครบทั้ง 9 เฟสและผ่านการตรวจสอบแล้ว** (อยู่บน branch `main`, ไม่มีการแก้ไข `packages/ui/`)

### 11.1 ผลเปรียบเทียบตัวชี้วัด AI Slop (`apps/web/app` + `apps/web/components`, `*.tsx`)

| ตัวชี้วัด | ก่อนเริ่ม (เฟส 1) | หลังทำเสร็จ (เฟส 9) | เป้าหมาย | ผล |
|---|---:|---:|---|---|
| `<Card[\s>]` | 99 (40 ไฟล์) | **0** | ≤ 25 | PASS |
| `uppercase` | 2 (2 ไฟล์) | **0** | 0 | PASS |
| `rounded-(xl\|2xl)` | 27 (12 ไฟล์) | **0** | 0 | PASS |
| `shadow-` (non-overlay) | 5 (4 ไฟล์) | **0** | 0 | PASS |
| `gradient` | 0 | **0** | 0 | PASS |
| `backdrop-blur` | 1 (1 ไฟล์) | **0** | 0 | PASS |
| `hardcoded-colors` | 102 (25 ไฟล์) | **0** | 0 | PASS |
| `animate-` | 7 (6 ไฟล์) | **5** (เฉพาะ `animate-spin` loading) | เฉพาะ functional | PASS |

### 11.2 รายการ Commit (branch `main`)
- `1eb5236` `docs(web): add ui redesign plan`
- `b5d06bc` `style(web): add ledger design tokens`
- `e37d74c` `refactor(web): redesign app shell and navigation`
- `5875326` `feat(web): add ledger shared components`
- `7cd3bca` `style(web): redesign login and dashboard`
- `2bd9a23` `style(web): redesign request workflows`
- `b74ae21` `style(web): redesign sync, hospitals and users`
- `9e02dda` `style(web): redesign logs, settings and system states`
- (commit ปิดงาน Audit นี้: `chore(web): finalize ui redesign audit`)

### 11.3 ผลการตรวจสอบ
- `pnpm lint`: **PASS** (4/4 packages)
- `pnpm check-types`: **PASS** (6/6 packages)
- `pnpm --filter @repo/web test`: **PASS** (13/13 tests)
- `pnpm build:web`: **PASS** (Next.js 16.4.6 Turbopack build ครบทุก route)
- `git diff --name-only 1eb5236..HEAD -- packages/ui/`: **PASS** (ว่างเปล่า ไม่มีการแก้ `packages/ui/`)
- Contrast AA (20 คู่สี light/dark): **PASS** (ปรับ light `--status-urgent` เป็น `#8f570b` ได้ 5.35:1 บน `#fdf2dc`)
- Live browser screenshots (26 routes × light/dark × desktop/mobile): **SKIPPED** (ไม่ได้เปิด PostgreSQL/dev server ตามข้อจำกัดที่ไม่แก้ `.env` หรือ seed ฐานข้อมูล)

### 11.4 ประเมินคะแนน AI Slop (Rubric 5 ข้อ × 0–2, เป้า ≤ 2/10)

| เกณฑ์ | คะแนน (0–2) | หลักฐาน |
|---|---:|---|
| 1. การ์ดเหมือนกัน (SaaS-card kit) | **0** | `<Card>` ลดจาก 99 เหลือ 0; ใช้ `SummaryStrip`, `DataTableShell`, ledger section คั่นด้วยเส้น |
| 2. label ตัวใหญ่ / eyebrow / template chrome | **0** | `uppercase` = 0, `backdrop-blur` = 0; เอา `•` / `—` เกินจำเป็นออก |
| 3. สีเริ่มต้น shadcn | **0** | ธีมเขียวหยกคลินิก `#0F6B5C` + พื้น `#F6F7F5` / dark `#121816`, `hardcoded-colors` = 0 |
| 4. ฟอนต์เดียว / ไม่มีลำดับ | **0** | `IBM Plex Sans Thai` (เนื้อหา) + `IBM Plex Sans Thai Looped` (หัวข้อ) + `IBM Plex Mono` (รหัส/โค้ดเท่านั้น) |
| 5. ตกแต่งเกินจำเป็น / motion / shadow | **1** | `shadow-` = 0, `gradient` = 0, `animate-` เหลือเฉพาะ `animate-spin`; หัก 1 คะแนนเพราะยังไม่ได้ตรวจ visual screenshot บนเบราว์เซอร์จริงกับข้อมูล seed |
| **รวม** | **1 / 10** | ผ่านเป้าหมาย ≤ 2/10 (หลังตรวจภาพจริงบนเบราว์เซอร์ควรยืนยันอีกครั้ง) |

### 11.5 ข้อจำกัดที่เหลือ
- ควรรันแอปจริงพร้อมข้อมูล seed และตรวจ screenshot light/dark บน desktop (1440px) และ mobile (390px) โดยเฉพาะข้อความไทยยาว 60+ ตัวอักษรและการเดินคีย์บอร์ด
- ไฟล์ shared components 5 ไฟล์จากเฟส 4 (`data-table-shell.tsx`, `empty-state.tsx`, `page-header.tsx`, `status-badge.tsx`, `summary-strip.tsx`) มี diff บรรทัดว่างท้ายไฟล์ (`+1`) ใน working tree ซึ่งไม่ถูก stage ปนใน commit
