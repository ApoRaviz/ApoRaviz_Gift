import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { packageCatalog } from '@aporaviz-gift/contracts';
import request from 'supertest';
import { AppModule } from './../src/app.module';
import { PrismaService } from './../src/database/prisma.service';
import { CloudinaryService } from './../src/media/cloudinary.service';

const describeDatabase = process.env.RUN_DATABASE_E2E === 'true' ? describe : describe.skip;

describeDatabase('Gift flow with PostgreSQL (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const giftIds: string[] = [];

  beforeAll(async () => {
    process.env.ALLOW_MOCK_PAYMENT = 'true';
    const cloudinary = {
      createUploadSignature: jest.fn((publicId: string) => ({
        uploadUrl: 'https://cloudinary.invalid/upload',
        cloudName: 'test',
        apiKey: 'test-key',
        timestamp: 1,
        signature: 'test-signature',
        publicId,
        type: 'authenticated',
        eager: 'test-eager',
        overwrite: false,
      })),
      verifyAsset: jest.fn((publicId: string) => ({
        assetId: `asset-${publicId.split('/').at(-1)}`,
        publicId,
        bytes: 128,
        format: 'png',
        width: 1,
        height: 1,
      })),
      signedDisplayUrl: jest.fn((publicId: string) => `https://media.invalid/${publicId}`),
      signedThumbnailUrl: jest.fn((publicId: string) => `https://media.invalid/${publicId}/thumbnail`),
      deleteAsset: jest.fn().mockResolvedValue(undefined),
    };
    const moduleFixture: TestingModule = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(CloudinaryService)
      .useValue(cloudinary)
      .compile();
    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('v1');
    await app.init();
    prisma = app.get(PrismaService);
    for (const item of Object.values(packageCatalog)) {
      await prisma.giftPackage.upsert({
        where: { key: item.key },
        update: { ...item, active: true, version: 1 },
        create: { ...item, active: true, version: 1 },
      });
    }
  });

  it('creates a guest draft, protects it with the token, and keeps it private', async () => {
    const created = await createDraft();

    expect(created.editToken).toHaveLength(43);
    expect(Date.parse(created.draftExpiresAt) - Date.parse(created.serverNow)).toBe(86_400_000);

    await request(app.getHttpServer()).get(`/v1/drafts/${created.id}`).expect(401);
    await request(app.getHttpServer())
      .get(`/v1/drafts/${created.id}`)
      .set('Authorization', `Bearer ${created.editToken}`)
      .expect(200);
    await request(app.getHttpServer()).get('/v1/gifts/not-paid').expect(404);
  });

  it('enforces media limits, snapshots the DB package row, publishes, and renews', async () => {
    const created = await createDraft();
    const auth = { Authorization: `Bearer ${created.editToken}` };
    await request(app.getHttpServer())
      .patch(`/v1/drafts/${created.id}`)
      .set(auth)
      .send({ templateKey: 'birthday-pastel', packageKey: 'starter-90', title: 'Database flow' })
      .expect(200);

    const reservations = [];
    for (let index = 0; index < packageCatalog['starter-90'].maxImages; index += 1) {
      const response = await request(app.getHttpServer())
        .post(`/v1/drafts/${created.id}/media-reservations`)
        .set(auth)
        .send({ fileName: `memory-${index}.png`, mimeType: 'image/png', bytes: 128 })
        .expect(201);
      reservations.push(response.body);
    }
    await request(app.getHttpServer())
      .post(`/v1/drafts/${created.id}/media-reservations`)
      .set(auth)
      .send({ fileName: 'over-limit.png', mimeType: 'image/png', bytes: 128 })
      .expect(409);

    await request(app.getHttpServer())
      .post(`/v1/drafts/${created.id}/media/${reservations[0].mediaId}/confirm`)
      .set(auth)
      .expect(201);

    const checkout = await request(app.getHttpServer())
      .post(`/v1/drafts/${created.id}/checkouts/mock`)
      .set(auth)
      .set('Idempotency-Key', `purchase-${created.id}`)
      .send({ outcome: 'success' })
      .expect(201);
    expect(checkout.body.status).toBe('SUCCEEDED');
    expect(checkout.body.publicSlug).toBeTruthy();

    const stored = await prisma.gift.findUniqueOrThrow({ where: { id: created.id } });
    expect(stored.status).toBe('PAID');
    expect(stored.packageSnapshot).toEqual(expect.objectContaining({
      key: 'starter-90',
      priceSatang: packageCatalog['starter-90'].priceSatang,
      validityDays: packageCatalog['starter-90'].validityDays,
      version: 1,
    }));

    await request(app.getHttpServer()).get(`/v1/gifts/${checkout.body.publicSlug}`).expect(200);
    const previousExpiry = Date.parse(checkout.body.giftExpiresAt);
    const renewal = await request(app.getHttpServer())
      .post(`/v1/gifts/${checkout.body.publicSlug}/renewals`)
      .set(auth)
      .set('Idempotency-Key', `renewal-${created.id}`)
      .send({ provider: 'mock', outcome: 'success' })
      .expect(201);
    expect(Date.parse(renewal.body.giftExpiresAt) - previousExpiry).toBe(packageCatalog['starter-90'].validityDays * 86_400_000);
  });

  async function createDraft() {
    const response = await request(app.getHttpServer())
      .post('/v1/drafts')
      .send({ occasionKey: 'birthday' })
      .expect(201);
    giftIds.push(response.body.id);
    return response.body;
  }

  afterAll(async () => {
    if (giftIds.length) await prisma.gift.deleteMany({ where: { id: { in: giftIds } } });
    await app.close();
  });
});
