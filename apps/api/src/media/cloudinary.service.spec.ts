import { ConfigService } from '@nestjs/config';
import { ServiceUnavailableException } from '@nestjs/common';
import { CloudinaryService } from './cloudinary.service';

describe('CloudinaryService', () => {
  it('creates a signed authenticated upload with server-owned parameters', () => {
    const service = new CloudinaryService(new ConfigService({
      CLOUDINARY_CLOUD_NAME: 'demo-cloud',
      CLOUDINARY_API_KEY: 'public-key',
      CLOUDINARY_API_SECRET: 'server-secret',
    }));

    const result = service.createUploadSignature('aporaviz-gift/drafts/gift/media');

    expect(result.uploadUrl).toBe('https://api.cloudinary.com/v1_1/demo-cloud/image/upload');
    expect(result.publicId).toBe('aporaviz-gift/drafts/gift/media');
    expect(result.type).toBe('authenticated');
    expect(result.overwrite).toBe(false);
    expect(result.signature).toMatch(/^[a-f0-9]{64}$/);
    expect(result).not.toHaveProperty('apiSecret');
  });

  it('fails closed when credentials are absent', () => {
    const service = new CloudinaryService(new ConfigService({}));
    expect(() => service.createUploadSignature('asset')).toThrow(ServiceUnavailableException);
  });
});
