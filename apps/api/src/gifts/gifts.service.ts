import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  createDraftRequestSchema,
  mediaOrderRequestSchema,
  mediaReservationRequestSchema,
  packageCatalog,
  templateCatalog,
  templateConfigSchema,
  updateDraftRequestSchema,
  type CreateDraftResponse,
  type DraftDto,
  type GiftMediaDto,
  type OccasionKey,
  type PackageKey,
  type PublicGiftDto,
  type TemplateConfig,
} from '@aporaviz-gift/contracts';
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import type { z } from 'zod';
import { PrismaService } from '../database/prisma.service';
import { CloudinaryService, type UploadSignature } from '../media/cloudinary.service';
import { Prisma } from '../generated/prisma/client';

type CreateDraftRequest = z.infer<typeof createDraftRequestSchema>;
type UpdateDraftRequest = z.infer<typeof updateDraftRequestSchema>;
type MediaReservationRequest = z.infer<typeof mediaReservationRequestSchema>;
type MediaOrderRequest = z.infer<typeof mediaOrderRequestSchema>;
type GiftWithMedia = Prisma.GiftGetPayload<{ include: { media: true } }>;

const DAY_MS = 86_400_000;
const RESERVATION_MS = 10 * 60_000;
const ALLOWED_FORMATS = new Set(['jpg', 'jpeg', 'png', 'webp']);

