import { expect, test } from '@playwright/test';

test('guest creates, previews, unlocks, and opens a gift', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /วันเกิด/ }).click();
  await page.getByRole('button', { name: /Pastel Confetti/ }).click();
  await page.getByRole('button', { name: /Starter 90/ }).click();
  await page.getByRole('button', { name: 'เลือกรูปภาพต่อ →' }).click();

  await page.locator('input[type=file]').setInputFiles({
    name: 'memory.png',
    mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64'),
  });
  await expect(page.getByText('อัปโหลดเรียบร้อย')).toBeVisible();
  await page.getByRole('button', { name: 'เขียนข้อความต่อ →' }).click();
  await page.getByLabel('ชื่อเรื่อง').fill('สุขสันต์วันเกิด');
  await page.getByLabel('ข้อความ', { exact: true }).fill('ขอบคุณสำหรับทุกความทรงจำ');
  await page.getByLabel('ประโยคสุดท้าย').fill('ขอให้มีความสุขมาก ๆ');
  await page.getByRole('button', { name: 'ดูพรีวิว →' }).click();

  await expect(page.locator('.watermarked')).toHaveCSS('position', 'relative');
  await expect.poll(() => page.locator('.watermarked').evaluate((element) => getComputedStyle(element, '::after').content)).toContain('APORAVIZ GIFT');
  await page.getByRole('button', { name: 'ทดลองจ่ายสำเร็จ' }).click();
  await expect(page.getByRole('heading', { name: 'ของขวัญพร้อมส่งแล้ว' })).toBeVisible();

  await page.goto('/gifts/gift-demo');
  await page.getByRole('button', { name: 'เปิดของขวัญ' }).click();
  await expect(page.getByRole('heading', { name: 'สุขสันต์วันเกิด' })).toBeVisible();
  await page.locator('section.story').click();
  await expect(page.getByAltText('ความทรงจำที่ 1')).toBeVisible();
  await page.locator('section.story').click();
  await expect(page.getByRole('heading', { name: 'ขอให้มีความสุขมาก ๆ' })).toBeVisible();
});
