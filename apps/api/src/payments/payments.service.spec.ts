import { ConfigService } from '@nestjs/config';
import { ForbiddenException } from '@nestjs/common';
import { createHmac } from 'node:crypto';
import { PaymentsService } from './payments.service';
import type { PrismaService } from '../database/prisma.service';
import type { GiftsService } from '../gifts/gifts.service';
import type { OpnService } from './opn.service';
import type { PaymentDto, TemplateConfig } from '@aporaviz-gift/contracts';

describe('PaymentsService webhook', () => {
  const secret = Buffer.from('webhook-test-secret').toString('base64');
  const config = new ConfigService({ OPN_WEBHOOK_SECRET: secret });

  function serviceWith(prisma: object) {
    return new PaymentsService(
      prisma as PrismaService,
      {} as GiftsService,
      config,
      {} as OpnService,
    );
  }

  it('verifies and stores an event idempotently', async () => {
    const prisma = {
      paymentEvent: { findUnique: jest.fn().mockResolvedValue(null), create: jest.fn().mockResolvedValue({}) },
    };
    const service = serviceWith(prisma);
    const raw = Buffer.from(JSON.stringify({ id: 'evt_1', key: 'charge.create' }));
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = createHmac('sha256', Buffer.from(secret, 'base64')).update(`${timestamp}.${raw.toString('utf8')}`).digest('hex');

    await expect(service.handleOpnWebhook(raw, signature, timestamp)).resolves.toEqual({ accepted: true });
    expect(prisma.paymentEvent.create).toHaveBeenCalledTimes(1);
  });

  it('rejects an invalid signature before reading event state', async () => {
    const prisma = { paymentEvent: { findUnique: jest.fn(), create: jest.fn() } };
    const service = serviceWith(prisma);
    const raw = Buffer.from('{}');

    await expect(service.handleOpnWebhook(raw, 'bad', String(Math.floor(Date.now() / 1000)))).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.paymentEvent.findUnique).not.toHaveBeenCalled();
  });

  it('accepts the previous secret during rotation', async () => {
    const previous = Buffer.from('previous-secret').toString('base64');
    const rotatingConfig = new ConfigService({ OPN_WEBHOOK_SECRET: `${secret},${previous}` });
    const prisma = { paymentEvent: { findUnique: jest.fn().mockResolvedValue(null), create: jest.fn().mockResolvedValue({}) } };
    const service = new PaymentsService(prisma as PrismaService, {} as GiftsService, rotatingConfig, {} as OpnService);
    const raw = Buffer.from(JSON.stringify({ id: 'evt_rotated', key: 'charge.create' }));
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = createHmac('sha256', Buffer.from(previous, 'base64')).update(`${timestamp}.${raw.toString('utf8')}`).digest('hex');

    await expect(service.handleOpnWebhook(raw, signature, timestamp)).resolves.toEqual({ accepted: true });
  });

  it('stores a verified event before ignoring an unmatched charge', async () => {
    const paymentEventCreate = jest.fn().mockResolvedValue({});
    const paymentFind = jest.fn().mockResolvedValue(null);
    const getCharge = jest.fn().mockResolvedValue({
      id: 'chrg_unmatched',
      amount: 12_900,
      currency: 'THB',
      status: 'successful',
      paid: true,
      metadata: { payment_id: 'missing', gift_id: 'missing' },
    });
    const prisma = { paymentEvent: { create: paymentEventCreate }, payment: { findUnique: paymentFind } };
    const service = new PaymentsService(prisma as PrismaService, {} as GiftsService, config, { getCharge } as unknown as OpnService);
    const raw = Buffer.from(JSON.stringify({ id: 'evt_unmatched', key: 'charge.complete', data: { id: 'chrg_unmatched' } }));
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = createHmac('sha256', Buffer.from(secret, 'base64')).update(`${timestamp}.${raw.toString('utf8')}`).digest('hex');

    await expect(service.handleOpnWebhook(raw, signature, timestamp)).resolves.toEqual({ accepted: true });
    expect(paymentEventCreate).toHaveBeenCalledTimes(1);
    expect(getCharge).toHaveBeenCalledWith('chrg_unmatched');
    expect(paymentEventCreate.mock.invocationCallOrder[0]).toBeLessThan(getCharge.mock.invocationCallOrder[0]);
  });

  it('reprocesses a duplicate charge event so provider retries can recover', async () => {
    const duplicateError = Object.assign(new Error('duplicate'), { code: 'P2002' });
    const getCharge = jest.fn().mockResolvedValue({ id: 'chrg_done', amount: 12_900, currency: 'THB', status: 'successful', paid: true });
    const prisma = {
      paymentEvent: { create: jest.fn().mockRejectedValue(duplicateError) },
      payment: { findUnique: jest.fn().mockResolvedValue({ status: 'SUCCEEDED' }) },
    };
    const service = new PaymentsService(prisma as unknown as PrismaService, {} as GiftsService, config, { getCharge } as unknown as OpnService);
    const raw = Buffer.from(JSON.stringify({ id: 'evt_duplicate', key: 'charge.complete', data: { id: 'chrg_done' } }));
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = createHmac('sha256', Buffer.from(secret, 'base64')).update(`${timestamp}.${raw.toString('utf8')}`).digest('hex');

    await expect(service.handleOpnWebhook(raw, signature, timestamp)).resolves.toEqual({ accepted: true, duplicate: true });
    expect(getCharge).toHaveBeenCalledTimes(1);
  });

  it('completes a purchase only from PAYMENT_PENDING and snapshots the database package row', async () => {
    const now = new Date('2026-08-20T00:00:00.000Z');
    jest.useFakeTimers().setSystemTime(now);
    const packageRow = {
      key: 'starter-90',
      name: 'Starter from DB',
      priceSatang: 13_500,
      renewalPriceSatang: 5_500,
      maxImages: 5,
      validityDays: 91,
      version: 3,
    };
    const payment = purchasePayment('PAYMENT_PENDING');
    const giftUpdate = jest.fn().mockResolvedValue({});
    const tx = {
      $executeRaw: jest.fn(),
      payment: {
        findUnique: jest.fn().mockResolvedValueOnce({ giftId: payment.giftId }).mockResolvedValueOnce(payment),
        update: jest.fn().mockImplementation(({ data }) => ({ ...payment, ...data, status: 'SUCCEEDED', gift: payment.gift })),
      },
      giftPackage: { findUnique: jest.fn().mockResolvedValue(packageRow) },
      gift: { update: giftUpdate },
    };
    const prisma = { $transaction: jest.fn((work) => work(tx)) };
    const template = templateSnapshot();
    const gifts = { findTemplate: jest.fn().mockReturnValue(template) };
    const service = new PaymentsService(prisma as unknown as PrismaService, gifts as unknown as GiftsService, new ConfigService({}), {} as OpnService);

    const result = await completePayment(service, payment.id);

    expect(result.status).toBe('SUCCEEDED');
    expect(giftUpdate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        status: 'PAID',
        giftExpiresAt: new Date(now.getTime() + packageRow.validityDays * 86_400_000),
        templateSnapshot: template,
        packageSnapshot: packageRow,
      }),
    }));
    jest.useRealTimers();
  });

  it('rejects purchase completion when the gift is not PAYMENT_PENDING', async () => {
    const payment = purchasePayment('DRAFT');
    const tx = {
      $executeRaw: jest.fn(),
      payment: { findUnique: jest.fn().mockResolvedValueOnce({ giftId: payment.giftId }).mockResolvedValueOnce(payment) },
      giftPackage: { findUnique: jest.fn().mockResolvedValue({ key: 'starter-90' }) },
    };
    const service = new PaymentsService(
      { $transaction: jest.fn((work) => work(tx)) } as unknown as PrismaService,
      { findTemplate: jest.fn() } as unknown as GiftsService,
      new ConfigService({}),
      {} as OpnService,
    );

    await expect(completePayment(service, payment.id)).rejects.toThrow('Gift is not awaiting purchase payment');
  });

  it('extends a renewal from the existing expiry instead of the payment time', async () => {
    const existingExpiry = new Date('2026-12-01T00:00:00.000Z');
    const payment = {
      ...purchasePayment('PAYMENT_PENDING'),
      purpose: 'RENEWAL' as const,
      gift: { ...purchasePayment('PAYMENT_PENDING').gift, status: 'PAID', giftExpiresAt: existingExpiry },
    };
    const giftUpdate = jest.fn().mockResolvedValue({});
    const tx = {
      $executeRaw: jest.fn(),
      payment: {
        findUnique: jest.fn().mockResolvedValueOnce({ giftId: payment.giftId }).mockResolvedValueOnce(payment),
        update: jest.fn().mockImplementation(({ data }) => ({ ...payment, ...data, status: 'SUCCEEDED', gift: payment.gift })),
      },
      giftPackage: { findUnique: jest.fn().mockResolvedValue({ key: 'starter-90', validityDays: 90 }) },
      gift: { update: giftUpdate },
    };
    const service = new PaymentsService(
      { $transaction: jest.fn((work) => work(tx)) } as unknown as PrismaService,
      {} as GiftsService,
      new ConfigService({}),
      {} as OpnService,
    );

    await completePayment(service, payment.id);

    expect(giftUpdate).toHaveBeenCalledWith(expect.objectContaining({
      data: { giftExpiresAt: new Date(existingExpiry.getTime() + 90 * 86_400_000) },
    }));
  });

  it('cancels a pending purchase idempotently and returns the gift to DRAFT', async () => {
    const payment = purchasePayment('PAYMENT_PENDING');
    const failed = { ...payment, status: 'FAILED' as const, failureReason: 'Payment cancelled by user' };
    const tx = {
      $executeRaw: jest.fn(),
      payment: {
        findUnique: jest.fn().mockResolvedValueOnce({ giftId: payment.giftId }).mockResolvedValueOnce(payment),
        update: jest.fn().mockResolvedValue(failed),
      },
      gift: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    };
    const gifts = { assertToken: jest.fn() };
    const service = new PaymentsService(
      { $transaction: jest.fn((work) => work(tx)) } as unknown as PrismaService,
      gifts as unknown as GiftsService,
      new ConfigService({}),
      {} as OpnService,
    );

    const result = await service.cancelPayment(payment.id, 'token');

    expect(result.status).toBe('FAILED');
    expect(tx.gift.updateMany).toHaveBeenCalledWith({
      where: { id: payment.giftId, status: 'PAYMENT_PENDING' },
      data: { status: 'DRAFT' },
    });
  });

  it('expires stale pending purchases after 30 minutes', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-08-20T12:00:00.000Z'));
    const stale = { id: 'payment', giftId: 'gift', purpose: 'PURCHASE' as const };
    const tx = {
      $executeRaw: jest.fn(),
      payment: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      gift: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    };
    const prisma = {
      payment: { findMany: jest.fn().mockResolvedValue([stale]) },
      $transaction: jest.fn((work) => work(tx)),
    };
    const service = new PaymentsService(prisma as unknown as PrismaService, {} as GiftsService, new ConfigService({}), {} as OpnService);

    await expect(service.expireStalePending()).resolves.toBe(1);
    expect(tx.payment.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'FAILED', failureReason: 'Payment expired after 30 minutes' }),
    }));
    expect(tx.gift.updateMany).toHaveBeenCalledWith({ where: { id: 'gift', status: 'PAYMENT_PENDING' }, data: { status: 'DRAFT' } });
    jest.useRealTimers();
  });
});

