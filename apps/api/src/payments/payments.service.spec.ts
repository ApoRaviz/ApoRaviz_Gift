import { ConfigService } from '@nestjs/config';
import { ForbiddenException } from '@nestjs/common';
import { createHmac } from 'node:crypto';
import { PaymentsService } from './payments.service';
import type { PrismaService } from '../database/prisma.service';
import type { GiftsService } from '../gifts/gifts.service';
import type { OpnService } from './opn.service';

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
});