@Injectable()
export class GiftsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cloudinary: CloudinaryService,
  ) {}

  async createDraft(input: CreateDraftRequest): Promise<CreateDraftResponse> {
    const editToken = randomBytes(32).toString('base64url');
    const now = new Date();
    const gift = await this.prisma.gift.create({
      data: {
        editTokenHash: this.hashToken(editToken),
        occasionKey: input.occasionKey,
        draftExpiresAt: new Date(now.getTime() + DAY_MS),
      },
      include: { media: true },
    });
    return { ...(await this.toDraftDto(gift, now)), editToken };
  }

  async getDraft(giftId: string, token: string): Promise<DraftDto> {
    const gift = await this.findGiftWithMedia(giftId);
    this.assertToken(gift.editTokenHash, token);
    return this.toDraftDto(gift, new Date());
  }

  async updateDraft(giftId: string, token: string, input: UpdateDraftRequest): Promise<DraftDto> {
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${giftId}))`;
      const current = await tx.gift.findUnique({
        where: { id: giftId },
        include: { media: { orderBy: { displayOrder: 'asc' } } },
      });
      if (!current) throw new NotFoundException('Draft not found');
      this.assertToken(current.editTokenHash, token);
      this.assertEditable(current.status, current.draftExpiresAt);

      const data: Prisma.GiftUpdateInput = {};
      if (input.occasionKey) {
        data.occasionKey = input.occasionKey;
        if (current.templateKey && this.findTemplate(current.templateKey).occasionKey !== input.occasionKey) {
          data.templateKey = null;
        }
      }
      if (input.templateKey !== undefined) {
        const selected = this.findTemplate(input.templateKey);
        const occasion = input.occasionKey ?? (current.occasionKey as OccasionKey);
        if (selected.occasionKey !== occasion) throw new BadRequestException('Template does not belong to the selected occasion');
        data.templateKey = selected.key;
      }
      if (input.packageKey !== undefined) {
        const nextPackage = await tx.giftPackage.findUnique({ where: { key: input.packageKey } });
        if (!nextPackage?.active) throw new BadRequestException('Package is unavailable');
        const now = new Date();
        const occupied = current.media.filter((item) => item.status === 'READY' || item.reservationExpiresAt > now).length;
        if (occupied > nextPackage.maxImages) throw new ConflictException(`Remove images before changing to ${nextPackage.key}`);
        data.packageKey = nextPackage.key;
      }
      if (input.title !== undefined) data.title = input.title;
      if (input.message !== undefined) data.message = input.message;
      if (input.finaleMessage !== undefined) data.finaleMessage = input.finaleMessage;
      if (input.eventDate !== undefined) data.eventDate = input.eventDate ? new Date(`${input.eventDate}T00:00:00.000Z`) : null;

      return tx.gift.update({
        where: { id: giftId },
        data,
        include: { media: { orderBy: { displayOrder: 'asc' } } },
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return this.toDraftDto(updated, new Date());
  }

  async reserveMedia(giftId: string, token: string, input: MediaReservationRequest): Promise<{ mediaId: string; reservationExpiresAt: string; upload: UploadSignature }> {
    const mediaId = randomUUID();
    const now = new Date();
    const reservationExpiresAt = new Date(now.getTime() + RESERVATION_MS);
    const publicId = `aporaviz-gift/drafts/${giftId}/${mediaId}`;

    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${giftId}))`;
      const gift = await tx.gift.findUnique({ where: { id: giftId } });
      if (!gift) throw new NotFoundException('Draft not found');
      this.assertToken(gift.editTokenHash, token);
      this.assertEditable(gift.status, gift.draftExpiresAt);
      if (!gift.packageKey) throw new BadRequestException('Select a package before uploading');
      const giftPackage = await tx.giftPackage.findUnique({ where: { key: gift.packageKey } });
      if (!giftPackage?.active) throw new BadRequestException('Selected package is unavailable');
      const occupied = await tx.giftMedia.count({
        where: { giftId, OR: [{ status: 'READY' }, { status: 'RESERVED', reservationExpiresAt: { gt: now } }] },
      });
      if (occupied >= giftPackage.maxImages) throw new ConflictException(`This package allows ${giftPackage.maxImages} images`);
      const maxOrder = await tx.giftMedia.aggregate({ where: { giftId }, _max: { displayOrder: true } });
      await tx.giftMedia.create({
        data: {
          id: mediaId,
          giftId,
          fileName: input.fileName,
          mimeType: input.mimeType,
          bytes: input.bytes,
          cloudinaryPublicId: publicId,
          displayOrder: (maxOrder._max.displayOrder ?? -1) + 1,
          reservationExpiresAt,
        },
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    try {
      return { mediaId, reservationExpiresAt: reservationExpiresAt.toISOString(), upload: this.cloudinary.createUploadSignature(publicId) };
    } catch (error) {
      await this.prisma.giftMedia.delete({ where: { id: mediaId } }).catch(() => undefined);
      throw error;
    }
  }

  async confirmMedia(giftId: string, mediaId: string, token: string): Promise<GiftMediaDto> {
    const gift = await this.findEditableDraft(giftId, token);
    const media = gift.media.find((item) => item.id === mediaId);
    if (!media) throw new NotFoundException('Media reservation not found');
    if (media.status === 'READY') return this.toMediaDto(media);
    if (media.reservationExpiresAt <= new Date()) throw new ConflictException('Upload reservation expired');
    const asset = await this.cloudinary.verifyAsset(media.cloudinaryPublicId);
    if (asset.publicId !== media.cloudinaryPublicId) throw new BadRequestException('Cloudinary public ID mismatch');
    if (asset.bytes > 10 * 1024 * 1024 || !ALLOWED_FORMATS.has(asset.format.toLowerCase())) {
      await this.cloudinary.deleteAsset(media.cloudinaryPublicId);
      throw new BadRequestException('Uploaded image format or size is not allowed');
    }
    const updated = await this.prisma.giftMedia.update({
      where: { id: mediaId },
      data: { status: 'READY', cloudinaryAssetId: asset.assetId, bytes: asset.bytes, format: asset.format, width: asset.width, height: asset.height },
    });
    return this.toMediaDto(updated);
  }

  async deleteMedia(giftId: string, mediaId: string, token: string): Promise<void> {
    const gift = await this.findEditableDraft(giftId, token);
    const media = gift.media.find((item) => item.id === mediaId);
    if (!media) return;
    await this.cloudinary.deleteAsset(media.cloudinaryPublicId);
    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${giftId}))`;
      await tx.giftMedia.deleteMany({ where: { id: mediaId, giftId } });
      const remaining = await tx.giftMedia.findMany({ where: { giftId }, orderBy: { displayOrder: 'asc' }, select: { id: true } });
      await Promise.all(remaining.map((item, displayOrder) => tx.giftMedia.update({ where: { id: item.id }, data: { displayOrder } })));
    });
  }

  async reorderMedia(giftId: string, token: string, input: MediaOrderRequest): Promise<DraftDto> {
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${giftId}))`;
      const gift = await tx.gift.findUnique({ where: { id: giftId }, include: { media: { orderBy: { displayOrder: 'asc' } } } });
      if (!gift) throw new NotFoundException('Draft not found');
      this.assertToken(gift.editTokenHash, token);
      this.assertEditable(gift.status, gift.draftExpiresAt);
      const readyIds = gift.media.filter((item) => item.status === 'READY').map((item) => item.id).sort();
      const requestedIds = [...input.mediaIds].sort();
      if (readyIds.length !== requestedIds.length || readyIds.some((id, index) => id !== requestedIds[index])) {
        throw new BadRequestException('mediaIds must contain every ready image exactly once');
      }
      await Promise.all(input.mediaIds.map((id, displayOrder) => tx.giftMedia.update({ where: { id }, data: { displayOrder } })));
      return tx.gift.findUniqueOrThrow({ where: { id: giftId }, include: { media: { orderBy: { displayOrder: 'asc' } } } });
    });
    return this.toDraftDto(updated, new Date());
  }

  async getPublicGift(slug: string): Promise<PublicGiftDto> {
    const gift = await this.prisma.gift.findFirst({
      where: { publicSlug: slug, status: 'PAID', giftExpiresAt: { gt: new Date() } },
      include: { media: { where: { status: 'READY' }, orderBy: { displayOrder: 'asc' } } },
    });
    if (!gift?.giftExpiresAt || !gift.templateSnapshot) throw new NotFoundException('Gift not found or expired');
    return {
      title: gift.title,
      message: gift.message,
      eventDate: gift.eventDate?.toISOString().slice(0, 10) ?? null,
      finaleMessage: gift.finaleMessage,
      template: templateConfigSchema.parse(gift.templateSnapshot),
      giftExpiresAt: gift.giftExpiresAt.toISOString(),
      media: gift.media.map((item) => {
        const url = this.cloudinary.signedDisplayUrl(item.cloudinaryPublicId);
        if (!url) throw new ServiceUnavailableException('Gift media is temporarily unavailable');
        return {
          id: item.id,
          width: item.width,
          height: item.height,
          displayOrder: item.displayOrder,
          url,
        };
      }),
    };
  }

  findTemplate(key: string): TemplateConfig {
    const selected = templateCatalog.find((item) => item.key === key);
    if (!selected) throw new BadRequestException('Unknown template');
    return selected;
  }

  async getActivePackage(key: PackageKey) {
    const item = await this.prisma.giftPackage.findUnique({ where: { key } });
    if (!item?.active) throw new BadRequestException('Package is unavailable');
    return item;
  }

  async findAuthorizedGift(giftId: string, token: string) {
    const gift = await this.prisma.gift.findUnique({ where: { id: giftId }, include: { media: true } });
    if (!gift) throw new NotFoundException('Gift not found');
    this.assertToken(gift.editTokenHash, token);
    return gift;
  }

  assertToken(expectedHash: string, token: string): void {
    if (!token) throw new UnauthorizedException('Missing edit token');
    const expected = Buffer.from(expectedHash, 'hex');
    const actual = Buffer.from(this.hashToken(token), 'hex');
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) throw new ForbiddenException('Invalid edit token');
  }

  private async findGiftWithMedia(giftId: string): Promise<GiftWithMedia> {
    const gift = await this.prisma.gift.findUnique({ where: { id: giftId }, include: { media: { orderBy: { displayOrder: 'asc' } } } });
    if (!gift) throw new NotFoundException('Draft not found');
    return gift;
  }

  private async findEditableDraft(giftId: string, token: string): Promise<GiftWithMedia> {
    const gift = await this.findGiftWithMedia(giftId);
    this.assertToken(gift.editTokenHash, token);
    this.assertEditable(gift.status, gift.draftExpiresAt);
    return gift;
  }

  private assertEditable(status: string, draftExpiresAt: Date): void {
    if (status !== 'DRAFT') throw new ConflictException('Gift is not editable');
    if (draftExpiresAt <= new Date()) throw new ConflictException('Draft expired');
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private async toDraftDto(gift: GiftWithMedia, now: Date): Promise<DraftDto> {
    return {
      id: gift.id,
      status: gift.status,
      occasionKey: gift.occasionKey as OccasionKey,
      templateKey: gift.templateKey,
      packageKey: gift.packageKey as PackageKey | null,
      title: gift.title,
      message: gift.message,
      eventDate: gift.eventDate?.toISOString().slice(0, 10) ?? null,
      finaleMessage: gift.finaleMessage,
      draftExpiresAt: gift.draftExpiresAt.toISOString(),
      giftExpiresAt: gift.giftExpiresAt?.toISOString() ?? null,
      publicSlug: gift.publicSlug,
      media: gift.media.map((item) => this.toMediaDto(item)),
      serverNow: now.toISOString(),
    };
  }

  private toMediaDto(media: GiftWithMedia['media'][number]): GiftMediaDto {
    return {
      id: media.id,
      status: media.status,
      fileName: media.fileName,
      mimeType: media.mimeType,
      bytes: media.bytes,
      width: media.width,
      height: media.height,
      displayOrder: media.displayOrder,
      previewUrl: media.status === 'READY' ? this.cloudinary.signedThumbnailUrl(media.cloudinaryPublicId) : null,
    };
  }
}
