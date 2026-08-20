import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type {
  CreateDraftResponse,
  DraftDto,
  OccasionKey,
  PaymentDto,
  PublicGiftDto,
} from '@aporaviz-gift/contracts';
import { environment } from '../environments/environment';

export interface MediaReservation {
  mediaId: string;
  reservationExpiresAt: string;
  upload: {
    uploadUrl: string;
    cloudName: string;
    apiKey: string;
    timestamp: number;
    signature: string;
    publicId: string;
    type: 'authenticated';
    eager: string;
    overwrite: false;
  };
}

@Injectable({ providedIn: 'root' })
export class GiftApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiBaseUrl;

  createDraft(occasionKey: OccasionKey) {
    return this.http.post<CreateDraftResponse>(`${this.baseUrl}/drafts`, { occasionKey });
  }

  getDraft(id: string, token: string) {
    return this.http.get<DraftDto>(`${this.baseUrl}/drafts/${id}`, this.auth(token));
  }

  updateDraft(id: string, token: string, changes: Partial<DraftDto>) {
    const { occasionKey, templateKey, packageKey, title, message, eventDate, finaleMessage } = changes;
    return this.http.patch<DraftDto>(
      `${this.baseUrl}/drafts/${id}`,
      { occasionKey, templateKey, packageKey, title, message, eventDate, finaleMessage },
      this.auth(token),
    );
  }

  reserveMedia(id: string, token: string, file: File) {
    return this.http.post<MediaReservation>(
      `${this.baseUrl}/drafts/${id}/media-reservations`,
      { fileName: file.name, mimeType: file.type, bytes: file.size },
      this.auth(token),
    );
  }

  uploadToCloudinary(reservation: MediaReservation, file: File) {
    const upload = reservation.upload;
    const form = new FormData();
    form.set('file', file);
    form.set('api_key', upload.apiKey);
    form.set('timestamp', String(upload.timestamp));
    form.set('signature', upload.signature);
    form.set('public_id', upload.publicId);
    form.set('type', upload.type);
    form.set('eager', upload.eager);
    form.set('overwrite', String(upload.overwrite));
    return this.http.post(upload.uploadUrl, form);
  }

  confirmMedia(id: string, mediaId: string, token: string) {
    return this.http.post(`${this.baseUrl}/drafts/${id}/media/${mediaId}/confirm`, {}, this.auth(token));
  }

  deleteMedia(id: string, mediaId: string, token: string) {
    return this.http.delete<void>(`${this.baseUrl}/drafts/${id}/media/${mediaId}`, this.auth(token));
  }

  reorderMedia(id: string, mediaIds: string[], token: string) {
    return this.http.put<DraftDto>(`${this.baseUrl}/drafts/${id}/media-order`, { mediaIds }, this.auth(token));
  }

  mockCheckout(id: string, token: string, outcome: 'success' | 'failure', idempotencyKey: string) {
    return this.http.post<PaymentDto>(
      `${this.baseUrl}/drafts/${id}/checkouts/mock`,
      { outcome },
      this.auth(token, idempotencyKey),
    );
  }

  opnCheckout(id: string, token: string, idempotencyKey: string) {
    return this.http.post<PaymentDto>(
      `${this.baseUrl}/drafts/${id}/checkouts/opn`,
      {},
      this.auth(token, idempotencyKey),
    );
  }

  getPayment(id: string, token: string) {
    return this.http.get<PaymentDto>(`${this.baseUrl}/payments/${id}`, this.auth(token));
  }

  cancelPayment(id: string, token: string) {
    return this.http.post<PaymentDto>(`${this.baseUrl}/payments/${id}/cancel`, {}, this.auth(token));
  }

  getPublicGift(slug: string) {
    return this.http.get<PublicGiftDto>(`${this.baseUrl}/gifts/${encodeURIComponent(slug)}`);
  }

  renewGift(slug: string, token: string, idempotencyKey: string, provider: 'mock' | 'opn') {
    return this.http.post<PaymentDto>(
      `${this.baseUrl}/gifts/${encodeURIComponent(slug)}/renewals`,
      provider === 'mock' ? { provider, outcome: 'success' } : { provider },
      this.auth(token, idempotencyKey),
    );
  }

  private auth(token: string, idempotencyKey?: string) {
    let headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
    if (idempotencyKey) headers = headers.set('Idempotency-Key', idempotencyKey);
    return { headers };
  }
}
