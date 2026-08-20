import { config } from 'dotenv';
import { PrismaPg } from '@prisma/adapter-pg';
import { packageCatalog } from '@aporaviz-gift/contracts';
import { resolve } from 'node:path';
import { PrismaClient } from '../src/generated/prisma/client';

config({ path: resolve(__dirname, '../../../.env') });

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error('DATABASE_URL is required');
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

async function main(): Promise<void> {
  for (const item of Object.values(packageCatalog)) {
    await prisma.giftPackage.upsert({
      where: { key: item.key },
      update: {
        name: item.name,
        priceSatang: item.priceSatang,
        renewalPriceSatang: item.renewalPriceSatang,
        maxImages: item.maxImages,
        validityDays: item.validityDays,
        active: true,
        version: 1,
      },
      create: {
        ...item,
        active: true,
        version: 1,
      },
    });
  }
}

void main().finally(async () => prisma.$disconnect());
