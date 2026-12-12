import { expect, test } from '@playwright/test';

test('geç katılan misafir oynatma konumuna gelir ve video bittiğinde sıradaki açılır', async ({ page, browser }) => {
  const guestContext = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  try {
    const guest = await guestContext.newPage();
    await page.goto('/');
    await page.getByRole('button', { name: 'Örnek odayı dene' }).click();
    await page.getByRole('slider', { name: 'Oynatma konumu' }).fill('5');
    await page.getByRole('button', { name: 'Oynat', exact: true }).click();
    const queueUrl = new URL('/demo/ayni-kare.mp4?surum=sonraki', page.url()).href;
    await page.locator('#video-queue summary').click();
    await page.locator('#queue-form input').fill(queueUrl);
    await page.locator('#queue-form button').click();
    await expect(page.locator('#queue-count')).toHaveText('1');

    await guest.goto(page.url());
    await guest.locator('#katil input[name=name]').fill('Deniz');
    await guest.getByRole('button', { name: 'Odaya gir' }).click();
    const snapshot = () => {
      const video = document.querySelector('#player video');
      return video && !video.paused ? video.currentTime : -1;
    };
    await expect.poll(async () => {
      const viewer = await guest.evaluate(snapshot);
      const owner = await page.evaluate(snapshot);
      return viewer >= 5 && Math.abs(viewer - owner) < 0.45;
    }).toBe(true);

    await page.getByRole('slider', { name: 'Oynatma konumu' }).fill('17.5');
    await expect(page.getByRole('button', { name: 'Baştan oynat', exact: true })).toBeVisible();
    await expect(guest.locator('#playback-finished-status')).toContainText('Video bitti.');
    await expect(guest.getByRole('button', { name: 'Sıradakini oynat' })).toBeHidden();
    await page.getByRole('button', { name: 'Sıradakini oynat' }).click();
    await expect(guest.locator('#playback-finished')).toBeHidden();
    await expect(guest.locator('#queue-count')).toHaveText('0');
    await guest.waitForFunction(() => {
      const video = document.querySelector('#player video');
      return video?.currentSrc.includes('surum=sonraki') && !video.paused && video.currentTime > 0.1 && video.currentTime < 4;
    });
  } finally {
    await guestContext.close();
  }
});
