import { ForbiddenException } from '@nestjs/common';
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
});
