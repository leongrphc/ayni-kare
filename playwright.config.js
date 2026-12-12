import { defineConfig } from '@playwright/test';

const port = Number(process.env.TEST_PORT ?? 4317);
const baseURL = 'http://127.0.0.1:' + port;

export default defineConfig({
  testDir: './test/browser',
  timeout: 35_000,
  use: {
    baseURL,
    trace: 'retain-on-failure',
    launchOptions: {
      executablePath: process.env.BROWSER_PATH || undefined,
      args: [
        '--autoplay-policy=no-user-gesture-required',
        '--use-fake-ui-for-media-stream',
        '--use-fake-device-for-media-stream',
        '--auto-select-tab-capture-source-by-title=Ayni Kare Media Fixture',
      ],
    },
  },
  webServer: {
    command: 'node server.js',
    url: baseURL + '/healthz',
    env: { ...process.env, PORT: String(port), ROOM_DB: ':memory:' },
    reuseExistingServer: false,
  },
});
