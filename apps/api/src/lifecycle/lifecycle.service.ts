import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { Pool } from 'pg';
import { PrismaService } from '../database/prisma.service';
import { CloudinaryService } from '../media/cloudinary.service';
import { PaymentsService } from '../payments/payments.service';

const LOCKS = {
  reservations: 71_001,
  gifts: 71_002,
  payments: 71_003,
};

@Injectable()
export class LifecycleService implements OnModuleDestroy {
  private readonly logger = new Logger(LifecycleService.name);
  private readonly lockPool: Pool;

  constructor(
    private readonly prisma: PrismaService,
    private readonly cloudinary: CloudinaryService,
    private readonly payments: PaymentsService,
    config: ConfigService,
  ) {
    this.lockPool = new Pool({ connectionString: config.getOrThrow<string>('DATABASE_URL'), max: 2 });
  }

  async onModuleDestroy(): Promise<void> {
    await this.lockPool.end();
  }

  @Cron('*/15 * * * *')
  async cleanExpiredReservations(): Promise<void> {
    await this.withLock(LOCKS.reservations, async () => {
      const expired = await this.prisma.giftMedia.findMany({
        where: { status: 'RESERVED', reservationExpiresAt: { lte: new Date() } },
        take: 100,
      });
      for (const media of expired) {
        await this.cloudinary.deleteAsset(media.cloudinaryPublicId).catch((error) => {
          this.logger.warn(`Could not remove orphan ${media.id}: ${message(error)}`);
        });
        await this.prisma.giftMedia.delete({ where: { id: media.id } }).catch(() => undefined);
      }
    });
  }

  @Cron('*/15 * * * *')
  async cleanExpiredDrafts(): Promise<void> {
    await this.cleanExpiredGifts({ draft: true });
  }

  @Cron('0 2 * * *', { timeZone: 'Asia/Bangkok' })
  async cleanExpiredPaidGifts(): Promise<void> {
    await this.cleanExpiredGifts({ draft: false });
  }

  @Cron('*/10 * * * *')
  async reconcileOpnPayments(): Promise<void> {
    if (!this.payments.shouldReconcileOpn()) return;
    await this.withLock(LOCKS.payments, async () => {
      try {
        const completed = await this.payments.reconcilePending();
        if (completed > 0) this.logger.log(`Reconciled ${completed} Opn payments`);
      } catch (error) {
        this.logger.warn(`Opn reconciliation skipped: ${message(error)}`);
      }
    });
  }

  @Cron('*/5 * * * *')
  async expirePendingPayments(): Promise<void> {
    await this.withLock(LOCKS.payments, async () => {
      const expired = await this.payments.expireStalePending();
      if (expired > 0) this.logger.log(`Expired ${expired} stale payments`);
    });
  }

  private async cleanExpiredGifts(scope: { draft: boolean }): Promise<void> {
    await this.withLock(LOCKS.gifts, async () => {
      const now = new Date();
      const gifts = await this.prisma.gift.findMany({
        where: scope.draft
          ? { OR: [{ status: { in: ['DRAFT', 'PAYMENT_PENDING'] }, draftExpiresAt: { lte: now } }, { status: 'DELETION_PENDING', nextCleanupAttemptAt: { lte: now } }] }
          : { OR: [{ status: 'PAID', giftExpiresAt: { lte: now } }, { status: 'DELETION_PENDING', nextCleanupAttemptAt: { lte: now } }] },
        include: { media: true },
        take: 50,
      });
      for (const gift of gifts) await this.deleteGift(gift.id, gift.media.map((item) => item.cloudinaryPublicId));
    });
  }

  private async deleteGift(giftId: string, publicIds: string[]): Promise<void> {
    await this.prisma.gift.update({
      where: { id: giftId },
      data: { status: 'DELETION_PENDING', nextCleanupAttemptAt: new Date() },
    }).catch(() => undefined);
    try {
      for (const publicId of publicIds) await this.cloudinary.deleteAsset(publicId);
      await this.prisma.gift.delete({ where: { id: giftId } });
    } catch (error) {
      const attempts = await this.prisma.gift.findUnique({ where: { id: giftId }, select: { cleanupAttempts: true } });
      const nextAttempts = (attempts?.cleanupAttempts ?? 0) + 1;
      await this.prisma.gift.update({
        where: { id: giftId },
        data: {
          cleanupAttempts: nextAttempts,
          lastCleanupError: message(error).slice(0, 2_000),
          nextCleanupAttemptAt: new Date(Date.now() + Math.min(nextAttempts * 15, 360) * 60_000),
        },
      });
    }
  }

  private async withLock(key: number, task: () => Promise<void>): Promise<void> {
    const client = await this.lockPool.connect();
    let acquired = false;
    try {
      const result = await client.query<{ acquired: boolean }>('SELECT pg_try_advisory_lock($1) AS acquired', [key]);
      acquired = Boolean(result.rows[0]?.acquired);
      if (!acquired) return;
      await task();
    } finally {
      if (acquired) await client.query('SELECT pg_advisory_unlock($1)', [key]);
      client.release();
    }
  }
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
