import { expect, test } from '@playwright/test';

test('mobil misafir sıraya video ekler ve oda sahibinin ayarlarını görür', async ({ page, browser }) => {
  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  try {
    const guest = await mobile.newPage();
    await page.goto('/');
    await page.getByRole('button', { name: 'Örnek odayı dene' }).click();
    await expect(page.locator('#room-role')).toHaveText('Oda sahibi');
    const invite = page.url();
    await guest.goto(invite);
    await guest.locator('#katil input[name=name]').fill('Deniz');
    await guest.getByRole('button', { name: 'Odaya gir' }).click();
    await expect(page.locator('#guest-count')).toHaveText('2 kişi');

    await guest.getByRole('link', { name: 'Sıra', exact: true }).click();
    await guest.locator('#queue-form input').fill(new URL('/demo/ayni-kare.mp4', invite).href);
    await guest.locator('#queue-form').getByRole('button', { name: 'Sıraya ekle' }).click();
    await expect(guest.locator('#queue-note')).toHaveText('Video sıraya eklendi.');
    await expect(page.locator('#queue-count')).toHaveText('1');
    expect(await guest.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await expect(guest.locator('#queue-items button')).toHaveCount(0);
    await page.locator('#video-queue summary').click();
    await page.getByRole('button', { name: 'ayni-kare.mp4 videosunu oynatıcıya al' }).click();
    await expect(guest.locator('#playing-title')).toHaveText('ayni-kare.mp4');
    await expect(guest.locator('#queue-count')).toHaveText('0');

    await page.getByRole('button', { name: 'Film ve dizi', exact: true }).click();
    const result = guest.locator('.catalog-result').filter({ has: guest.getByRole('heading', { name: 'Sintel', exact: true }) });
    await result.getByRole('button', { name: 'Sıraya ekle' }).click();
    await expect(guest.locator('#queue-items')).toContainText('Sintel');

    await page.getByRole('button', { name: 'Katılımı duraklat' }).click();
    await expect(guest.locator('#room-details')).toContainText('Katılım duraklatıldı');
    await guest.reload();
    await expect(guest.locator('#room-role')).toHaveText('Katılımcı');
    await page.getByRole('button', { name: 'Deniz kişisini yönet' }).click();
    await page.getByRole('button', { name: 'Yazılı etkileşimi duraklat' }).click();
    await expect(guest.locator('#chat-muted')).toBeVisible();
    await expect(guest.getByRole('textbox', { name: 'Mesaj' })).toBeDisabled();
    await expect(result.getByRole('button', { name: 'Sıraya ekle' })).toHaveCount(0);

    await page.getByRole('button', { name: 'Deniz kişisini yönet' }).click();
    await page.getByRole('button', { name: 'Yazılı etkileşimi geri aç' }).click();
    await expect(guest.getByRole('textbox', { name: 'Mesaj' })).toBeEnabled();
    await page.getByRole('button', { name: 'Deniz kişisini yönet' }).click();
    await page.getByRole('button', { name: 'Odadan çıkar' }).click();
    await expect(guest.locator('#katil .error')).toHaveText('Oda sahibi seni bu odadan çıkardı.');
    await expect(page.locator('#guest-count')).toHaveText('1 kişi');
  } finally {
    await mobile.close();
  }
});
