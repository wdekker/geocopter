import { describe, it, expect } from 'vitest';
import {
    getDistanceInKm,
    getBearing,
    normalizeLngToReference,
    isPointInPolygon,
    isPointNearLineSegments,
    getNearestPointOnCity,
} from './distance';

const BORA_BORA_AREA: [number, number][] = [
    [-16.4734, -151.7636],
    [-16.4873, -151.7432],
    [-16.4925, -151.7502],
    [-16.4871, -151.7598],
    [-16.4948, -151.7616],
    [-16.5191, -151.7324],
    [-16.5358, -151.748],
    [-16.5453, -151.7345],
    [-16.5331, -151.7343],
    [-16.5291, -151.7195],
    [-16.5257, -151.7253],
    [-16.4902, -151.7242],
    [-16.4902, -151.7137],
    [-16.4789, -151.7228],
    [-16.4732, -151.744],
    [-16.4636, -151.7439],
    [-16.4734, -151.7636],
];

describe('distance utilities', () => {
    describe('getDistanceInKm', () => {
        it('returns 0 for identical points', () => {
            expect(getDistanceInKm(52.3676, 4.9041, 52.3676, 4.9041)).toBeCloseTo(0, 6);
        });

        it('computes Amsterdam to Paris distance accurately', () => {
            const km = getDistanceInKm(52.3676, 4.9041, 48.8566, 2.3522);
            expect(km).toBeGreaterThan(425);
            expect(km).toBeLessThan(435);
        });

        it('handles antimeridian-equivalent longitudes', () => {
            expect(getDistanceInKm(-13.8314, 188.2305, -13.8314, -171.7695)).toBeLessThan(0.01);
        });
    });

    describe('getBearing', () => {
        it('returns cardinal bearings accurately', () => {
            expect(getBearing(0, 0, 10, 0)).toBeCloseTo(0, 1);
            expect(getBearing(0, 0, 0, 10)).toBeCloseTo(90, 1);
            expect(getBearing(10, 0, 0, 0)).toBeCloseTo(180, 1);
            expect(getBearing(0, 10, 0, 0)).toBeCloseTo(270, 1);
        });
    });

    describe('normalizeLngToReference', () => {
        it('shifts negative Pacific longitudes into the Oceania [110, 220] frame', () => {
            expect(normalizeLngToReference(-151.7415, 208.26)).toBeCloseTo(208.2585, 4);
        });

        it('keeps already-close longitudes unchanged', () => {
            expect(normalizeLngToReference(4.9, 5.3)).toBeCloseTo(4.9, 6);
        });

        it('shifts large positive longitudes west of -180', () => {
            expect(normalizeLngToReference(179, -179)).toBeCloseTo(-181, 4);
        });
    });

    describe('isPointInPolygon', () => {
        const square: [number, number][] = [
            [45, 5],
            [55, 5],
            [55, 15],
            [45, 15],
        ];

        it('detects inside and outside points', () => {
            expect(isPointInPolygon(50, 10, square)).toBe(true);
            expect(isPointInPolygon(50, 20, square)).toBe(false);
        });

        it('detects Bora Bora in both native and antimeridian-shifted frames', () => {
            expect(isPointInPolygon(-16.5004, -151.7415, BORA_BORA_AREA)).toBe(true);
            expect(isPointInPolygon(-16.5004, 208.2585, BORA_BORA_AREA)).toBe(true);
        });
    });

    describe('isPointNearLineSegments', () => {
        it('returns false for empty line input', () => {
            expect(isPointNearLineSegments(0, 0, [], 50)).toBe(false);
        });

        it('handles flat LineString segments', () => {
            const line: [number, number][] = [
                [0, 0],
                [0, 2],
            ];
            expect(isPointNearLineSegments(0.1, 1.0, line, 20)).toBe(true);
            expect(isPointNearLineSegments(1.0, 1.0, line, 20)).toBe(false);
        });

        it('handles MultiLineString segments including antimeridian crossings', () => {
            const multi: [number, number][][] = [
                [
                    [0, 0],
                    [0, 1],
                ],
                [
                    [-10, -179],
                    [-10, -175],
                ],
            ];
            expect(isPointNearLineSegments(-10, 182, multi, 20)).toBe(true);
            expect(isPointNearLineSegments(-15, 182, multi, 20)).toBe(false);
        });
    });

    describe('getNearestPointOnCity', () => {
        it('returns distance to centroid for point targets', () => {
            const res = getNearestPointOnCity(0, 0, { lat: 0, lng: 1 });
            expect(res.inside).toBe(false);
            expect(res.nearestLat).toBe(0);
            expect(res.nearestLng).toBe(1);
            expect(res.distanceKm).toBeGreaterThan(110);
            expect(res.distanceKm).toBeLessThan(112);
        });

        it('returns 0 and inside=true inside a polygon, and nearest edge distance outside', () => {
            const bigPoly: [number, number][] = [
                [45, 5],
                [55, 5],
                [55, 15],
                [45, 15],
            ];
            const inside = getNearestPointOnCity(50, 10, { lat: 50, lng: 10, area: bigPoly });
            expect(inside).toEqual({ distanceKm: 0, nearestLat: 50, nearestLng: 10, inside: true });

            const outside = getNearestPointOnCity(50, 4.9, { lat: 50, lng: 10, area: bigPoly });
            expect(outside.inside).toBe(false);
            expect(outside.nearestLng).toBeCloseTo(5, 4);
            expect(outside.distanceKm).toBeLessThan(10);
        });

        it('returns distance to nearest segment endpoint on multi-line targets', () => {
            const res = getNearestPointOnCity(10.05, 14.5, {
                lat: 0,
                lng: 0,
                line: [
                    [
                        [0, 0],
                        [0, 5],
                    ],
                    [
                        [10, 10],
                        [10, 15],
                    ],
                ],
            });
            expect(res.inside).toBe(false);
            expect(res.nearestLat).toBeCloseTo(10, 4);
            expect(res.nearestLng).toBeCloseTo(14.5, 4);
            expect(res.distanceKm).toBeLessThan(10);
        });

        it('falls back to centroid when line segments have fewer than 2 points', () => {
            const res = getNearestPointOnCity(0, 0, { lat: 0, lng: 1, line: [[0, 1]] });
            expect(res.nearestLat).toBe(0);
            expect(res.nearestLng).toBe(1);
            expect(res.distanceKm).toBeGreaterThan(110);
        });

        it('handles zero-length segments and multi-wrap longitudes cleanly', () => {
            expect(normalizeLngToReference(-540, 0)).toBeCloseTo(-180, 4);
            expect(normalizeLngToReference(540, 0)).toBeCloseTo(180, 4);
            expect(
                isPointNearLineSegments(
                    0,
                    0,
                    [
                        [0, 0],
                        [0, 0],
                    ],
                    1,
                ),
            ).toBe(true);
        });
    });
});
