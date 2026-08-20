import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  packageCatalog,
  type PackageKey,
  type PaymentDto,
  type PaymentPurpose,
} from '@aporaviz-gift/contracts';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { PrismaService } from '../database/prisma.service';
import { GiftsService } from '../gifts/gifts.service';
import { Prisma } from '../generated/prisma/client';
import { OpnService, type OpnCharge } from './opn.service';

const DAY_MS = 86_400_000;

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gifts: GiftsService,
    private readonly config: ConfigService,
    private readonly opn: OpnService,
  ) {}

  async mockCheckout(giftId: string, token: string, idempotencyKey: string, outcome: 'success' | 'failure'): Promise<PaymentDto> {
    if (!this.config.get<boolean>('ALLOW_MOCK_PAYMENT')) throw new ForbiddenException('Mock payment is disabled');
    this.assertIdempotencyKey(idempotencyKey);
    const existing = await this.prisma.payment.findUnique({ where: { idempotencyKey }, include: { gift: true } });
    if (existing) {
      if (existing.giftId !== giftId) throw new ConflictException('Idempotency key already belongs to another gift');
      this.gifts.assertToken(existing.gift.editTokenHash, token);
      return this.toPaymentDto(existing);
    }
    const payment = await this.createPayment(giftId, token, idempotencyKey, 'mock', 'PURCHASE');
    if (outcome === 'failure') {
      const failed = await this.prisma.$transaction(async (tx) => {
        const result = await tx.payment.update({ where: { id: payment.id }, data: { status: 'FAILED', failureReason: 'Simulated payment failure', completedAt: new Date() }, include: { gift: true } });
        await tx.gift.update({ where: { id: giftId }, data: { status: 'DRAFT' } });
        return result;
      });
      return this.toPaymentDto(failed);
    }
    return this.completePayment(payment.id);
  }

  async opnCheckout(giftId: string, token: string, idempotencyKey: string): Promise<PaymentDto> {
    this.assertIdempotencyKey(idempotencyKey);
    const existing = await this.prisma.payment.findUnique({ where: { idempotencyKey }, include: { gift: true } });
    if (existing) {
      if (existing.giftId !== giftId) throw new ConflictException('Idempotency key already belongs to another gift');
      this.gifts.assertToken(existing.gift.editTokenHash, token);
      return this.toPaymentDto(existing);
    }
    const payment = await this.createPayment(giftId, token, idempotencyKey, 'opn', 'PURCHASE');
    try {
      const provider = await this.opn.createPromptPay({ paymentId: payment.id, giftId, amountSatang: payment.amountSatang });
      const updated = await this.prisma.payment.update({
        where: { id: payment.id },
        data: { providerReference: provider.chargeId, qrCodeUrl: provider.qrCodeUrl },
        include: { gift: true },
      });
      return this.toPaymentDto(updated);
    } catch (error) {
      await this.prisma.$transaction([
        this.prisma.payment.update({ where: { id: payment.id }, data: { status: 'FAILED', failureReason: error instanceof Error ? error.message : 'Opn request failed', completedAt: new Date() } }),
        this.prisma.gift.update({ where: { id: giftId }, data: { status: 'DRAFT' } }),
      ]);
      throw error;
    }
  }

  async getPayment(paymentId: string, token: string): Promise<PaymentDto> {
    const payment = await this.prisma.payment.findUnique({ where: { id: paymentId }, include: { gift: true } });
    if (!payment) throw new NotFoundException('Payment not found');
    this.gifts.assertToken(payment.gift.editTokenHash, token);
    return this.toPaymentDto(payment);
  }

  async renew(giftSlug: string, token: string, idempotencyKey: string, provider: 'mock' | 'opn', outcome: 'success' | 'failure' = 'success'): Promise<PaymentDto> {
    this.assertIdempotencyKey(idempotencyKey);
    const gift = await this.prisma.gift.findUnique({ where: { publicSlug: giftSlug }, include: { media: true } });
    if (!gift) throw new NotFoundException('Gift not found');
    this.gifts.assertToken(gift.editTokenHash, token);
    if (gift.status !== 'PAID' || !gift.giftExpiresAt || gift.giftExpiresAt <= new Date()) throw new ConflictException('Only an active paid gift can be renewed');
    const existing = await this.prisma.payment.findUnique({ where: { idempotencyKey }, include: { gift: true } });
    if (existing) {
      if (existing.giftId !== gift.id) throw new ConflictException('Idempotency key already belongs to another gift');
      return this.toPaymentDto(existing);
    }
    if (provider === 'mock' && !this.config.get<boolean>('ALLOW_MOCK_PAYMENT')) throw new ForbiddenException('Mock payment is disabled');
    const giftPackage = await this.gifts.getActivePackage(gift.packageKey as PackageKey);
    const payment = await this.prisma.payment.create({
      data: {
        giftId: gift.id,
        provider,
        purpose: 'RENEWAL',
        status: 'PENDING',
        packageKey: giftPackage.key,
        amountSatang: giftPackage.renewalPriceSatang,
        idempotencyKey,
      },
      include: { gift: true },
    });
    if (provider === 'mock') {
      if (outcome === 'failure') {
        const failed = await this.prisma.payment.update({ where: { id: payment.id }, data: { status: 'FAILED', failureReason: 'Simulated renewal failure', completedAt: new Date() }, include: { gift: true } });
        return this.toPaymentDto(failed);
      }
      return this.completePayment(payment.id);
    }
    try {
      const providerResult = await this.opn.createPromptPay({ paymentId: payment.id, giftId: gift.id, amountSatang: payment.amountSatang });
      return this.toPaymentDto(await this.prisma.payment.update({ where: { id: payment.id }, data: { providerReference: providerResult.chargeId, qrCodeUrl: providerResult.qrCodeUrl }, include: { gift: true } }));
    } catch (error) {
      await this.prisma.payment.update({ where: { id: payment.id }, data: { status: 'FAILED', failureReason: error instanceof Error ? error.message : 'Opn request failed', completedAt: new Date() } });
      throw error;
    }
  }

  async handleOpnWebhook(rawBody: Buffer, signatureHeader?: string, timestampHeader?: string): Promise<{ accepted: true; duplicate?: true }> {
    this.verifyWebhook(rawBody, signatureHeader, timestampHeader);
    const event = JSON.parse(rawBody.toString('utf8')) as { id?: string; key?: string; data?: { id?: string } };
    if (!event.id || !event.key) throw new BadRequestException('Invalid Opn event');
    const duplicate = await this.prisma.paymentEvent.findUnique({ where: { providerEventId: event.id } });
    if (duplicate) return { accepted: true, duplicate: true };
    if (event.key === 'charge.complete' && event.data?.id) {
      const charge = await this.opn.getCharge(event.data.id);
      await this.completeVerifiedCharge(charge);
    }
    try {
      await this.prisma.paymentEvent.create({ data: { provider: 'opn', providerEventId: event.id, eventKey: event.key, payload: event as Prisma.InputJsonValue } });
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') return { accepted: true, duplicate: true };
      throw error;
    }
    return { accepted: true };
  }

  async reconcilePending(): Promise<number> {
    const pending = await this.prisma.payment.findMany({ where: { provider: 'opn', status: 'PENDING', providerReference: { not: null } }, take: 50 });
    let completed = 0;
    for (const payment of pending) {
      const charge = await this.opn.getCharge(payment.providerReference!);
      if (charge.paid && charge.status === 'successful') {
        await this.completeVerifiedCharge(charge);
        completed += 1;
      }
    }
    return completed;
  }

  private async createPayment(giftId: string, token: string, idempotencyKey: string, provider: 'mock' | 'opn', purpose: PaymentPurpose) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${giftId}))`;
      const gift = await tx.gift.findUnique({ where: { id: giftId }, include: { media: { where: { status: 'READY' } } } });
      if (!gift) throw new NotFoundException('Gift not found');
      this.gifts.assertToken(gift.editTokenHash, token);
      if (gift.status !== 'DRAFT' || gift.draftExpiresAt <= new Date()) throw new ConflictException('Draft is not payable');
      if (!gift.packageKey || !gift.templateKey) throw new BadRequestException('Select a template and package before checkout');
      if (gift.media.length < 1) throw new BadRequestException('Upload at least one image before checkout');
      const giftPackage = await tx.giftPackage.findUnique({ where: { key: gift.packageKey } });
      if (!giftPackage?.active || gift.media.length > giftPackage.maxImages) throw new BadRequestException('Package or image count is invalid');
      const payment = await tx.payment.create({
        data: { giftId, provider, purpose, packageKey: gift.packageKey, amountSatang: giftPackage.priceSatang, idempotencyKey },
      });
      await tx.gift.update({ where: { id: giftId }, data: { status: 'PAYMENT_PENDING' } });
      return payment;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  private async completeVerifiedCharge(charge: OpnCharge): Promise<void> {
    const payment = await this.prisma.payment.findUnique({ where: { providerReference: charge.id } });
    if (!payment) throw new NotFoundException('Payment for Opn charge not found');
    if (!charge.paid || charge.status !== 'successful' || charge.currency !== payment.currency || charge.amount !== payment.amountSatang) {
      throw new ConflictException('Opn charge does not match the pending payment');
    }
    if (charge.metadata?.payment_id && charge.metadata.payment_id !== payment.id) throw new ConflictException('Opn payment metadata mismatch');
    await this.completePayment(payment.id);
  }

  private async completePayment(paymentId: string): Promise<PaymentDto> {
    const result = await this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findUnique({ where: { id: paymentId }, include: { gift: { include: { media: { where: { status: 'READY' } } } } } });
      if (!payment) throw new NotFoundException('Payment not found');
      if (payment.status === 'SUCCEEDED') return payment;
      if (payment.status !== 'PENDING') throw new ConflictException('Payment cannot be completed');
      const giftPackage = await tx.giftPackage.findUnique({ where: { key: payment.packageKey } });
      if (!giftPackage) throw new NotFoundException('Package not found');
      let giftData: Prisma.GiftUpdateInput;
      if (payment.purpose === 'RENEWAL') {
        if (!payment.gift.giftExpiresAt || payment.gift.giftExpiresAt <= new Date()) throw new ConflictException('Gift expired before renewal completed');
        giftData = { giftExpiresAt: new Date(payment.gift.giftExpiresAt.getTime() + giftPackage.validityDays * DAY_MS) };
      } else {
        const selectedTemplate = this.gifts.findTemplate(payment.gift.templateKey ?? '');
        const now = new Date();
        giftData = {
          status: 'PAID',
          publishedAt: now,
          giftExpiresAt: new Date(now.getTime() + giftPackage.validityDays * DAY_MS),
          publicSlug: payment.gift.publicSlug ?? randomBytes(18).toString('base64url'),
          templateSnapshot: selectedTemplate as Prisma.InputJsonValue,
          packageSnapshot: packageCatalog[payment.packageKey as PackageKey] as unknown as Prisma.InputJsonValue,
        };
      }
      await tx.gift.update({ where: { id: payment.giftId }, data: giftData });
      return tx.payment.update({ where: { id: payment.id }, data: { status: 'SUCCEEDED', completedAt: new Date(), failureReason: null }, include: { gift: true } });
    });
    return this.toPaymentDto(result);
  }

  private verifyWebhook(rawBody: Buffer, signatureHeader?: string, timestampHeader?: string): void {
    const secrets = this.config.get<string>('OPN_WEBHOOK_SECRET', '').split(',').map((value) => value.trim()).filter(Boolean);
    if (!secrets.length) throw new ServiceUnavailableException('Opn webhook secret is not configured');
    if (!signatureHeader || !timestampHeader) throw new ForbiddenException('Missing Opn signature headers');
    const timestamp = Number(timestampHeader);
    if (!Number.isFinite(timestamp) || Math.abs(Date.now() / 1000 - timestamp) > 300) throw new ForbiddenException('Opn webhook timestamp is outside the replay window');
    const signatures = signatureHeader.split(',').map((value) => Buffer.from(value.trim(), 'hex'));
    const valid = secrets.some((secret) => {
      const expected = createHmac('sha256', Buffer.from(secret, 'base64')).update(`${timestampHeader}.${rawBody.toString('utf8')}`).digest();
      return signatures.some((actual) => actual.length === expected.length && timingSafeEqual(actual, expected));
    });
    if (!valid) throw new ForbiddenException('Invalid Opn webhook signature');
  }

  private assertIdempotencyKey(key: string): void {
    if (!key || key.length < 8 || key.length > 128) throw new BadRequestException('Idempotency-Key must be 8-128 characters');
  }

  private toPaymentDto(payment: { id: string; giftId: string; provider: string; purpose: PaymentPurpose; status: 'PENDING' | 'SUCCEEDED' | 'FAILED'; amountSatang: number; currency: string; qrCodeUrl: string | null; failureReason: string | null; gift: { publicSlug: string | null; giftExpiresAt: Date | null } }): PaymentDto {
    return {
      id: payment.id,
      giftId: payment.giftId,
      provider: payment.provider as 'mock' | 'opn',
      purpose: payment.purpose,
      status: payment.status,
      amountSatang: payment.amountSatang,
      currency: 'THB',
      qrCodeUrl: payment.qrCodeUrl,
      failureReason: payment.failureReason,
      publicSlug: payment.gift.publicSlug,
      giftExpiresAt: payment.gift.giftExpiresAt?.toISOString() ?? null,
    };
  }
}
