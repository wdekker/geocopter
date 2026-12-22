import { describe, it, expect } from 'vitest';
import type { City } from '../data/types';
import {
    sanitizeCategories,
    getTargetKey,
    pickNextTarget,
    normalizeLineForDisplay,
    evaluateTargetHit,
} from './targetSelection';

const SAMPLE_CITIES: City[] = [
    { name: 'San Jose', country: 'USA', lat: 37.3382, lng: -121.8863 },
    { name: 'San Jose', country: 'Costa Rica', lat: 9.9281, lng: -84.0907 },
    {
        name: 'Danube',
        country: 'Multiple',
        lat: 45.2,
        lng: 20.0,
        type: 'river',
        line: [
            [48.0, 10.0],
            [45.0, 29.0],
        ],
    },
];

describe('targetSelection utilities', () => {
    describe('sanitizeCategories', () => {
        it('removes obsolete categories and deduplicates valid ones', () => {
            expect(sanitizeCategories(['city', 'bay', 'peninsula', 'river', 'city'])).toEqual(['city', 'river']);
        });

        it('falls back to ["city"] for invalid or empty input', () => {
            expect(sanitizeCategories(null)).toEqual(['city']);
            expect(sanitizeCategories([])).toEqual(['city']);
            expect(sanitizeCategories(['bay', 'unknown'])).toEqual(['city']);
        });
    });

    describe('getTargetKey', () => {
        it('disambiguates identical names across countries', () => {
            expect(getTargetKey(SAMPLE_CITIES[0])).not.toBe(getTargetKey(SAMPLE_CITIES[1]));
        });
    });

    describe('pickNextTarget', () => {
        it('returns null for empty city list', () => {
            expect(pickNextTarget([], ['city'], '')).toBeNull();
        });

        it('filters by active categories and falls back when none match', () => {
            const river = pickNextTarget(SAMPLE_CITIES, ['river'], '', () => 0);
            expect(river?.name).toBe('Danube');

            const fallback = pickNextTarget(SAMPLE_CITIES, ['desert'], '', () => 0);
            expect(fallback?.name).toBe('San Jose');
        });

        it('avoids repeating the exact same key while allowing same-name cities in different countries', () => {
            const seq = [0, 0.5]; // First picks USA (index 0), retry picks Costa Rica (index 1)
            let idx = 0;
            const rng = () => seq[Math.min(idx++, seq.length - 1)];

            const next = pickNextTarget(SAMPLE_CITIES, ['city'], getTargetKey(SAMPLE_CITIES[0]), rng);
            expect(next?.country).toBe('Costa Rica');
        });

        it('terminates cleanly when only one target exists', () => {
            const single = [SAMPLE_CITIES[0]];
            expect(pickNextTarget(single, ['city'], getTargetKey(SAMPLE_CITIES[0]))).toBe(SAMPLE_CITIES[0]);
        });
    });

    describe('normalizeLineForDisplay', () => {
        it('normalizes both flat and nested polylines relative to refLng', () => {
            const flat = normalizeLineForDisplay(
                [
                    [-10, -170],
                    [-10, -160],
                ],
                195,
            );
            expect(flat).toEqual([
                [-10, 190],
                [-10, 200],
            ]);

            const multi = normalizeLineForDisplay(
                [
                    [
                        [-10, -170],
                        [-10, -160],
                    ],
                ],
                195,
            );
            expect(multi).toEqual([
                [
                    [-10, 190],
                    [-10, 200],
                ],
            ]);
        });
    });

    describe('evaluateTargetHit', () => {
        it('evaluates hits for point, polygon, and line targets', () => {
            const point: City = { name: 'Test', country: 'X', lat: 0, lng: 0 };
            expect(evaluateTargetHit([0.1, 0], point, 50)).toBe(true);
            expect(evaluateTargetHit([1, 0], point, 50)).toBe(false);

            const poly: City = {
                name: 'Lake',
                country: 'X',
                lat: 0,
                lng: 0,
                type: 'lake',
                area: [
                    [-1, -1],
                    [1, -1],
                    [1, 1],
                    [-1, 1],
                ],
            };
            expect(evaluateTargetHit([0, 0], poly, 50)).toBe(true);
            expect(evaluateTargetHit([2, 0], poly, 50)).toBe(false);

            const river: City = {
                name: 'River',
                country: 'X',
                lat: 0,
                lng: 0,
                type: 'river',
                line: [
                    [0, 0],
                    [0, 5],
                ],
            };
            expect(evaluateTargetHit([0.1, 4], river, 50)).toBe(true);
            expect(evaluateTargetHit([1, 4], river, 50)).toBe(false);
        });
    });
});
