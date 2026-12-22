import { describe, it, expect } from 'vitest';
import { translations, type Language, type TranslationKey } from './translations';

const EXPECTED_LOCALES: Language[] = ['en', 'nl', 'es', 'zh', 'hi', 'ar', 'fr', 'de', 'pt', 'it'];
const PLACEHOLDER_KEYS: { key: TranslationKey; placeholder: string }[] = [
    { key: 'foundCity', placeholder: '{city}' },
    { key: 'skippedTarget', placeholder: '{city}' },
    { key: 'unlocksAt', placeholder: '{score}' },
];

describe('translations', () => {
    it('contains all 10 expected locales with exact key parity and non-empty strings', () => {
        const actualLocales = Object.keys(translations).sort();
        expect(actualLocales).toEqual([...EXPECTED_LOCALES].sort());

        const enKeys = Object.keys(translations.en).sort();
        for (const locale of EXPECTED_LOCALES) {
            const table = translations[locale];
            expect(Object.keys(table).sort()).toEqual(enKeys);
            for (const value of Object.values(table)) {
                expect(typeof value).toBe('string');
                expect(value.trim().length).toBeGreaterThan(0);
            }
        }
    });

    it('preserves required interpolation placeholders in every locale', () => {
        for (const locale of EXPECTED_LOCALES) {
            for (const { key, placeholder } of PLACEHOLDER_KEYS) {
                expect(translations[locale][key]).toContain(placeholder);
            }
        }
    });
});
