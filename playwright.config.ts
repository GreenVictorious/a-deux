import { defineConfig, devices } from '@playwright/test';

/** Les parcours tournent sur l'application compilée et un vrai Supabase local (npm run local). */
export default defineConfig({
  testDir: 'tests/e2e', timeout: 25_000, expect: { timeout: 8_000 }, workers: 3, fullyParallel: true, forbidOnly: !!process.env.CI, reporter: [['list']],
  use: { baseURL: 'http://127.0.0.1:4173', locale: 'fr-FR', timezoneId: 'Europe/Paris', trace: 'off', actionTimeout: 8_000, contextOptions: { reducedMotion: 'reduce' } },
  webServer: { command: 'npx vite build && npx vite preview', url: 'http://127.0.0.1:4173', reuseExistingServer: !process.env.CI, timeout: 60_000 },
  projects: [
    { name: 'parcours', testMatch: /parcours|fichiers/, use: { ...devices['Pixel 7'] } },
    // Même base que les parcours : ils passent l'un après l'autre.
    { name: 'bureau', testMatch: /ordinateur/, dependencies: ['parcours'], use: { viewport: { width: 1440, height: 900 } } },
    { name: 'pixel', testMatch: /ecrans/, use: { ...devices['Pixel 7'] } },
    { name: '360', testMatch: /ecrans/, use: { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true } },
    { name: '390', testMatch: /ecrans/, use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
    { name: 'ordinateur', testMatch: /ecrans/, use: { viewport: { width: 1440, height: 900 } } },
    { name: 'portable', testMatch: /ecrans/, use: { viewport: { width: 1280, height: 720 } } },
    { name: 'grand-ecran', testMatch: /ecrans/, use: { viewport: { width: 1920, height: 1080 } } },
  ],
});
