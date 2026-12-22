import type { Region, RegionMeta, RegionId, City } from './types';

export type { Region, RegionMeta, RegionId, City };

export const REGIONS: RegionMeta[] = [
    {
        id: 'world',
        name: 'The World',
        center: [0, 0],
        zoom: 4,
        bounds: [85.0, -85.0, 180.0, -180.0],
        proximityScale: 3.0,
    },
    {
        id: 'europe',
        name: 'Europe',
        center: [52.3676, 4.9041],
        zoom: 6,
        bounds: [73.0, 34.0, 50.0, -25.0],
        proximityScale: 1.0,
    },
    {
        id: 'asia',
        name: 'Asia',
        center: [34.0, 100.0],
        zoom: 5,
        bounds: [81.0, -11.0, 180.0, 25.0],
        proximityScale: 1.5,
    },
    {
        id: 'africa',
        name: 'Africa',
        center: [8.0, 20.0],
        zoom: 5,
        bounds: [38.0, -36.0, 60.0, -26.0],
        proximityScale: 1.5,
    },
    {
        id: 'americas',
        name: 'The Americas',
        center: [10.0, -90.0],
        zoom: 4,
        bounds: [84.0, -56.0, -30.0, -170.0],
        proximityScale: 2.0,
    },
    {
        id: 'oceania',
        name: 'Oceania',
        center: [-25.0, 135.0],
        zoom: 5,
        bounds: [15.0, -50.0, 220.0, 110.0],
        proximityScale: 1.5,
    },
    {
        id: 'netherlands',
        name: 'The Netherlands',
        center: [52.1, 5.3],
        zoom: 9,
        bounds: [53.6, 50.7, 7.3, 3.2],
        proximityScale: 0.1,
    },
];

const GLOBAL_REGION_IDS: Exclude<RegionId, 'world' | 'netherlands'>[] = [
    'europe',
    'asia',
    'africa',
    'americas',
    'oceania',
];

const regionCitiesCache = new Map<RegionId, Promise<City[]>>();

export function loadRegionCities(regionId: RegionId): Promise<City[]> {
    const cached = regionCitiesCache.get(regionId);
    if (cached) return cached;

    let loader: Promise<City[]>;
    switch (regionId) {
        case 'netherlands':
            loader = import('./regions/netherlands').then((m) => m.nlCities);
            break;
        case 'europe':
            loader = import('./regions/europe').then((m) => m.europeCities);
            break;
        case 'asia':
            loader = import('./regions/asia').then((m) => m.asiaCities);
            break;
        case 'africa':
            loader = import('./regions/africa').then((m) => m.africaCities);
            break;
        case 'americas':
            loader = import('./regions/americas').then((m) => m.americasCities);
            break;
        case 'oceania':
            loader = import('./regions/oceania').then((m) => m.oceaniaCities);
            break;
        case 'world':
            loader = Promise.all(GLOBAL_REGION_IDS.map(loadRegionCities)).then((lists) => lists.flat());
            break;
    }

    // Evict failed promises so subsequent attempts can retry
    loader.catch(() => {
        regionCitiesCache.delete(regionId);
    });

    regionCitiesCache.set(regionId, loader);
    return loader;
}
