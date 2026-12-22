import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        include: ['src/**/*.test.ts'],
        coverage: {
            provider: 'v8',
            reporter: ['text', 'lcov'],
            include: ['src/utils/**/*.ts', 'src/data/unlockables.ts', 'src/data/cities.ts', 'src/i18n/translations.ts'],
            exclude: ['src/**/*.test.ts'],
            thresholds: {
                lines: 85,
                functions: 85,
                branches: 80,
                statements: 85,
            },
        },
    },
});
