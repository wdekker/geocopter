import { useState, useCallback, useRef, useEffect } from 'react';
import type { City, RegionMeta } from '../data/types';
import { getBearing, getNearestPointOnCity, normalizeLngToReference } from '../utils/distance';
import { evaluateTargetHit, getTargetKey, normalizeLineForDisplay, pickNextTarget } from '../utils/targetSelection';

const BASE_COLLISION_THRESHOLD_KM = 50;
const BASE_VISIBILITY_THRESHOLD_KM = 300;
const BASE_MEDIUM_SIGNAL_THRESHOLD_KM = 800;

interface UseTargetTrackingOptions {
    initialPosition: [number, number];
    activeRegion: RegionMeta;
    isPlaying: boolean;
    onTargetFound: (target: City) => void;
    regionCitiesRef: React.MutableRefObject<City[]>;
    categoriesRef: React.MutableRefObject<string[]>;
    activeRegionRef: React.MutableRefObject<RegionMeta>;
}

export function useTargetTracking({
    initialPosition,
    activeRegion,
    isPlaying,
    onTargetFound,
    regionCitiesRef,
    categoriesRef,
    activeRegionRef,
}: UseTargetTrackingOptions) {
    const [helicopterPos, setHelicopterPos] = useState<[number, number]>(initialPosition);
    const [currentTarget, setCurrentTarget] = useState<City | null>(null);

    const lastTargetKeyRef = useRef('');
    const currentTargetRef = useRef<City | null>(currentTarget);
    const onTargetFoundRef = useRef(onTargetFound);

    useEffect(() => {
        currentTargetRef.current = currentTarget;
    }, [currentTarget]);
    useEffect(() => {
        onTargetFoundRef.current = onTargetFound;
    }, [onTargetFound]);

    const assignNewTarget = useCallback((cities: City[], activeCategories: string[]) => {
        const next = pickNextTarget(cities, activeCategories, lastTargetKeyRef.current);
        if (!next) return;

        lastTargetKeyRef.current = getTargetKey(next);
        currentTargetRef.current = next;
        setCurrentTarget(next);
    }, []);

    const resetPosition = useCallback((pos: [number, number]) => {
        setHelicopterPos(pos);
    }, []);

    const handleHelicopterMove = useCallback(
        (newPos: [number, number]) => {
            setHelicopterPos(newPos);

            const target = currentTargetRef.current;
            if (!target) return;

            const collisionThresh = BASE_COLLISION_THRESHOLD_KM * activeRegionRef.current.proximityScale;
            if (evaluateTargetHit(newPos, target, collisionThresh)) {
                onTargetFoundRef.current(target);
                assignNewTarget(regionCitiesRef.current, categoriesRef.current);
            }
        },
        [activeRegionRef, assignNewTarget, categoriesRef, regionCitiesRef],
    );

    // Derived proximity metrics computed against the nearest point on the target geometry
    let bearing = 0;
    let showTarget = false;
    let signalStrength = 'Weak';

    if (isPlaying && currentTarget) {
        const nearest = getNearestPointOnCity(helicopterPos[0], helicopterPos[1], currentTarget);
        bearing = getBearing(helicopterPos[0], helicopterPos[1], nearest.nearestLat, nearest.nearestLng);

        const visibilityThresh = BASE_VISIBILITY_THRESHOLD_KM * activeRegion.proximityScale;
        const mediumThresh = BASE_MEDIUM_SIGNAL_THRESHOLD_KM * activeRegion.proximityScale;

        showTarget = nearest.distanceKm < visibilityThresh;
        if (nearest.distanceKm < visibilityThresh) {
            signalStrength = 'Strong';
        } else if (nearest.distanceKm < mediumThresh) {
            signalStrength = 'Medium';
        }
    }

    // Normalize overlay longitudes relative to helicopter so antimeridian targets render on the active map copy
    const refLng = helicopterPos[1];
    const displayTargetPos: [number, number] | undefined = currentTarget
        ? [currentTarget.lat, normalizeLngToReference(currentTarget.lng, refLng)]
        : undefined;
    const displayTargetArea = currentTarget?.area
        ? currentTarget.area.map(([lat, lng]) => [lat, normalizeLngToReference(lng, refLng)] as [number, number])
        : undefined;
    const displayTargetLine = currentTarget?.line ? normalizeLineForDisplay(currentTarget.line, refLng) : undefined;

    return {
        helicopterPos,
        currentTarget,
        bearing,
        showTarget,
        signalStrength,
        displayTargetPos,
        displayTargetArea,
        displayTargetLine,
        assignNewTarget,
        resetPosition,
        handleHelicopterMove,
    };
}
