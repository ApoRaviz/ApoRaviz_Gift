import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { v2 as cloudinary, type UploadApiResponse } from 'cloudinary';

export interface UploadSignature {
  uploadUrl: string;
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  publicId: string;
  type: 'authenticated';
  eager: string;
  overwrite: false;
}

export interface VerifiedAsset {
  assetId: string;
  publicId: string;
  bytes: number;
  format: string;
  width: number;
  height: number;
}

@Injectable()
export class CloudinaryService {
  private readonly cloudName: string;
  private readonly apiKey: string;
  private readonly apiSecret: string;

  constructor(config: ConfigService) {
    this.cloudName = config.get<string>('CLOUDINARY_CLOUD_NAME', '');
    this.apiKey = config.get<string>('CLOUDINARY_API_KEY', '');
    this.apiSecret = config.get<string>('CLOUDINARY_API_SECRET', '');
    if (this.isConfigured()) {
      cloudinary.config({
        cloud_name: this.cloudName,
        api_key: this.apiKey,
        api_secret: this.apiSecret,
        secure: true,
        signature_algorithm: 'sha256',
      });
    }
  }

  createUploadSignature(publicId: string): UploadSignature {
    this.assertConfigured();
    const timestamp = Math.floor(Date.now() / 1000);
    const eager = 'c_limit,w_1600,q_auto,f_auto|c_fill,g_auto,h_480,w_480,q_auto,f_auto';
    const params = { eager, overwrite: false, public_id: publicId, timestamp, type: 'authenticated' };
    return {
      uploadUrl: `https://api.cloudinary.com/v1_1/${this.cloudName}/image/upload`,
      cloudName: this.cloudName,
      apiKey: this.apiKey,
      timestamp,
      signature: cloudinary.utils.api_sign_request(params, this.apiSecret),
      publicId,
      type: 'authenticated',
      eager,
      overwrite: false,
    };
  }

  async verifyAsset(publicId: string): Promise<VerifiedAsset> {
    this.assertConfigured();
    const resource = (await cloudinary.api.resource(publicId, {
      resource_type: 'image',
      type: 'authenticated',
    })) as UploadApiResponse;
    return {
      assetId: resource.asset_id,
      publicId: resource.public_id,
      bytes: resource.bytes,
      format: resource.format,
      width: resource.width,
      height: resource.height,
    };
  }

  signedDisplayUrl(publicId: string): string | null {
    return this.signedUrl(publicId, { width: 1600, crop: 'limit', quality: 'auto', fetch_format: 'auto' });
  }

  signedThumbnailUrl(publicId: string): string | null {
    return this.signedUrl(publicId, { width: 480, height: 480, crop: 'fill', gravity: 'auto', quality: 'auto', fetch_format: 'auto' });
  }

  async deleteAsset(publicId: string): Promise<void> {
    if (!this.isConfigured()) return;
    const result = (await cloudinary.uploader.destroy(publicId, {
      resource_type: 'image',
      type: 'authenticated',
      invalidate: true,
    })) as { result?: string };
    if (result.result !== 'ok' && result.result !== 'not found') {
      throw new Error(`Cloudinary delete failed: ${result.result ?? 'unknown'}`);
    }
  }

  private signedUrl(publicId: string, transformation: Record<string, string | number>): string | null {
    if (!this.isConfigured()) return null;
    return cloudinary.url(publicId, { secure: true, sign_url: true, type: 'authenticated', transformation: [transformation] });
  }

  private isConfigured(): boolean {
    return Boolean(this.cloudName && this.apiKey && this.apiSecret);
  }

  private assertConfigured(): void {
    if (!this.isConfigured()) {
      throw new ServiceUnavailableException('Cloudinary test credentials are not configured');
    }
  }
}
