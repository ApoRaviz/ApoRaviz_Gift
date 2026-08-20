import { isPlatformBrowser } from '@angular/common';
import { Component, OnInit, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import type { PublicGiftDto } from '@aporaviz-gift/contracts';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { heroArrowPath, heroGift, heroSparkles } from '@ng-icons/heroicons/outline';
import { firstValueFrom } from 'rxjs';
import { GiftApiService } from './gift-api.service';

@Component({
  selector: 'app-public-gift-page',
  imports: [NgIcon],
  providers: [provideIcons({ heroArrowPath, heroGift, heroSparkles })],
  templateUrl: './public-gift.page.html',
  styleUrl: './public-gift.page.css',
})
export class PublicGiftPage implements OnInit {
  private readonly api = inject(GiftApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  readonly gift = signal<PublicGiftDto | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly opened = signal(false);
  readonly revealed = signal(0);
  readonly canRenew = signal(false);
  readonly renewalMessage = signal('');
  readonly complete = computed(() => {
    const gift = this.gift();
    return Boolean(gift && this.revealed() > gift.media.length);
  });

  async ngOnInit(): Promise<void> {
    try {
      const slug = this.route.snapshot.paramMap.get('slug') ?? '';
      this.gift.set(await firstValueFrom(this.api.getPublicGift(slug)));
      this.canRenew.set(this.browser && Boolean(localStorage.getItem(`aporaviz-gift:renew-token:${slug}`)));
    } catch {
      this.error.set('ไม่พบของขวัญ หรือลิงก์นี้หมดอายุแล้ว');
    } finally {
      this.loading.set(false);
    }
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

  async renew(): Promise<void> {
    if (!this.browser) return;
    const slug = this.route.snapshot.paramMap.get('slug') ?? '';
    const token = localStorage.getItem(`aporaviz-gift:renew-token:${slug}`) ?? '';
    try {
      const payment = await firstValueFrom(this.api.renewGift(slug, token, crypto.randomUUID()));
      if (payment.status === 'SUCCEEDED' && payment.giftExpiresAt) {
        this.renewalMessage.set(`ต่ออายุแล้ว ถึง ${new Date(payment.giftExpiresAt).toLocaleDateString('th-TH')}`);
        this.gift.update((gift) => gift ? { ...gift, giftExpiresAt: payment.giftExpiresAt! } : gift);
      }
    } catch {
      this.renewalMessage.set('ต่ออายุไม่สำเร็จ กรุณาลองอีกครั้ง');
    }
  }
}
