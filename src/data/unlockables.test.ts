import { describe, it, expect } from 'vitest';
import { getNewlyUnlockedAircraft, getUnlockedAircraftById, UNLOCKABLE_AIRCRAFT } from './unlockables';

describe('unlockables helpers', () => {
    describe('getNewlyUnlockedAircraft', () => {
        it('returns aircraft whose requiredScore falls in (previous, new]', () => {
            expect(getNewlyUnlockedAircraft(0, 999)).toEqual([]);
            expect(getNewlyUnlockedAircraft(500, 1000).map((a) => a.id)).toEqual(['light_aircraft']);
            expect(getNewlyUnlockedAircraft(900, 5500).map((a) => a.id)).toEqual([
                'light_aircraft',
                'commercial_jet',
                'ufo',
            ]);
        });

        it('returns empty array when score does not increase', () => {
            expect(getNewlyUnlockedAircraft(3000, 3000)).toEqual([]);
            expect(getNewlyUnlockedAircraft(5000, 1000)).toEqual([]);
        });
    });

    describe('getUnlockedAircraftById', () => {
        it('returns matching aircraft when unlocked', () => {
            expect(getUnlockedAircraftById('commercial_jet', 3500).id).toBe('commercial_jet');
        });

        it('falls back to classic_heli when locked, unknown, or null', () => {
            expect(getUnlockedAircraftById('commercial_jet', 2000).id).toBe(UNLOCKABLE_AIRCRAFT[0].id);
            expect(getUnlockedAircraftById('nonexistent', 50000).id).toBe(UNLOCKABLE_AIRCRAFT[0].id);
            expect(getUnlockedAircraftById(null, 50000).id).toBe(UNLOCKABLE_AIRCRAFT[0].id);
        });
    });
});
