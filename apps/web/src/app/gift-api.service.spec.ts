import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { GiftApiService, type MediaReservation } from './gift-api.service';

describe('GiftApiService', () => {
  it('sends every server-signed Cloudinary parameter in the upload form', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const service = TestBed.inject(GiftApiService);
    const http = TestBed.inject(HttpTestingController);
    const reservation: MediaReservation = {
      mediaId: '00000000-0000-4000-8000-000000000001',
      reservationExpiresAt: new Date().toISOString(),
      upload: {
        uploadUrl: 'https://api.cloudinary.test/upload',
        cloudName: 'demo',
        apiKey: 'public-key',
        timestamp: 1_787_200_000,
        signature: 'signed-value',
        publicId: 'draft/media',
        type: 'authenticated',
        eager: 'display|thumbnail',
        overwrite: false,
      },
    };

    service.uploadToCloudinary(reservation, new File(['image'], 'memory.png', { type: 'image/png' })).subscribe();

    const request = http.expectOne(reservation.upload.uploadUrl);
    const form = request.request.body as FormData;
    expect(form.get('timestamp')).toBe(String(reservation.upload.timestamp));
    expect(form.get('signature')).toBe(reservation.upload.signature);
    expect(form.get('public_id')).toBe(reservation.upload.publicId);
    expect(form.get('type')).toBe(reservation.upload.type);
    expect(form.get('eager')).toBe(reservation.upload.eager);
    expect(form.get('overwrite')).toBe('false');
    request.flush({ asset_id: 'asset' });
    http.verify();
  });
});
