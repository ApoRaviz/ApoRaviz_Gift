import { ConfigService } from '@nestjs/config';
import type { PrismaService } from '../database/prisma.service';
import type { CloudinaryService } from '../media/cloudinary.service';
import type { PaymentsService } from '../payments/payments.service';
import { LifecycleService } from './lifecycle.service';

describe('LifecycleService', () => {
  it('does not contact PostgreSQL when Opn reconciliation is disabled', async () => {
    const service = makeService({}, {}, { shouldReconcileOpn: jest.fn().mockReturnValue(false) });
    const connect = jest.fn();
    replaceLockPool(service, { connect, end: jest.fn() });

    await service.reconcileOpnPayments();

    expect(connect).not.toHaveBeenCalled();
  });

  it('lets only the scheduler that acquired the advisory lock run cleanup', async () => {
    const findMany = jest.fn();
    const client = {
      query: jest.fn().mockResolvedValue({ rows: [{ acquired: false }] }),
      release: jest.fn(),
    };
    const service = makeService({ giftMedia: { findMany } }, {}, {});
    replaceLockPool(service, { connect: jest.fn().mockResolvedValue(client), end: jest.fn() });

    await service.cleanExpiredReservations();

    expect(findMany).not.toHaveBeenCalled();
    expect(client.release).toHaveBeenCalledTimes(1);
  });

  it('sets an immediate retry timestamp before deleting external assets', async () => {
    const update = jest.fn().mockResolvedValue({});
    const prisma = {
      gift: {
        update,
        delete: jest.fn(),
        findUnique: jest.fn().mockResolvedValue({ cleanupAttempts: 0 }),
      },
    };
    const cloudinary = { deleteAsset: jest.fn().mockRejectedValue(new Error('provider unavailable')) };
    const service = makeService(prisma, cloudinary, {});

    await deleteGift(service, 'gift-id', ['asset-id']);

    expect(update).toHaveBeenNthCalledWith(1, {
      where: { id: 'gift-id' },
      data: { status: 'DELETION_PENDING', nextCleanupAttemptAt: expect.any(Date) },
    });
    expect(update).toHaveBeenNthCalledWith(2, expect.objectContaining({
      data: expect.objectContaining({ cleanupAttempts: 1, nextCleanupAttemptAt: expect.any(Date) }),
    }));
  });
});

function makeService(prisma: object, cloudinary: object, payments: object): LifecycleService {
  return new LifecycleService(
    prisma as PrismaService,
    cloudinary as CloudinaryService,
    payments as PaymentsService,
    new ConfigService({ DATABASE_URL: 'postgresql://local:local@localhost:5432/local' }),
  );
}

function replaceLockPool(service: LifecycleService, pool: object): void {
  (service as unknown as { lockPool: object }).lockPool = pool;
}

function deleteGift(service: LifecycleService, giftId: string, publicIds: string[]): Promise<void> {
  return (service as unknown as { deleteGift(id: string, ids: string[]): Promise<void> }).deleteGift(giftId, publicIds);
}
