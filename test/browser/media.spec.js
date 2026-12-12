import { expect, test } from '@playwright/test';

async function startCaptureFixture(context) {
  const fixture = await context.newPage();
  await fixture.setContent(
    '<title>Ayni Kare Media Fixture</title><button>Test sesini başlat</button>' +
    '<script>document.querySelector("button").addEventListener("click", () => {' +
    'const audio = new AudioContext(), oscillator = audio.createOscillator(), gain = audio.createGain();' +
    'gain.gain.value = 0.1; oscillator.connect(gain).connect(audio.destination); oscillator.start(); audio.resume();' +
    '});</script>',
  );
  await fixture.getByRole('button').click();
  return fixture;
}

function observeSocket() {
  Object.defineProperty(window, 'io', {
    configurable: true,
    set(factory) {
      Object.defineProperty(window, 'io', {
        configurable: true,
        value(...args) {
          const socket = factory(...args);
          window.testSocket = socket;
          return socket;
        },
      });
    },
  });
}

function observePeerRecovery() {
  window.recoveryPeers = [];
  window.recoveryOffers = 0;
  const BrowserPeer = RTCPeerConnection;
  window.RTCPeerConnection = class extends BrowserPeer {
    constructor(options) {
      super(options);
      window.recoveryPeers.push(this);
    }
    createOffer(options) {
      if (options?.iceRestart) window.recoveryOffers += 1;
      return super.createOffer(options);
    }
  };
}

async function interrupt(context, page) {
  await context.setOffline(true);
  await page.evaluate(() => window.testSocket.io.engine.close());
  await expect(page.locator('#room-connection')).toContainText('Bağlantı kesildi.');
  await context.setOffline(false);
}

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
    await startCaptureFixture(hostContext);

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
    await expect(receiver.locator('#screen-caption')).toContainText('Yayın sesi var.');
    await receiver.waitForFunction(() => document.querySelector('#screen-video').videoWidth > 0);
    await receiver.waitForFunction(audioArrived, 'screen');
    await page.getByRole('button', { name: 'Paylaşımı durdur' }).click();
    await expect(receiver.locator('#screen-video')).toBeHidden();
  } finally {
    await receiverContext.close();
  }
});

test('mobil izleyici yayına sonradan katılır, sesi açar ve bağlantı kesilince geri döner', async ({ page, browser }) => {
  const host = page.context();
  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  try {
    await host.addInitScript(observeSocket);
    await mobile.addInitScript(observeSocket);
    await host.addInitScript(observePeerRecovery);
    await mobile.addInitScript(observePeerRecovery);
    await mobile.addInitScript(() => {
      let allowScreenAudio = false;
      const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function playWithScreenPolicy() {
        if (this.id === 'screen-video' && !this.muted && !allowScreenAudio) {
          return Promise.reject(new DOMException('Test autoplay policy', 'NotAllowedError'));
        }
        return play.call(this);
      };
      document.addEventListener('click', (event) => {
        if (event.target.closest('#enable-screen-audio')) allowScreenAudio = true;
      }, { capture: true });
    });

    await startCaptureFixture(host);
    await page.goto('/');
    await page.getByRole('button', { name: 'Örnek odayı dene' }).click();
    await page.getByRole('button', { name: 'Ekran', exact: true }).click();
    await page.getByRole('button', { name: 'Ekranı paylaş' }).click();
    await expect(page.getByRole('button', { name: 'Paylaşımı durdur' })).toBeVisible();

    const receiver = await mobile.newPage();
    await receiver.goto(page.url());
    await receiver.locator('#katil input[name=name]').fill('Mobil izleyici');
    await receiver.getByRole('button', { name: 'Odaya gir' }).click();
    await expect(receiver.locator('#screen-caption')).toContainText('Yayın sesi var.');
    await expect(receiver.locator('#screen-status')).toBeHidden();
    const receiverVideo = receiver.locator('#screen-video');
    await expect(receiverVideo).toHaveJSProperty('muted', true);
    await receiver.getByRole('button', { name: 'Yayın sesini aç' }).click();
    await expect(receiverVideo).toHaveJSProperty('muted', false);
    await expect(receiver.getByRole('button', { name: 'Yayın sesini aç' })).toBeHidden();

    await receiver.evaluate(() => {
      const peer = window.recoveryPeers.find(({ connectionState }) => connectionState === 'connected');
      Object.defineProperty(peer, 'connectionState', { configurable: true, value: 'failed' });
      peer.dispatchEvent(new Event('connectionstatechange'));
      delete peer.connectionState;
    });
    await expect.poll(async () => (await page.evaluate(() => window.recoveryOffers)) +
      (await receiver.evaluate(() => window.recoveryOffers))).toBeGreaterThan(0);
    const diagnostics = () => window.recoveryPeers.map((peer) => ({
      state: peer.connectionState,
      ice: peer.iceConnectionState,
      signaling: peer.signalingState,
      received: peer.getReceivers().map(({ track }) => ({ kind: track.kind, muted: track.muted })),
    }));
    try {
      await expect(receiver.locator('#screen-status')).toBeHidden({ timeout: 14_000 });
    } catch (error) {
      throw new Error(JSON.stringify(await Promise.all([page.evaluate(diagnostics), receiver.evaluate(diagnostics)])), { cause: error });
    }

    const oldSocketId = await receiver.evaluate(() => window.testSocket.id);
    await interrupt(mobile, receiver);
    await expect(receiver.locator('#room-connection')).toBeHidden();
    await expect(receiver.locator('#room-role')).toHaveText('Katılımcı');
    await expect(receiver.locator('#screen-caption')).toContainText('Yayın sesi var.');
    await expect(receiver.locator('#screen-status')).toBeHidden();
    expect(await receiver.evaluate(() => window.testSocket.id)).not.toBe(oldSocketId);
    await expect(page.getByRole('button', { name: 'Paylaşımı durdur' })).toBeVisible();

    await interrupt(host, page);
    await expect(page.locator('#room-role')).toHaveText('Oda sahibi');
    await expect(page.locator('#room-notice')).toContainText('Odaya döndün.');
    await expect(page.getByRole('button', { name: 'Ekranı paylaş' })).toBeVisible();
    await expect(receiver.locator('#screen-status')).toHaveText('Henüz ekran paylaşan yok.');
  } finally {
    await mobile.close();
  }
});
