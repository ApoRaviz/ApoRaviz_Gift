import { isPlatformBrowser } from '@angular/common';
import { Component, OnDestroy, OnInit, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import type { PaymentDto, PublicGiftDto } from '@aporaviz-gift/contracts';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { heroArrowPath, heroGift, heroSparkles } from '@ng-icons/heroicons/outline';
import { firstValueFrom } from 'rxjs';
import { GiftApiService } from './gift-api.service';
import { SeoService } from './seo.service';

const PAYMENT_POLL_INTERVAL_MS = 3_000;
const PAYMENT_POLL_TIMEOUT_MS = 30 * 60_000;

@Component({
  selector: 'app-public-gift-page',
  imports: [NgIcon],
  providers: [provideIcons({ heroArrowPath, heroGift, heroSparkles })],
  templateUrl: './public-gift.page.html',
  styleUrl: './public-gift.page.css',
})
export class PublicGiftPage implements OnInit, OnDestroy {
  private readonly api = inject(GiftApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly seo = inject(SeoService);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private renewalPollTimer?: ReturnType<typeof setInterval>;
  private renewalTimeoutTimer?: ReturnType<typeof setTimeout>;
  private renewalPollInFlight = false;
  private pollingRenewalId = '';
  readonly gift = signal<PublicGiftDto | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly opened = signal(false);
  readonly revealed = signal(0);
  readonly canRenew = signal(false);
  readonly renewalMessage = signal('');
  readonly renewalPayment = signal<PaymentDto | null>(null);
  readonly renewalBusy = signal(false);
  readonly complete = computed(() => {
    const gift = this.gift();
    return Boolean(gift && this.revealed() > gift.media.length);
  });

  async ngOnInit(): Promise<void> {
    try {
      const slug = this.route.snapshot.paramMap.get('slug') ?? '';
      const gift = await firstValueFrom(this.api.getPublicGift(slug));
      this.gift.set(gift);
      this.seo.update({
        title: `${gift.title || 'ของขวัญสำหรับคุณ'} — ApoRaviz Gift`,
        description: gift.message.slice(0, 160) || 'มีของขวัญดิจิทัลส่งถึงคุณ',
      });
      this.canRenew.set(this.browser && Boolean(localStorage.getItem(`aporaviz-gift:renew-token:${slug}`)));
    } catch {
      this.error.set('ไม่พบของขวัญ หรือลิงก์นี้หมดอายุแล้ว');
    } finally {
      this.loading.set(false);
    }
  }

  ngOnDestroy(): void {
    this.stopRenewalPolling();
  }

  revealNext(): void {
    const total = this.gift()?.media.length ?? 0;
    if (!this.opened()) {
      this.opened.set(true);
      return;
    }
    this.revealed.update((value) => Math.min(total + 1, value + 1));
  }

  replay(): void {
    this.revealed.set(0);
    this.opened.set(false);
  }

  async renew(provider: 'mock' | 'opn'): Promise<void> {
    if (!this.browser) return;
    const slug = this.route.snapshot.paramMap.get('slug') ?? '';
    const token = localStorage.getItem(`aporaviz-gift:renew-token:${slug}`) ?? '';
    this.renewalBusy.set(true);
    this.renewalMessage.set('');
    try {
      this.handleRenewalPayment(await firstValueFrom(this.api.renewGift(slug, token, crypto.randomUUID(), provider)));
    } catch {
      this.renewalMessage.set('ต่ออายุไม่สำเร็จ กรุณาลองอีกครั้ง');
    } finally {
      this.renewalBusy.set(false);
    }
  }

  async cancelRenewal(): Promise<void> {
    const payment = this.renewalPayment();
    if (!this.browser || !payment || payment.status !== 'PENDING') return;
    const slug = this.route.snapshot.paramMap.get('slug') ?? '';
    const token = localStorage.getItem(`aporaviz-gift:renew-token:${slug}`) ?? '';
    this.renewalBusy.set(true);
    try {
      this.handleRenewalPayment(await firstValueFrom(this.api.cancelPayment(payment.id, token)));
      this.renewalMessage.set('ยกเลิกรายการต่ออายุแล้ว');
    } catch {
      this.renewalMessage.set('ยกเลิกรายการไม่สำเร็จ กรุณาลองอีกครั้ง');
    } finally {
      this.renewalBusy.set(false);
    }
  }

  formatBangkokDate(value: string): string {
    return new Intl.DateTimeFormat('th-TH', {
      dateStyle: 'long',
      timeZone: 'Asia/Bangkok',
    }).format(new Date(value));
  }

  private handleRenewalPayment(payment: PaymentDto): void {
    this.renewalPayment.set(payment);
    if (payment.status === 'PENDING') {
      this.renewalMessage.set('กำลังรอการยืนยันการต่ออายุจาก Opn');
      if (this.pollingRenewalId !== payment.id) this.startRenewalPolling(payment.id);
      return;
    }
    this.stopRenewalPolling();
    if (payment.status === 'SUCCEEDED' && payment.giftExpiresAt) {
      this.renewalMessage.set(`ต่ออายุแล้ว ถึง ${this.formatBangkokDate(payment.giftExpiresAt)}`);
      this.gift.update((gift) => gift ? { ...gift, giftExpiresAt: payment.giftExpiresAt! } : gift);
    } else if (payment.status === 'FAILED') {
      this.renewalMessage.set(payment.failureReason ?? 'ต่ออายุไม่สำเร็จ กรุณาลองอีกครั้ง');
    }
  }

  private startRenewalPolling(paymentId: string): void {
    this.stopRenewalPolling();
    this.pollingRenewalId = paymentId;
    this.renewalPollTimer = setInterval(() => void this.pollRenewal(paymentId), PAYMENT_POLL_INTERVAL_MS);
    this.renewalTimeoutTimer = setTimeout(() => void this.cancelRenewal(), PAYMENT_POLL_TIMEOUT_MS);
  }

  private async pollRenewal(paymentId: string): Promise<void> {
    if (this.renewalPollInFlight || !this.browser) return;
    this.renewalPollInFlight = true;
    const slug = this.route.snapshot.paramMap.get('slug') ?? '';
    const token = localStorage.getItem(`aporaviz-gift:renew-token:${slug}`) ?? '';
    try {
      this.handleRenewalPayment(await firstValueFrom(this.api.getPayment(paymentId, token)));
    } catch {
      this.renewalMessage.set('ตรวจสถานะการต่ออายุไม่สำเร็จชั่วคราว ระบบจะลองใหม่');
    } finally {
      this.renewalPollInFlight = false;
    }
  }

  private stopRenewalPolling(): void {
    if (this.renewalPollTimer) clearInterval(this.renewalPollTimer);
    if (this.renewalTimeoutTimer) clearTimeout(this.renewalTimeoutTimer);
    this.renewalPollTimer = undefined;
    this.renewalTimeoutTimer = undefined;
    this.pollingRenewalId = '';
  }
}
