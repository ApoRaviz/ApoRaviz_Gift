import { ConflictException, ForbiddenException } from '@nestjs/common';
import { GiftsService } from './gifts.service';
import type { PrismaService } from '../database/prisma.service';
import type { CloudinaryService } from '../media/cloudinary.service';

describe('GiftsService', () => {
  it('issues a one-time opaque token and stores only its SHA-256 hash', async () => {
    let storedHash = '';
    const prisma = {
      gift: {
        create: jest.fn(({ data }) => {
          storedHash = data.editTokenHash;
          return {
            ...data,
            id: 'c97d535f-78cc-4b90-80e4-eb18b22cd399',
            status: 'DRAFT',
            templateKey: null,
            packageKey: null,
            templateSnapshot: null,
            packageSnapshot: null,
            title: '',
            message: '',
            eventDate: null,
            finaleMessage: '',
            publishedAt: null,
            giftExpiresAt: null,
            publicSlug: null,
            cleanupAttempts: 0,
            lastCleanupError: null,
            nextCleanupAttemptAt: null,
            createdAt: new Date(),
            updatedAt: new Date(),
            media: [],
          };
        }),
      },
    } as unknown as PrismaService;
    const cloudinary = { signedThumbnailUrl: jest.fn() } as unknown as CloudinaryService;
    const service = new GiftsService(prisma, cloudinary);

    const response = await service.createDraft({ occasionKey: 'birthday' });

    expect(response.editToken).toHaveLength(43);
    expect(storedHash).toMatch(/^[a-f0-9]{64}$/);
    expect(storedHash).not.toContain(response.editToken);
    expect(() => service.assertToken(storedHash, response.editToken)).not.toThrow();
    expect(() => service.assertToken(storedHash, 'wrong-token')).toThrow(ForbiddenException);
  });

  it('rejects unknown template keys', () => {
    const service = new GiftsService({} as PrismaService, {} as CloudinaryService);
    expect(() => service.findTemplate('unknown-template')).toThrow('Unknown template');
  });

  it('enforces the database package limit while holding the reservation lock', async () => {
    const tx = {
      $executeRaw: jest.fn(),
      gift: { findUnique: jest.fn().mockResolvedValue({ id: 'gift', editTokenHash: 'hash', status: 'DRAFT', draftExpiresAt: new Date(Date.now() + 60_000), packageKey: 'starter-90' }) },
      giftPackage: { findUnique: jest.fn().mockResolvedValue({ key: 'starter-90', active: true, maxImages: 6 }) },
      giftMedia: { count: jest.fn().mockResolvedValue(6), aggregate: jest.fn(), create: jest.fn() },
    };
    const prisma = { $transaction: jest.fn((work) => work(tx)) } as unknown as PrismaService;
    const cloudinary = { createUploadSignature: jest.fn() } as unknown as CloudinaryService;
    const service = new GiftsService(prisma, cloudinary);
    jest.spyOn(service, 'assertToken').mockImplementation(() => undefined);

    await expect(service.reserveMedia('00000000-0000-4000-8000-000000000001', 'token', {
      fileName: 'memory.png',
      mimeType: 'image/png',
      bytes: 100,
    })).rejects.toBeInstanceOf(ConflictException);
    expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
    expect(tx.giftMedia.create).not.toHaveBeenCalled();
    expect(cloudinary.createUploadSignature).not.toHaveBeenCalled();
  });

  it('rejects a reorder request that does not contain every ready image exactly once', async () => {
    const first = '00000000-0000-4000-8000-000000000001';
    const second = '00000000-0000-4000-8000-000000000002';
    const tx = {
      $executeRaw: jest.fn(),
      gift: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'gift',
          editTokenHash: 'hash',
          status: 'DRAFT',
          draftExpiresAt: new Date(Date.now() + 60_000),
          media: [{ id: first, status: 'READY' }, { id: second, status: 'READY' }],
        }),
      },
      giftMedia: { update: jest.fn() },
    };
    const service = new GiftsService({ $transaction: jest.fn((work) => work(tx)) } as unknown as PrismaService, {} as CloudinaryService);
    jest.spyOn(service, 'assertToken').mockImplementation(() => undefined);

    await expect(service.reorderMedia('gift', 'token', { mediaIds: [first] })).rejects.toThrow('mediaIds must contain every ready image exactly once');
    expect(tx.giftMedia.update).not.toHaveBeenCalled();
  });

  it('compacts displayOrder after deleting media', async () => {
    const deletedId = '00000000-0000-4000-8000-000000000001';
    const tx = {
      $executeRaw: jest.fn(),
      giftMedia: {
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
        findMany: jest.fn().mockResolvedValue([{ id: 'remaining-a' }, { id: 'remaining-b' }]),
        update: jest.fn().mockResolvedValue({}),
      },
    };
    const prisma = { $transaction: jest.fn((work) => work(tx)) } as unknown as PrismaService;
    const cloudinary = { deleteAsset: jest.fn().mockResolvedValue(undefined) } as unknown as CloudinaryService;
    const service = new GiftsService(prisma, cloudinary);
    jest.spyOn(service as never, 'findEditableDraft').mockResolvedValue({
      media: [{ id: deletedId, cloudinaryPublicId: 'draft/deleted' }],
    } as never);

    await service.deleteMedia('gift', deletedId, 'token');

    expect(tx.giftMedia.update).toHaveBeenNthCalledWith(1, { where: { id: 'remaining-a' }, data: { displayOrder: 0 } });
    expect(tx.giftMedia.update).toHaveBeenNthCalledWith(2, { where: { id: 'remaining-b' }, data: { displayOrder: 1 } });
  });
});
