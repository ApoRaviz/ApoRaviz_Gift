import { isPlatformBrowser } from '@angular/common';
import { CdkDragDrop, DragDropModule, moveItemInArray } from '@angular/cdk/drag-drop';
import { Component, OnDestroy, OnInit, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import {
  occasionKeys,
  packageCatalog,
  templateCatalog,
  type DraftDto,
  type GiftMediaDto,
  type OccasionKey,
  type PackageKey,
  type PaymentDto,
} from '@aporaviz-gift/contracts';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { heroArrowUpTray, heroCheck, heroGift, heroLink, heroSparkles, heroTrash } from '@ng-icons/heroicons/outline';
import { firstValueFrom } from 'rxjs';
import { GiftApiService } from './gift-api.service';

type Step = 'occasion' | 'design' | 'photos' | 'message' | 'preview' | 'success';

@Component({
  selector: 'app-builder-page',
  imports: [FormsModule, DragDropModule, NgIcon],
  providers: [provideIcons({ heroArrowUpTray, heroCheck, heroGift, heroLink, heroSparkles, heroTrash })],
  templateUrl: './builder.page.html',
  styleUrl: './builder.page.css',
})
export class BuilderPage implements OnInit, OnDestroy {
  private readonly api = inject(GiftApiService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private timer?: ReturnType<typeof setInterval>;

  readonly occasions = occasionKeys;
  readonly packages = Object.values(packageCatalog);
  readonly templates = templateCatalog;
  readonly step = signal<Step>('occasion');
  readonly draft = signal<DraftDto | null>(null);
  readonly editToken = signal('');
  readonly busy = signal(false);
  readonly error = signal('');
  readonly secondsRemaining = signal(0);
  readonly selectedTemplate = computed(() => this.templates.find((item) => item.key === this.draft()?.templateKey));
  readonly visibleTemplates = computed(() => this.templates.filter((item) => item.occasionKey === this.draft()?.occasionKey));
  readonly selectedPackage = computed(() => this.draft()?.packageKey ? packageCatalog[this.draft()!.packageKey!] : null);
  readonly readyMedia = computed(() => this.draft()?.media.filter((item) => item.status === 'READY') ?? []);
  readonly canPay = computed(() => Boolean(this.draft()?.templateKey && this.draft()?.packageKey && this.readyMedia().length));
  readonly paymentBlockReason = computed(() => {
    const draft = this.draft();
    if (!draft?.templateKey) return 'กรุณาเลือก Template ก่อน';
    if (!draft.packageKey) return 'กรุณาเลือกแพ็กเกจก่อน';
    if (!this.readyMedia().length) return 'ต้องอัปโหลดรูปให้สำเร็จอย่างน้อย 1 รูปก่อนชำระเงิน';
    return '';
  });
  readonly publicUrl = signal('');
  readonly payment = signal<PaymentDto | null>(null);
  readonly uploadProgress = signal('');

  async ngOnInit(): Promise<void> {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id || !this.browser) return;
    const token = localStorage.getItem(this.storageKey(id)) ?? '';
    if (!token) {
      this.error.set('ไม่พบสิทธิ์แก้ไขของขวัญนี้ในอุปกรณ์นี้');
      return;
    }
    this.editToken.set(token);
    await this.loadDraft(id);
    this.step.set('design');
  }

  ngOnDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async chooseOccasion(occasionKey: OccasionKey): Promise<void> {
    await this.run(async () => {
      const created = await firstValueFrom(this.api.createDraft(occasionKey));
      this.editToken.set(created.editToken);
      this.draft.set(created);
      if (this.browser) localStorage.setItem(this.storageKey(created.id), created.editToken);
      await this.router.navigate(['/builder', created.id], { replaceUrl: true });
      this.startCountdown(created);
      this.step.set('design');
    });
  }

  async chooseTemplate(templateKey: string): Promise<void> {
    await this.patch({ templateKey });
  }

  async choosePackage(packageKey: PackageKey): Promise<void> {
    await this.patch({ packageKey });
  }

  async saveMessage(): Promise<void> {
    const current = this.draft();
    if (!current) return;
    await this.patch({
      title: current.title,
      message: current.message,
      eventDate: current.eventDate,
      finaleMessage: current.finaleMessage,
    });
    this.step.set('preview');
  }

  updateField(field: 'title' | 'message' | 'eventDate' | 'finaleMessage', value: string): void {
    this.draft.update((draft) => draft ? { ...draft, [field]: value || (field === 'eventDate' ? null : '') } : draft);
  }

  async uploadFiles(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    const allowed = new Set(['image/jpeg', 'image/png', 'image/webp']);
    const max = this.selectedPackage()?.maxImages ?? 0;
    if (files.some((file) => !allowed.has(file.type) || file.size > 10 * 1024 * 1024)) {
      this.error.set('รองรับเฉพาะ JPEG, PNG หรือ WebP ที่มีขนาดไม่เกิน 10MB');
      return;
    }
    if (files.length + this.readyMedia().length > max) {
      this.error.set(`แพ็กเกจนี้รองรับสูงสุด ${max} รูป`);
      return;
    }
    await this.run(async () => {
      for (const [index, file] of files.entries()) {
        this.uploadProgress.set(`กำลังอัปโหลด ${index + 1}/${files.length}: ${file.name}`);
        const current = this.requiredDraft();
        const reservation = await firstValueFrom(this.api.reserveMedia(current.id, this.editToken(), file));
        await firstValueFrom(this.api.uploadToCloudinary(reservation, file));
        await firstValueFrom(this.api.confirmMedia(current.id, reservation.mediaId, this.editToken()));
      }
      await this.loadDraft(this.requiredDraft().id);
      this.uploadProgress.set('อัปโหลดเรียบร้อย');
    });
    input.value = '';
  }

  async drop(event: CdkDragDrop<GiftMediaDto[]>): Promise<void> {
    const media = [...this.readyMedia()];
    moveItemInArray(media, event.previousIndex, event.currentIndex);
    await this.persistOrder(media);
  }

  async moveMedia(index: number, delta: number): Promise<void> {
    const media = [...this.readyMedia()];
    const destination = index + delta;
    if (destination < 0 || destination >= media.length) return;
    moveItemInArray(media, index, destination);
    await this.persistOrder(media);
  }

  async removeMedia(mediaId: string): Promise<void> {
    await this.run(async () => {
      const current = this.requiredDraft();
      await firstValueFrom(this.api.deleteMedia(current.id, mediaId, this.editToken()));
      await this.loadDraft(current.id);
    });
  }

  async checkout(provider: 'mock-success' | 'mock-failure' | 'opn'): Promise<void> {
    await this.run(async () => {
      const current = this.requiredDraft();
      const key = crypto.randomUUID();
      const payment = provider === 'opn'
        ? await firstValueFrom(this.api.opnCheckout(current.id, this.editToken(), key))
        : await firstValueFrom(this.api.mockCheckout(current.id, this.editToken(), provider === 'mock-success' ? 'success' : 'failure', key));
      this.payment.set(payment);
      if (payment.status === 'SUCCEEDED' && payment.publicSlug) {
        if (this.browser) localStorage.setItem(`aporaviz-gift:renew-token:${payment.publicSlug}`, this.editToken());
        this.publicUrl.set(`${location.origin}/gifts/${payment.publicSlug}`);
        this.step.set('success');
      } else if (payment.status === 'FAILED') {
        this.error.set(payment.failureReason ?? 'ชำระเงินไม่สำเร็จ สามารถลองใหม่ได้');
      }
    });
  }

  async copyLink(): Promise<void> {
    if (this.browser && this.publicUrl()) await navigator.clipboard.writeText(this.publicUrl());
  }

  formatCountdown(): string {
    const seconds = this.secondsRemaining();
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`;
  }

  async go(step: Step): Promise<void> {
    this.error.set('');
    const draft = this.draft();
    if (draft && step !== 'design' && (!draft.templateKey || !draft.packageKey)) {
      this.error.set('กรุณาเลือก Template และแพ็กเกจก่อนเข้าสู่ขั้นตอนถัดไป');
      this.step.set('design');
      return;
    }
    if (draft && (step === 'message' || step === 'preview') && !this.readyMedia().length) {
      this.error.set('กรุณาอัปโหลดรูปให้สำเร็จอย่างน้อย 1 รูปก่อนเข้าสู่ขั้นตอนนี้');
      this.step.set('photos');
      return;
    }
    this.step.set(step);
  }

  private async patch(changes: Partial<DraftDto>): Promise<void> {
    await this.run(async () => {
      const current = this.requiredDraft();
      this.draft.set(await firstValueFrom(this.api.updateDraft(current.id, this.editToken(), changes)));
    });
  }

  private async persistOrder(media: GiftMediaDto[]): Promise<void> {
    await this.run(async () => {
      const current = this.requiredDraft();
      this.draft.set(await firstValueFrom(this.api.reorderMedia(current.id, media.map((item) => item.id), this.editToken())));
    });
  }

  private async loadDraft(id: string): Promise<void> {
    const draft = await firstValueFrom(this.api.getDraft(id, this.editToken()));
    this.draft.set(draft);
    this.startCountdown(draft);
  }

  private startCountdown(draft: DraftDto): void {
    if (this.timer) clearInterval(this.timer);
    const offset = Date.now() - Date.parse(draft.serverNow);
    const refresh = () => this.secondsRemaining.set(Math.max(0, Math.floor((Date.parse(draft.draftExpiresAt) - (Date.now() - offset)) / 1000)));
    refresh();
    this.timer = setInterval(refresh, 1_000);
  }

  private requiredDraft(): DraftDto {
    const draft = this.draft();
    if (!draft) throw new Error('Draft is not ready');
    return draft;
  }

  private async run(work: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    try {
      await work();
    } catch (error) {
      const message = (error as { error?: { message?: string | string[] }; message?: string }).error?.message;
      this.error.set(Array.isArray(message) ? message.join(', ') : message ?? 'เกิดข้อผิดพลาด กรุณาลองอีกครั้ง');
    } finally {
      this.busy.set(false);
    }
  }

  private storageKey(id: string): string {
    return `aporaviz-gift:edit-token:${id}`;
  }
}
