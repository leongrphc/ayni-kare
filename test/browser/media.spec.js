import { expect, test } from '@playwright/test';

test('kamera, mikrofon, ekran ve sekme sesi diğer tarayıcıya ulaşır', async ({ page, browser }) => {
  const hostContext = page.context();
  await hostContext.grantPermissions(['camera', 'microphone']);
  const receiverContext = await browser.newContext();
  try {
    await receiverContext.addInitScript(() => {
      window.testPeers = [];
      const BrowserConnection = RTCPeerConnection;
      window.RTCPeerConnection = class extends BrowserConnection {
        constructor(options) {
          super(options);
          window.testPeers.push(this);
        }
      };
    });
    const fixture = await hostContext.newPage();
    await fixture.setContent(
      '<title>Ayni Kare Media Fixture</title><button>Test sesini başlat</button>' +
      '<script>document.querySelector("button").addEventListener("click", () => {' +
      'const audio = new AudioContext(), oscillator = audio.createOscillator(), gain = audio.createGain();' +
      'gain.gain.value = 0.1; oscillator.connect(gain).connect(audio.destination); oscillator.start(); audio.resume();' +
      '});</script>',
    );
    await fixture.getByRole('button').click();

    await page.goto('/');
    await page.getByRole('button', { name: 'Örnek odayı dene' }).click();
    await expect(page.locator('#room-title')).toHaveText('Birlikte izleme demosu');
    const receiver = await receiverContext.newPage();
    await receiver.goto(page.url());
    await receiver.locator('#katil input[name=name]').fill('İzleyici');
    await receiver.getByRole('button', { name: 'Odaya gir' }).click();
    await expect(page.locator('#guest-count')).toHaveText('2 kişi');

    await page.getByRole('button', { name: 'Mikrofonu aç' }).click();
    await expect(page.getByRole('button', { name: 'Mikrofonu kapat' })).toBeVisible();
    await page.getByRole('button', { name: 'Kamerayı aç' }).click();
    await receiver.waitForFunction(() => [...document.querySelectorAll('#call-tiles figure:not([hidden]) video')]
      .some((video) => video.videoWidth > 0));
    const audioArrived = async (stream) => {
      const tracks = [...document.querySelectorAll(stream === 'screen' ? '#screen-video' : '#call-tiles audio')]
        .flatMap((media) => media.srcObject?.getAudioTracks().map(({ id }) => id) ?? []);
      for (const connection of window.testPeers) {
        for (const receiver of connection.getReceivers()) {
          if (!tracks.includes(receiver.track.id)) continue;
          const stats = await receiver.getStats();
          if ([...stats.values()].some((entry) => entry.type === 'inbound-rtp' && entry.bytesReceived > 1000)) return true;
        }
      }
      return false;
    };
    await receiver.waitForFunction(audioArrived, 'microphone');

    await page.getByRole('button', { name: 'Ekran', exact: true }).click();
    await page.getByRole('button', { name: 'Ekranı paylaş' }).click();
    await expect(page.getByRole('button', { name: 'Paylaşımı durdur' })).toBeVisible();
    await receiver.waitForFunction(() => document.querySelector('#screen-video').videoWidth > 0);
    await receiver.waitForFunction(audioArrived, 'screen');
    await page.getByRole('button', { name: 'Paylaşımı durdur' }).click();
    await expect(receiver.locator('#screen-video')).toBeHidden();
  } finally {
    await receiverContext.close();
  }
});
