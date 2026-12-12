import { expect, test } from '@playwright/test';

test('masaüstü oda sahibi ve mobil katılımcı örnek videoyu birlikte izler', async ({ page, browser }) => {
  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  try {
    const participant = await mobile.newPage();
    await page.goto('/');
    await page.getByRole('button', { name: 'Örnek odayı dene' }).click();
    await expect(page.locator('#room-title')).toHaveText('Birlikte izleme demosu');
    await expect(page.locator('#room-role')).toHaveText('Oda sahibi');
    await participant.goto(page.url());
    await expect(participant.locator('#olustur')).toBeHidden();
    await participant.locator('#katil input[name=name]').fill('Deniz');
    await participant.getByRole('button', { name: 'Odaya gir' }).click();
    await expect(page.locator('#guest-count')).toHaveText('2 kişi');
    expect(await participant.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

    await page.getByRole('button', { name: 'Oynat', exact: true }).click();
    await participant.waitForFunction(() => {
      const video = document.querySelector('#player video');
      return video && !video.paused && video.currentTime > 0.15;
    });
    await page.getByRole('button', { name: 'Duraklat', exact: true }).click();
    await participant.waitForFunction(() => document.querySelector('#player video').paused);
    await page.getByRole('slider', { name: 'Oynatma konumu' }).fill('8');
    await participant.waitForFunction(() => Math.abs(document.querySelector('#player video').currentTime - 8) < 0.3);
    await page.getByRole('slider', { name: 'Oynatma konumu' }).fill('8.4');
    await participant.waitForFunction(() => Math.abs(document.querySelector('#player video').currentTime - 8.4) < 0.13);

    await participant.getByRole('textbox', { name: 'Mesaj' }).fill('Oynatma eşitlendi.');
    await participant.getByRole('button', { name: 'Gönder' }).click();
    await expect(page.getByRole('log')).toContainText('Oynatma eşitlendi.');
    await page.reload();
    await expect(page.locator('#room-role')).toHaveText('Oda sahibi');
    await expect(page.getByRole('log')).toContainText('Oynatma eşitlendi.');
    await expect(page.locator('#guest-count')).toHaveText('2 kişi');
    await page.getByRole('button', { name: 'Odadan çık' }).click();
    await expect(participant.locator('#room-role')).toHaveText('Oda sahibi');
  } finally {
    await mobile.close();
  }
});
