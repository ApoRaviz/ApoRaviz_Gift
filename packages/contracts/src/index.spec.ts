import { describe, expect, it } from 'vitest';
import { maxPackageImages, mediaOrderRequestSchema, packageCatalog, templateCatalog, templateConfigSchema } from './index';

describe('shared catalog', () => {
  it('contains the agreed package limits', () => {
    expect(packageCatalog['starter-90'].maxImages).toBe(6);
    expect(packageCatalog['premium-365'].maxImages).toBe(10);
    expect(maxPackageImages).toBe(packageCatalog['premium-365'].maxImages);
  });

  it('contains seven valid template combinations', () => {
    expect(templateCatalog).toHaveLength(7);
    expect(templateCatalog.every((item) => templateConfigSchema.safeParse(item).success)).toBe(true);
  });

  it('derives the reorder limit from the largest active package definition', () => {
    const ids = Array.from({ length: maxPackageImages }, (_, index) =>
      `00000000-0000-4000-8000-${index.toString().padStart(12, '0')}`,
    );
    expect(mediaOrderRequestSchema.safeParse({ mediaIds: ids }).success).toBe(true);
    expect(mediaOrderRequestSchema.safeParse({ mediaIds: [...ids, '00000000-0000-4000-8000-999999999999'] }).success).toBe(false);
  });
});
