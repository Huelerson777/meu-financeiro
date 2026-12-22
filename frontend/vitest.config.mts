import { defineConfig } from 'vitest/config';
import path from 'path';

// Mesmo fuso de quem usa o app (e do Playwright), inclusive no CI, que roda em UTC.
process.env.TZ = 'America/Sao_Paulo';

export default defineConfig({
  resolve: { alias: { '@': path.resolve(import.meta.dirname) } },
  test: { environment: 'node', include: ['**/*.test.ts'], exclude: ['node_modules', '.next'] },
});
