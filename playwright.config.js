// Pruebas de punta a punta (E2E): un Chrome real recorre la app como lo haría una persona.
// Se corren con `pnpm test:e2e`. Las pruebas rápidas de lógica siguen en `pnpm test`.
import { defineConfig, devices } from '@playwright/test';

// Puerto propio para no chocar con `pnpm dev` (3000)
const PORT = Number(process.env.E2E_PORT || 3100);
const URL_BASE = `http://127.0.0.1:${PORT}`;

export default defineConfig({
  // Fuera de test/ a propósito: `node --test` ejecuta todo lo que haya dentro de carpetas test
  testDir: 'e2e',
  testMatch: '**/*.spec.js',
  outputDir: 'e2e/.resultados',

  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI
    ? [['list'], ['html', { open: 'never', outputFolder: 'e2e/.informe' }]]
    : [['list']],

  use: {
    baseURL: URL_BASE,
    viewport: { width: 1366, height: 768 },
    locale: 'es-CO',
    // La app respeta «reducir movimiento»: sin animaciones, las pruebas no esperan a nadie
    reducedMotion: 'reduce',
    trace: 'retain-on-failure',
    // En este equipo se puede usar el Chrome instalado: E2E_CHANNEL=chrome pnpm test:e2e
    channel: process.env.E2E_CHANNEL || undefined
  },

  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 768 } } }],

  webServer: {
    command: 'node src/server.js',
    url: `${URL_BASE}/api/health`,
    // Nunca se reutiliza un servidor que ya esté corriendo: podría tener la clave real de ConvertAPI
    reuseExistingServer: false,
    timeout: 30_000,
    env: {
      PORT: String(PORT),
      // Clave vacía: ningún PDF sale hacia ConvertAPI. Las pruebas de PDF interceptan /api/pdf en el navegador
      CONVERT_API_SECRET: ''
    }
  }
});
