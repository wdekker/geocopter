import type { City } from '../data/types';
import { getNearestPointOnCity, normalizeLngToReference } from './distance';

export const VALID_CATEGORIES = new Set([
    'city',
    'river',
    'lake',
    'sea',
    'mountain',
    'island',
    'national_park',
    'canal',
    'desert',
]);

export function sanitizeCategories(raw: unknown): string[] {
    if (!Array.isArray(raw)) return ['city'];
    const filtered = Array.from(
        new Set(raw.filter((cat): cat is string => typeof cat === 'string' && VALID_CATEGORIES.has(cat))),
    );
    return filtered.length > 0 ? filtered : ['city'];
}

export function getTargetKey(city: City): string {
    return `${city.name}|${city.country}|${city.type || 'city'}`;
}

export function pickNextTarget(
    cities: City[],
    activeCategories: string[],
    lastTargetKey: string,
    rng: () => number = Math.random,
): City | null {
    if (cities.length === 0) return null;

    let availableCities = cities.filter(c => activeCategories.includes(c.type || 'city'));
    if (availableCities.length === 0) availableCities = cities;

    let newTarget = availableCities[Math.floor(rng() * availableCities.length)];
    let attempts = 0;
    while (getTargetKey(newTarget) === lastTargetKey && availableCities.length > 1 && attempts < 10) {
        newTarget = availableCities[Math.floor(rng() * availableCities.length)];
        attempts++;
    }

    return newTarget;
}

export function normalizeLineForDisplay(
    line: [number, number][] | [number, number][][],
    refLng: number,
): [number, number][] | [number, number][][] {
    if (line.length === 0) return line;
    const isMultiLine = Array.isArray(line[0]?.[0]);
    if (isMultiLine) {
        return (line as [number, number][][]).map(segment =>
            segment.map(([lat, lng]) => [lat, normalizeLngToReference(lng, refLng)] as [number, number]),
        );
    }
    return (line as [number, number][]).map(
        ([lat, lng]) => [lat, normalizeLngToReference(lng, refLng)] as [number, number],
    );
}

export function evaluateTargetHit(
    pos: [number, number],
    target: City,
    collisionThresholdKm: number,
): boolean {
    const nearest = getNearestPointOnCity(pos[0], pos[1], target);
    if (target.area) return nearest.inside;
    if (target.line) return nearest.distanceKm <= collisionThresholdKm;
    return nearest.distanceKm < collisionThresholdKm;
}
