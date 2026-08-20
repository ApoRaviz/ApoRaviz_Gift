import { Body, Controller, Get, Headers, Param, ParseUUIDPipe, Post, Req } from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { mockCheckoutRequestSchema, renewalRequestSchema } from '@aporaviz-gift/contracts';
import type { z } from 'zod';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { bearerToken } from '../gifts/gifts.controller';
import { PaymentsService } from './payments.service';

@Controller()
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Post('drafts/:giftId/checkouts/mock')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  mockCheckout(
    @Param('giftId', ParseUUIDPipe) giftId: string,
    @Headers('authorization') authorization: string | undefined,
    @Headers('idempotency-key') idempotencyKey: string,
    @Body(new ZodValidationPipe(mockCheckoutRequestSchema)) body: z.infer<typeof mockCheckoutRequestSchema>,
  ) {
    return this.payments.mockCheckout(giftId, bearerToken(authorization), idempotencyKey, body.outcome);
  }

  @Post('drafts/:giftId/checkouts/opn')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  opnCheckout(
    @Param('giftId', ParseUUIDPipe) giftId: string,
    @Headers('authorization') authorization: string | undefined,
    @Headers('idempotency-key') idempotencyKey: string,
  ) {
    return this.payments.opnCheckout(giftId, bearerToken(authorization), idempotencyKey);
  }

  @Get('payments/:paymentId')
  getPayment(
    @Param('paymentId', ParseUUIDPipe) paymentId: string,
    @Headers('authorization') authorization?: string,
  ) {
    return this.payments.getPayment(paymentId, bearerToken(authorization));
  }

  @Post('payments/:paymentId/cancel')
  cancelPayment(
    @Param('paymentId', ParseUUIDPipe) paymentId: string,
    @Headers('authorization') authorization?: string,
  ) {
    return this.payments.cancelPayment(paymentId, bearerToken(authorization));
  }

  @Post('gifts/:slug/renewals')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  renew(
    @Param('slug') slug: string,
    @Headers('authorization') authorization: string | undefined,
    @Headers('idempotency-key') idempotencyKey: string,
    @Body(new ZodValidationPipe(renewalRequestSchema)) body: z.infer<typeof renewalRequestSchema>,
  ) {
    return this.payments.renew(slug, bearerToken(authorization), idempotencyKey, body.provider, body.provider === 'mock' ? body.outcome : 'success');
  }

  @Post('webhooks/opn')
  opnWebhook(
    @Req() request: RawBodyRequest<Request>,
    @Headers('omise-signature') signature?: string,
    @Headers('omise-signature-timestamp') timestamp?: string,
  ) {
    if (!request.rawBody) throw new Error('Raw webhook body is unavailable');
    return this.payments.handleOpnWebhook(request.rawBody, signature, timestamp);
  }
}
