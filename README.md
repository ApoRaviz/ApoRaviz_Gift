# ApoRaviz_Gift

Digital Gift Builder ที่ให้ผู้ใช้สร้างของขวัญจากรูปและข้อความ ดู preview แบบมีลายน้ำ ชำระเงิน และแชร์ลิงก์ของขวัญแบบ interactive ได้ด้วยตัวเอง

## First Usable Flow

```text
เลือกโอกาส → เลือกเทมเพลต → เลือกแพ็กเกจ → อัปโหลด/เรียงรูป
→ ใส่ข้อความ → preview มีลายน้ำ → mock payment → คัดลอก public gift link
```

## Stack

- `apps/web`: Angular 22 SSR, Tailwind CSS 4, Angular CDK, Heroicons
- `apps/api`: NestJS 11, Prisma 7, PostgreSQL, Cloudinary, Opn adapter
- `packages/contracts`: shared Zod schemas, API types และ template catalog
- Node 24 จาก `.nvmrc`, package manager npm

## Run

```bash
# macOS: nvm use | Windows: nvm use 24
npm install
docker compose up -d postgres
npm run db:generate
npm run db:migrate
npm run db:seed
npm run dev
```

เปิด Web ที่ `http://localhost:4200` และ API health ที่ `http://localhost:3000/v1/health`

คัดลอก `.env.example` เป็น `.env` ก่อนรัน API และเติม Cloudinary test credentials เมื่อต้องการทดสอบ upload จริง

## Status

MVP vertical slice พร้อมใช้งานใน local environment; mock payment เป็นค่าเริ่มต้นและ Opn อยู่ test mode เท่านั้น ดูงานตรวจรับที่เหลือใน `docs/implementation-plan.md`

`npm audit` ยังรายงาน advisory ในเครื่องมือพัฒนา: `deepmerge-ts` ผ่าน Prisma CLI 7.9.1 (npm เสนอ downgrade Prisma แบบ breaking) และ `esbuild` ที่ซ้อนมากับ tsup 8.5.1 จึงไม่ใช้ `--force`; ต้องติดตาม upstream และห้ามเปิด dev server ให้ untrusted network ก่อน production activation

## Source Documents

- `spec-summary.md` = product source of truth
- `kickoff-prompt.md` = intake prompt เดิม
- `docs/architecture.md` = architecture และ data flow
- `docs/commands.md` = command เฉพาะ repo

โปรเจกต์นี้เป็น child repo ของ workspace `ApoRaviz`; กฎกลางอยู่ที่ `../ApoRaviz_Workspace_Docs`
