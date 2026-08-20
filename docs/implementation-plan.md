# Implementation Plan

## 1 Foundation

- [x] Scaffold npm workspaces, Angular SSR และ NestJS
- [x] เพิ่ม contracts, Tailwind/CDK/icons และ root commands
- [x] เพิ่ม Prisma schema, migration, seed และ environment validation

## 2 Vertical Slice

- [x] Occasion/template/package builder
- [x] Signed media reservation/upload/confirm/reorder
- [x] Message, watermarked preview และ mock checkout
- [x] Public Story gift route พร้อม progress/finale

## 3 Lifecycle

- [x] Draft/orphan/paid gift cleanup แบบ idempotent
- [x] Renewal flow และ expiry UI
- [x] PostgreSQL advisory lock สำหรับ scheduled jobs

## 4 Opn Sandbox

- [x] PromptPay checkout adapter
- [x] HMAC webhook verification และ event idempotency
- [x] Pending payment reconciliation

## 5 Quality

- [ ] PostgreSQL-backed API E2E (ต้องเปิด Docker Desktop)
- [x] Playwright critical path บน desktop/mobile ด้วย adapter mocks
- [x] Unit tests สำหรับ contracts, token, Cloudinary signature และ Opn webhook
- [x] Responsive/accessibility/security baseline review
- [x] Final build/test ผ่านทั้ง workspace
