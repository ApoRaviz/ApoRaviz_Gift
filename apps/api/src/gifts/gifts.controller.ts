import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  createDraftRequestSchema,
  mediaOrderRequestSchema,
  mediaReservationRequestSchema,
  updateDraftRequestSchema,
} from '@aporaviz-gift/contracts';
import type { z } from 'zod';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { GiftsService } from './gifts.service';

@Controller()
export class GiftsController {
  constructor(private readonly gifts: GiftsService) {}

  @Post('drafts')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  createDraft(
    @Body(new ZodValidationPipe(createDraftRequestSchema)) body: z.infer<typeof createDraftRequestSchema>,
  ) {
    return this.gifts.createDraft(body);
  }

  @Get('drafts/:giftId')
  getDraft(
    @Param('giftId', ParseUUIDPipe) giftId: string,
    @Headers('authorization') authorization?: string,
  ) {
    return this.gifts.getDraft(giftId, bearerToken(authorization));
  }

  @Patch('drafts/:giftId')
  updateDraft(
    @Param('giftId', ParseUUIDPipe) giftId: string,
    @Headers('authorization') authorization: string | undefined,
    @Body(new ZodValidationPipe(updateDraftRequestSchema)) body: z.infer<typeof updateDraftRequestSchema>,
  ) {
    return this.gifts.updateDraft(giftId, bearerToken(authorization), body);
  }

  @Post('drafts/:giftId/media-reservations')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  reserveMedia(
    @Param('giftId', ParseUUIDPipe) giftId: string,
    @Headers('authorization') authorization: string | undefined,
    @Body(new ZodValidationPipe(mediaReservationRequestSchema)) body: z.infer<typeof mediaReservationRequestSchema>,
  ) {
    return this.gifts.reserveMedia(giftId, bearerToken(authorization), body);
  }

  @Post('drafts/:giftId/media/:mediaId/confirm')
  confirmMedia(
    @Param('giftId', ParseUUIDPipe) giftId: string,
    @Param('mediaId', ParseUUIDPipe) mediaId: string,
    @Headers('authorization') authorization?: string,
  ) {
    return this.gifts.confirmMedia(giftId, mediaId, bearerToken(authorization));
  }

  @Delete('drafts/:giftId/media/:mediaId')
  @HttpCode(204)
  async deleteMedia(
    @Param('giftId', ParseUUIDPipe) giftId: string,
    @Param('mediaId', ParseUUIDPipe) mediaId: string,
    @Headers('authorization') authorization?: string,
  ): Promise<void> {
    await this.gifts.deleteMedia(giftId, mediaId, bearerToken(authorization));
  }

  @Put('drafts/:giftId/media-order')
  reorderMedia(
    @Param('giftId', ParseUUIDPipe) giftId: string,
    @Headers('authorization') authorization: string | undefined,
    @Body(new ZodValidationPipe(mediaOrderRequestSchema)) body: z.infer<typeof mediaOrderRequestSchema>,
  ) {
    return this.gifts.reorderMedia(giftId, bearerToken(authorization), body);
  }

  @Get('gifts/:slug')
  getPublicGift(@Param('slug') slug: string) {
    return this.gifts.getPublicGift(slug);
  }
}

export function bearerToken(authorization?: string): string {
  if (!authorization?.startsWith('Bearer ')) return '';
  return authorization.slice('Bearer '.length).trim();
}
