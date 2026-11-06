import { coverageConfigDefaults, defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.{test,spec}.{js,ts,tsx}'],
    globals: true,
    coverage: {
      provider: 'v8',
      // lcov writes coverage/lcov.info for the Coveralls upload in CI.
      reporter: ['text-summary', 'lcov'],
      // Measure the service source only, not build output such as a local
      // storybook-static/.
      include: ['src/**'],
      // Setting exclude replaces Vitest's defaults, so keep them.
      exclude: [
        ...coverageConfigDefaults.exclude,
        '**/*.stories.tsx',
        'src/storybook/**',
        '**/*.test.*',
        'dist/**'
      ]
    }
  }
})
