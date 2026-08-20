import { describe, expect, it } from 'vitest';
import { packageCatalog, templateCatalog, templateConfigSchema } from './index';

describe('shared catalog', () => {
  it('contains the agreed package limits', () => {
    expect(packageCatalog['starter-90'].maxImages).toBe(6);
    expect(packageCatalog['premium-365'].maxImages).toBe(10);
  });

  it('contains seven valid template combinations', () => {
    expect(templateCatalog).toHaveLength(7);
    expect(templateCatalog.every((item) => templateConfigSchema.safeParse(item).success)).toBe(true);
  });
});