function completePayment(service: PaymentsService, paymentId: string): Promise<PaymentDto> {
  return (service as unknown as { completePayment(id: string): Promise<PaymentDto> }).completePayment(paymentId);
}

function purchasePayment(giftStatus: 'DRAFT' | 'PAYMENT_PENDING') {
  return {
    id: '00000000-0000-4000-8000-000000000010',
    giftId: '00000000-0000-4000-8000-000000000020',
    provider: 'mock',
    purpose: 'PURCHASE' as const,
    status: 'PENDING' as const,
    packageKey: 'starter-90',
    amountSatang: 12_900,
    currency: 'THB',
    qrCodeUrl: null,
    failureReason: null,
    gift: {
      status: giftStatus,
      templateKey: 'birthday-pastel',
      publicSlug: null,
      giftExpiresAt: null,
      media: [{ id: 'media' }],
    },
  };
}

function templateSnapshot(): TemplateConfig {
  return {
    key: 'birthday-pastel',
    name: 'Pastel Confetti',
    occasionKey: 'birthday',
    layoutKey: 'story-reveal',
    stylePackKey: 'birthday-pastel',
    decorationPackKey: 'confetti',
    configVersion: 1,
    tokens: { background: '#fff', surface: '#fff', primary: '#000', accent: '#000', text: '#000' },
  };
}
