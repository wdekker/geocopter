import type { City } from '../data/types';

// Calculates the great-circle distance between two coordinates in kilometers (Haversine formula).
export function getDistanceInKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371; // Radius of the earth in km
    const dLat = deg2rad(lat2 - lat1);
    const dLon = deg2rad(lon2 - lon1);
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(deg2rad(lat1)) * Math.cos(deg2rad(lat2)) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
}

function deg2rad(deg: number): number {
    return deg * (Math.PI / 180);
}

function rad2deg(rad: number): number {
    return rad * (180 / Math.PI);
}

// Calculates the initial bearing (forward azimuth) between two points in degrees [0, 360)
export function getBearing(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const phi1 = deg2rad(lat1);
    const phi2 = deg2rad(lat2);
    const lam1 = deg2rad(lon1);
    const lam2 = deg2rad(lon2);

    const y = Math.sin(lam2 - lam1) * Math.cos(phi2);
    const x = Math.cos(phi1) * Math.sin(phi2) -
        Math.sin(phi1) * Math.cos(phi2) * Math.cos(lam2 - lam1);
    const theta = Math.atan2(y, x);
    return (rad2deg(theta) + 360) % 360;
}

// Normalizes a longitude so it lies within [-180, +180] of refLng (antimeridian-safe)
export function normalizeLngToReference(lng: number, refLng: number): number {
    let normalized = lng;
    while (normalized - refLng > 180) normalized -= 360;
    while (normalized - refLng < -180) normalized += 360;
    return normalized;
}

// Ray-casting algorithm to determine if a point is inside a polygon
export function isPointInPolygon(lat: number, lng: number, polygon: [number, number][]): boolean {
    let isInside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
        const xi = polygon[i][0];
        const yi = normalizeLngToReference(polygon[i][1], lng);
        const xj = polygon[j][0];
        const yj = normalizeLngToReference(polygon[j][1], lng);

        const intersect = ((yi > lng) !== (yj > lng)) &&
            (lat < (xj - xi) * (lng - yi) / (yj - yi) + xi);

        if (intersect) isInside = !isInside;
    }
    return isInside;
}

interface ClosestSegmentPoint {
    distanceKm: number;
    projLat: number;
    projLng: number;
}

// Shortest distance from point p to segment v-w (planar projection + Haversine distance)
function closestPointOnSegment(
    px: number,
    py: number,
    vx: number,
    vyRaw: number,
    wx: number,
    wyRaw: number,
): ClosestSegmentPoint {
    const vy = normalizeLngToReference(vyRaw, py);
    const wy = normalizeLngToReference(wyRaw, py);
    const l2 = dist2(vx, vy, wx, wy);
    if (l2 === 0) {
        return {
            distanceKm: getDistanceInKm(px, py, vx, vy),
            projLat: vx,
            projLng: vy,
        };
    }

    let t = ((px - vx) * (wx - vx) + (py - vy) * (wy - vy)) / l2;
    t = Math.max(0, Math.min(1, t));

    const projLat = vx + t * (wx - vx);
    const projLng = vy + t * (wy - vy);
    return {
        distanceKm: getDistanceInKm(px, py, projLat, projLng),
        projLat,
        projLng,
    };
}

function getLineSegments(lineInput: [number, number][] | [number, number][][]): [number, number][][] {
    if (lineInput.length === 0) return [];
    const isMultiLine = Array.isArray(lineInput[0]?.[0]);
    return isMultiLine
        ? (lineInput as [number, number][][])
        : [lineInput as [number, number][]];
}

// Check each segment of a polyline to see if the point is within the threshold distance
export function isPointNearLineSegments(
    lat: number,
    lng: number,
    lineInput: [number, number][] | [number, number][][],
    thresholdKm: number,
): boolean {
    if (!lineInput || lineInput.length === 0) return false;

    const lines = getLineSegments(lineInput);
    for (const line of lines) {
        for (let i = 0; i < line.length - 1; i++) {
            const { distanceKm } = closestPointOnSegment(
                lat,
                lng,
                line[i][0],
                line[i][1],
                line[i + 1][0],
                line[i + 1][1],
            );
            if (distanceKm <= thresholdKm) {
                return true;
            }
        }
    }
    return false;
}

export interface NearestPointResult {
    distanceKm: number;
    nearestLat: number;
    nearestLng: number;
    inside: boolean;
}

// Finds the closest point on a City target (point, polygon area, or polyline/multiline).
export function getNearestPointOnCity(
    lat: number,
    lng: number,
    target: Pick<City, 'lat' | 'lng' | 'area' | 'line'>,
): NearestPointResult {
    if (target.area && target.area.length >= 3) {
        if (isPointInPolygon(lat, lng, target.area)) {
            return { distanceKm: 0, nearestLat: lat, nearestLng: lng, inside: true };
        }

        let best: ClosestSegmentPoint | null = null;
        const poly = target.area;
        for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
            const candidate = closestPointOnSegment(lat, lng, poly[j][0], poly[j][1], poly[i][0], poly[i][1]);
            if (best === null || candidate.distanceKm < best.distanceKm) {
                best = candidate;
            }
        }

        if (best) {
            return {
                distanceKm: best.distanceKm,
                nearestLat: best.projLat,
                nearestLng: best.projLng,
                inside: false,
            };
        }
    } else if (target.line && target.line.length > 0) {
        let best: ClosestSegmentPoint | null = null;
        const lines = getLineSegments(target.line);
        for (const line of lines) {
            for (let i = 0; i < line.length - 1; i++) {
                const candidate = closestPointOnSegment(
                    lat,
                    lng,
                    line[i][0],
                    line[i][1],
                    line[i + 1][0],
                    line[i + 1][1],
                );
                if (best === null || candidate.distanceKm < best.distanceKm) {
                    best = candidate;
                }
            }
        }

        if (best) {
            return {
                distanceKm: best.distanceKm,
                nearestLat: best.projLat,
                nearestLng: best.projLng,
                inside: false,
            };
        }
    }

    return {
        distanceKm: getDistanceInKm(lat, lng, target.lat, target.lng),
        nearestLat: target.lat,
        nearestLng: target.lng,
        inside: false,
    };
}

function dist2(vx: number, vy: number, wx: number, wy: number): number {
    return (vx - wx) * (vx - wx) + (vy - wy) * (vy - wy);
}
