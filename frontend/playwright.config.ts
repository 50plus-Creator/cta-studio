import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  timeout: 60000,
  workers: 1,
  use: {
    baseURL: 'http://localhost:5180',
    channel: 'chrome',
    headless: true,
    viewport: { width: 1600, height: 1000 },
    // These regression specs use English labels. Fresh user profiles default to Korean.
    storageState: {
      cookies: [],
      origins: [{ origin: 'http://localhost:5180', localStorage: [{ name: 'cta-studio:ui-language', value: 'en' }] }],
    },
  },
})
