# ApoRaviz Gift — Product Source of Truth

อัปเดตล่าสุด: 20 สิงหาคม 2026

## เป้าหมาย MVP

Digital Gift Builder แบบ self-service สำหรับผู้ใช้ทั่วไป สร้างของขวัญจากรูปและข้อความ ดู preview ที่มีลายน้ำ ทดลองชำระเงิน และแชร์ public link ซึ่งผู้รับเปิดแบบ Story tap-to-reveal ได้ โดยไม่ต้องมี account

## ขอบเขตที่ทำ

- 3 occasions: วันเกิด, วันครบรอบ, งานแต่งงาน
- 1 layout: `story-reveal`; template config 7 แบบจาก `layoutKey + stylePackKey + decorationPackKey + configVersion`
- แพ็กเกจ `starter-90`: 129 บาท, 6 รูป, 90 วัน, renewal sandbox 49 บาท
- แพ็กเกจ `premium-365`: 299 บาท, 10 รูป, 365 วัน, renewal sandbox 99 บาท
- JPEG/PNG/WebP ไม่เกิน 10MB ผ่าน Cloudinary signed direct upload แบบ authenticated asset
- Guest draft 24 ชั่วโมง, mock payment success/failure/retry, Opn PromptPay test mode, public link, expiry/renewal และ cleanup jobs

## กติกาหลัก

- Edit token เป็น random 256-bit; ส่งกลับเพียงตอนสร้างและเก็บเฉพาะ SHA-256 hash ในฐานข้อมูล ตัว token อยู่ใน local storage และห้ามอยู่ใน URL/log
- เวลาใช้ UTC จาก server; UI คำนวณ countdown ด้วย `serverNow` และ `draftExpiresAt`; แสดงวันตาม Asia/Bangkok
- เงินทุกจำนวนเป็น integer สตางค์ ราคาปัจจุบันเป็น sandbox config ไม่ใช่ราคาขายจริง
- ต้องเลือกแพ็กเกจก่อนอัปโหลด; นับทั้ง `RESERVED` และ `READY` ใน transaction; reservation หมดอายุ 10 นาที
- อัปเกรดแพ็กเกจได้เสมอ; ดาวน์เกรดได้เมื่อจำนวนรูปไม่เกิน limit ใหม่
- Gift: `DRAFT → PAYMENT_PENDING → PAID → DELETION_PENDING`; รายการ purchase ที่ถูกยกเลิกหรือค้างเกิน 30 นาทีเปลี่ยน `PAYMENT_PENDING → DRAFT`; payment: `PENDING | SUCCEEDED | FAILED`; purpose: `PURCHASE | RENEWAL`
- ตอนชำระสำเร็จ snapshot template/package config ลง gift เพื่อไม่ให้ gift เดิมเปลี่ยนตาม catalog รุ่นใหม่
- Public API คืนเฉพาะ gift ที่ `PAID` และยังไม่หมดอายุ; preview ใช้ CSS overlay วาง watermark คลุม composition เสมอ โดยไม่ได้ฝังลายน้ำลงในไฟล์ภาพต้นฉบับ
- Browser redirect ไม่ใช่หลักฐานการจ่ายเงินจริง; Opn ต้องผ่าน signed, replay-limited, idempotent webhook และตรวจ charge กับ provider
- Checkout, webhook, media confirm/delete, cleanup และ renewal ต้อง idempotent; scheduled jobs ใช้ PostgreSQL advisory lock ผ่าน connection เดิมตลอดช่วงถือ lock

## API

- `POST /v1/drafts`; `GET/PATCH /v1/drafts/:id`
- `POST /v1/drafts/:id/media-reservations`; `POST .../media/:mediaId/confirm`; `DELETE .../media/:mediaId`; `PUT .../media-order`
- `POST /v1/drafts/:id/checkouts/mock`; `POST /v1/drafts/:id/checkouts/opn`; `GET /v1/payments/:id`; `POST /v1/payments/:id/cancel`
- `POST /v1/webhooks/opn`; `GET /v1/gifts/:slug`; `POST /v1/gifts/:slug/renewals`

## นอก MVP

วิดีโอ, MP4 export, login/account, password-protected gift, email delivery, card payment, admin UI, live payment activation และ production deployment

## Rollout

- Local PostgreSQL ใช้ Docker; production database ใช้ Supabase/Neon ผ่าน `DATABASE_URL`/`DIRECT_URL`
- Automated tests mock Cloudinary/Opn; manual upload ต้องมี test credentials
- Opn รับเฉพาะ test keys; การเปิด live charge ต้องได้รับการยืนยันเป็นงานแยก
- ไม่มีการ push, deploy หรือสร้าง provider account อัตโนมัติ

รายละเอียด implementation อยู่ที่ `docs/implementation-plan.md` และสถาปัตยกรรมอยู่ที่ `docs/architecture.md`; `kickoff-prompt.md` เป็น intake เดิม ไม่ใช่ source of truth ปัจจุบัน
