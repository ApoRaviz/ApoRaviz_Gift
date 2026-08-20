# Architecture

```text
Angular SSR web
  ├─ shared contracts/template catalog
  ├─ signed direct upload ─────────────→ Cloudinary
  └─ REST API ─────────────────────────→ NestJS
                                           ├─ Prisma → PostgreSQL
                                           ├─ Cloudinary signature/admin API
                                           └─ Mock/Opn payment adapters
```

## Boundaries

- Web ถือ UI state และ opaque edit token แต่ไม่มี database/Cloudinary/Opn secret
- API เป็นเจ้าของ validation, authorization, state transition, expiry และ signed integrations
- Contracts เป็น platform-neutral; ไม่มี Angular, NestJS หรือ Prisma model
- PostgreSQL เป็น source of truth ของ gift/payment lifecycle

## Scale Safety

- API stateless และ scale หลาย replicas ได้
- media slot ใช้ database transaction นับทั้ง reserved/ready
- payment ใช้ idempotency key และ provider event unique constraint
- cron ใช้ PostgreSQL advisory lock และ cleanup retry state
