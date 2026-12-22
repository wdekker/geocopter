import { describe, it, expect } from 'vitest';
import {
    getContextKey,
    parseHighScores,
    recordHighScore,
    calculateTotalHighScore,
} from './highScores';

describe('highScores utilities', () => {
    describe('getContextKey', () => {
        it('formats normal and hardcore composite keys', () => {
            expect(getContextKey('europe', false)).toBe('europe_normal');
            expect(getContextKey('world', true)).toBe('world_hardcore');
        });
    });

    describe('parseHighScores', () => {
        it('returns empty object for null or invalid JSON', () => {
            expect(parseHighScores(null)).toEqual({});
            expect(parseHighScores('{broken')).toEqual({});
            expect(parseHighScores('[1,2,3]')).toEqual({});
        });

        it('keeps only finite non-negative numbers', () => {
            const raw = JSON.stringify({
                europe_normal: 1200,
                bad_str: '500',
                neg: -10,
                world_hardcore: 2400,
            });
            expect(parseHighScores(raw)).toEqual({
                europe_normal: 1200,
                world_hardcore: 2400,
            });
        });
    });

    describe('recordHighScore', () => {
        it('updates scores immutably when score exceeds current best', () => {
            const initial = { europe_normal: 500 };
            const res = recordHighScore(initial, 'europe', false, 800);
            expect(res.isNewHighScore).toBe(true);
            expect(res.updated).toEqual({ europe_normal: 800 });
            expect(initial.europe_normal).toBe(500);
        });

        it('does not update when score is lower than or equal to current best', () => {
            const initial = { europe_normal: 500 };
            const equal = recordHighScore(initial, 'europe', false, 500);
            expect(equal.isNewHighScore).toBe(false);
            expect(equal.updated).toBe(initial);

            const lower = recordHighScore(initial, 'europe', false, 300);
            expect(lower.isNewHighScore).toBe(false);
            expect(lower.updated).toBe(initial);
        });
    });

    describe('calculateTotalHighScore', () => {
        it('sums all context high scores', () => {
            expect(calculateTotalHighScore({})).toBe(0);
            expect(calculateTotalHighScore({ europe_normal: 500, world_hardcore: 1200 })).toBe(1700);
        });
    });
});
