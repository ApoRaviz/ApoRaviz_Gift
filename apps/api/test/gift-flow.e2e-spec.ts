import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from './../src/app.module';

const describeDatabase = process.env.RUN_DATABASE_E2E === 'true' ? describe : describe.skip;

describeDatabase('Gift draft flow with PostgreSQL (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('v1');
    await app.init();
  });

  it('creates a guest draft, protects it with the token, and keeps it private', async () => {
    const created = await request(app.getHttpServer())
      .post('/v1/drafts')
      .send({ occasionKey: 'birthday' })
      .expect(201);

    expect(created.body.editToken).toHaveLength(43);
    expect(Date.parse(created.body.draftExpiresAt) - Date.parse(created.body.serverNow)).toBe(86_400_000);

    await request(app.getHttpServer()).get(`/v1/drafts/${created.body.id}`).expect(401);
    await request(app.getHttpServer())
      .get(`/v1/drafts/${created.body.id}`)
      .set('Authorization', `Bearer ${created.body.editToken}`)
      .expect(200);
    await request(app.getHttpServer()).get('/v1/gifts/not-paid').expect(404);
  });

  afterAll(async () => app.close());
});
