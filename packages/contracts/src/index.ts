import { z } from 'zod';

export const occasionKeys = ['birthday', 'anniversary', 'wedding'] as const;
export const packageKeys = ['starter-90', 'premium-365'] as const;
export const giftStatuses = ['DRAFT', 'PAYMENT_PENDING', 'PAID', 'DELETION_PENDING'] as const;
export const paymentStatuses = ['PENDING', 'SUCCEEDED', 'FAILED'] as const;
export const paymentPurposes = ['PURCHASE', 'RENEWAL'] as const;
export const mediaStatuses = ['RESERVED', 'READY'] as const;

export const occasionKeySchema = z.enum(occasionKeys);
export const packageKeySchema = z.enum(packageKeys);

export type OccasionKey = z.infer<typeof occasionKeySchema>;
export type PackageKey = z.infer<typeof packageKeySchema>;
export type GiftStatus = (typeof giftStatuses)[number];
export type PaymentStatus = (typeof paymentStatuses)[number];
export type PaymentPurpose = (typeof paymentPurposes)[number];
export type MediaStatus = (typeof mediaStatuses)[number];

export const packageCatalog = {
  'starter-90': {
    key: 'starter-90',
    name: 'Starter 90',
    priceSatang: 12_900,
    renewalPriceSatang: 4_900,
    maxImages: 6,
    validityDays: 90,
  },
  'premium-365': {
    key: 'premium-365',
    name: 'Premium 365',
    priceSatang: 29_900,
    renewalPriceSatang: 9_900,
    maxImages: 10,
    validityDays: 365,
  },
} as const satisfies Record<PackageKey, PackageDefinition>;

export const maxPackageImages = Math.max(...Object.values(packageCatalog).map((item) => item.maxImages));

export interface PackageDefinition {
  key: PackageKey;
  name: string;
  priceSatang: number;
  renewalPriceSatang: number;
  maxImages: number;
  validityDays: number;
}

export const templateConfigSchema = z.object({
  key: z.string().min(1),
  name: z.string().min(1),
  occasionKey: occasionKeySchema,
  layoutKey: z.literal('story-reveal'),
  stylePackKey: z.string().min(1),
  decorationPackKey: z.string().min(1),
  configVersion: z.literal(1),
  tokens: z.object({
    background: z.string(),
    surface: z.string(),
    primary: z.string(),
    accent: z.string(),
    text: z.string(),
  }),
});

export type TemplateConfig = z.infer<typeof templateConfigSchema>;

export const templateCatalog = [
  template('birthday-pastel', 'Pastel Confetti', 'birthday', 'birthday-pastel', 'confetti', ['#fff7fb', '#ffffff', '#db2777', '#f59e0b', '#4a2440']),
  template('birthday-balloon', 'Bright Balloons', 'birthday', 'birthday-bright', 'balloons', ['#f0f9ff', '#ffffff', '#0284c7', '#f97316', '#16324f']),
  template('birthday-cake', 'Sweet Cake', 'birthday', 'birthday-sweet', 'cake', ['#fff7ed', '#ffffff', '#e11d48', '#a855f7', '#4c1d2f']),
  template('anniversary-blush', 'Blush Hearts', 'anniversary', 'romance-blush', 'hearts', ['#fff1f2', '#ffffff', '#be123c', '#f59e0b', '#4c0519']),
  template('anniversary-midnight', 'Midnight Romance', 'anniversary', 'romance-night', 'stars-hearts', ['#17152a', '#27223f', '#f9a8d4', '#fbbf24', '#fff7ed']),
  template('wedding-ivory', 'Ivory Gold', 'wedding', 'wedding-ivory', 'rings', ['#fffbeb', '#ffffff', '#a16207', '#d4af37', '#3f3425']),
  template('wedding-garden', 'White Garden', 'wedding', 'wedding-garden', 'white-flowers', ['#f7fee7', '#ffffff', '#3f6212', '#d4af37', '#263019']),
] as const satisfies readonly TemplateConfig[];

function template(
  key: string,
  name: string,
  occasionKey: OccasionKey,
  stylePackKey: string,
  decorationPackKey: string,
  colors: [string, string, string, string, string],
): TemplateConfig {
  return {
    key,
    name,
    occasionKey,
    layoutKey: 'story-reveal',
    stylePackKey,
    decorationPackKey,
    configVersion: 1,
    tokens: {
      background: colors[0],
      surface: colors[1],
      primary: colors[2],
      accent: colors[3],
      text: colors[4],
    },
  };
}

export const createDraftRequestSchema = z.object({
  occasionKey: occasionKeySchema,
});

export const updateDraftRequestSchema = z.object({
  occasionKey: occasionKeySchema.optional(),
  templateKey: z.string().min(1).optional(),
  packageKey: packageKeySchema.optional(),
  title: z.string().trim().max(120).optional(),
  message: z.string().trim().max(2_000).optional(),
  eventDate: z.iso.date().nullable().optional(),
  finaleMessage: z.string().trim().max(500).optional(),
});

export const mediaReservationRequestSchema = z.object({
  fileName: z.string().min(1).max(255),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  bytes: z.number().int().positive().max(10 * 1024 * 1024),
});

export const mediaOrderRequestSchema = z.object({
  mediaIds: z.array(z.uuid()).min(1).max(maxPackageImages),
});

export const mockCheckoutRequestSchema = z.object({
  outcome: z.enum(['success', 'failure']),
});

export const renewalRequestSchema = z.discriminatedUnion('provider', [
  z.object({ provider: z.literal('mock'), outcome: z.enum(['success', 'failure']) }),
  z.object({ provider: z.literal('opn') }),
]);

export interface PaymentDto {
  id: string;
  giftId: string;
  provider: 'mock' | 'opn';
  purpose: PaymentPurpose;
  status: PaymentStatus;
  amountSatang: number;
  currency: 'THB';
  qrCodeUrl: string | null;
  failureReason: string | null;
  publicSlug: string | null;
  giftExpiresAt: string | null;
}

export interface GiftMediaDto {
  id: string;
  status: MediaStatus;
  fileName: string;
  mimeType: string;
  bytes: number;
  width: number | null;
  height: number | null;
  displayOrder: number;
  previewUrl: string | null;
}

export interface DraftDto {
  id: string;
  status: GiftStatus;
  occasionKey: OccasionKey;
  templateKey: string | null;
  packageKey: PackageKey | null;
  title: string;
  message: string;
  eventDate: string | null;
  finaleMessage: string;
  draftExpiresAt: string;
  giftExpiresAt: string | null;
  publicSlug: string | null;
  media: GiftMediaDto[];
  serverNow: string;
}

export interface CreateDraftResponse extends DraftDto {
  editToken: string;
}

export interface PublicGiftDto {
  title: string;
  message: string;
  eventDate: string | null;
  finaleMessage: string;
  template: TemplateConfig;
  giftExpiresAt: string;
  media: Array<Pick<GiftMediaDto, 'id' | 'width' | 'height' | 'displayOrder'> & { url: string }>;
}
