import { defineConfig } from 'eslint/config';
import next from 'eslint-config-next/core-web-vitals';

export default defineConfig([
  ...next,
  {
    ignores: ['.next/', 'out/', 'node_modules/', 'playwright-report/', 'test-results/'],
  },
]);
