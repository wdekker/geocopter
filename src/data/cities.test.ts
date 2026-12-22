import { describe, it, expect } from 'vitest';
import { REGIONS, loadRegionCities } from './cities';

describe('regions registry and lazy loader', () => {
    it('defines all 7 expected regions with valid bounds and positive scales', () => {
        const ids = REGIONS.map((r) => r.id);
        expect(ids).toEqual(['world', 'europe', 'asia', 'africa', 'americas', 'oceania', 'netherlands']);
        expect(new Set(ids).size).toBe(ids.length);

        for (const region of REGIONS) {
            const [north, south] = region.bounds;
            expect(north).toBeGreaterThan(south);
            expect(region.proximityScale).toBeGreaterThan(0);
        }
    });

    it('loads netherlands cities and caches the returned promise', async () => {
        const firstPromise = loadRegionCities('netherlands');
        const secondPromise = loadRegionCities('netherlands');
        expect(secondPromise).toBe(firstPromise);

        const nlCities = await firstPromise;
        expect(nlCities.length).toBeGreaterThan(100);
        expect(nlCities.some((c) => c.name === 'Amsterdam')).toBe(true);
    });

    it('aggregates the 5 global regions in world while excluding netherlands', async () => {
        const [world, europe, asia, africa, americas, oceania, nl] = await Promise.all([
            loadRegionCities('world'),
            loadRegionCities('europe'),
            loadRegionCities('asia'),
            loadRegionCities('africa'),
            loadRegionCities('americas'),
            loadRegionCities('oceania'),
            loadRegionCities('netherlands'),
        ]);

        const expectedCount = europe.length + asia.length + africa.length + americas.length + oceania.length;
        expect(world.length).toBe(expectedCount);
        expect(world.length).toBeGreaterThan(nl.length);
        // Fine-grained Dutch towns must stay excluded from the World dataset
        expect(world.some((c) => c.name === 'Appingedam')).toBe(false);
    });
});
