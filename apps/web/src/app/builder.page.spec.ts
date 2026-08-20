import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { DraftDto, PaymentDto } from '@aporaviz-gift/contracts';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { BuilderPage } from './builder.page';
import { GiftApiService } from './gift-api.service';

describe('BuilderPage payment polling', () => {
  it('polls a pending payment and clears the interval on destroy', async () => {
    vi.useFakeTimers();
    const pending = payment('PENDING');
    const getPayment = vi.fn().mockReturnValue(of(pending));
    TestBed.configureTestingModule({
      imports: [BuilderPage],
      providers: [provideRouter([]), { provide: GiftApiService, useValue: { getPayment } }],
    });
    const fixture = TestBed.createComponent(BuilderPage);
    const component = fixture.componentInstance;
    component.editToken.set('edit-token');
    component.draft.set(draft());

    handlePayment(component, pending);
    await vi.advanceTimersByTimeAsync(3_000);
    expect(getPayment).toHaveBeenCalledTimes(1);

    component.ngOnDestroy();
    await vi.advanceTimersByTimeAsync(6_000);
    expect(getPayment).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });
});

function handlePayment(component: BuilderPage, value: PaymentDto): void {
  (component as unknown as { handlePayment(payment: PaymentDto): void }).handlePayment(value);
}

function payment(status: PaymentDto['status']): PaymentDto {
  return {
    id: '00000000-0000-4000-8000-000000000010',
    giftId: '00000000-0000-4000-8000-000000000020',
    provider: 'opn',
    purpose: 'PURCHASE',
    status,
    amountSatang: 12_900,
    currency: 'THB',
    qrCodeUrl: 'https://omise.invalid/qr',
    failureReason: null,
    publicSlug: null,
    giftExpiresAt: null,
  };
}

function draft(): DraftDto {
  return {
    id: '00000000-0000-4000-8000-000000000020',
    status: 'PAYMENT_PENDING',
    occasionKey: 'birthday',
    templateKey: 'birthday-pastel',
    packageKey: 'starter-90',
    title: '',
    message: '',
    eventDate: null,
    finaleMessage: '',
    draftExpiresAt: new Date(Date.now() + 86_400_000).toISOString(),
    giftExpiresAt: null,
    publicSlug: null,
    media: [],
    serverNow: new Date().toISOString(),
  };
}
