# AGENTS.md

คู่มือทำงานร่วมกันของ AI agents ในโปรเจกต์ `ApoRaviz_Gift`

ให้อ่านไฟล์นี้ก่อนแก้ code หรือ docs เสมอ

## Default Working Mode

```text
execute
```

AI ต้อง implement, validate และส่งมอบงานให้ครบ โดย capture เฉพาะความรู้ใหม่ที่ใช้ซ้ำได้กลับ `../ApoRaviz_Workspace_Docs`

## Project Snapshot

- ทำอะไร: ระบบสร้างของขวัญดิจิทัลแบบ self-service ผ่านรูป ข้อความ preview การจ่ายเงิน และลิงก์ของขวัญ
- Stack: npm workspaces, Angular SSR + Tailwind/CDK, NestJS, Prisma/PostgreSQL, Cloudinary และ Opn
- สถานะ: MVP implementation

รายละเอียดเต็มอยู่ใน `README.md`, `spec-summary.md` และ `docs/implementation-plan.md`

## Workspace Rule

โปรเจกต์นี้เป็น child repo ของ workspace `ApoRaviz` และยึดกฎกลางจาก `../ApoRaviz_Workspace_Docs`:

- `WORKSPACE_RULES.md` = boundary และ stack
- `AI_UPDATE_RULE.md` = routing ความรู้
- `NEW_PROJECT_GUIDE.md` = กติกาเริ่มโปรเจกต์
- `PROJECT_START_HERE.md` = ลำดับอ่าน

รายละเอียดเฉพาะ Gift อยู่ repo นี้ ส่วน concept reusable ต้องซึมกลับ docs กลางตาม topic

## Product Invariants

- Draft ใช้ guest edit token; database เก็บเฉพาะ hash และห้าม log token
- Draft หมดอายุ 24 ชั่วโมง; public API คืนเฉพาะ gift ที่ paid และยังไม่หมดอายุ
- รูปต้องเป็น JPEG/PNG/WebP ไม่เกิน 10MB และจำนวนต้องไม่เกิน package limit ทั้ง client/server
- Preview มี watermark เสมอ; paid gift ไม่มี watermark
- Payment unlock ต้องเกิดจาก provider result/webhook ที่ยืนยันแล้ว ไม่ใช่ browser redirect
- Template ใช้ Layout × Style Pack × Decoration Pack และต้อง snapshot ตอนจ่ายเงิน
- เงินเก็บเป็นสตางค์ เวลาเก็บ UTC และ UI แสดง Asia/Bangkok

อ่านกฎ domain ฉบับย่อเพิ่มเติมที่ `.codex/skills/aporaviz-gift/SKILL.md`

## Validation

```bash
npm run build
npm test
npm run test:e2e
```

ก่อนจบงานต้องบอก test ที่รันจริง ตรวจว่าไม่มี secret ใน browser bundle และไม่ปล่อยความรู้ reusable ค้างใน chat
