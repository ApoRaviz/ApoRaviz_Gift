# Commands

```bash
npm install
docker compose up -d postgres
npm run db:generate
npm run db:migrate
npm run db:seed
npm run dev
npm run build
npm test
npm run test:e2e
npm run test:e2e:db # ต้องเปิด PostgreSQL และ migrate/seed แล้ว
```

Web ใช้ port `4200`; API ใช้ `3000`; PostgreSQL local ใช้ `5432`
