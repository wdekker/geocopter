import React, { useEffect, useRef, useState } from 'react';
import { useMap, useMapEvents } from 'react-leaflet';
import type { LeafletMouseEvent } from 'leaflet';
import { useControls } from '../hooks/useControls';
import type { Aircraft } from '../data/unlockables';

// Equivalent to 0.05 deg/frame at 60 Hz, now frame-rate independent (degrees per second)
const BASE_SPEED_DEG_PER_SEC = 3.0;

interface HelicopterProps {
    initialPosition: [number, number];
    onPositionChange: (pos: [number, number]) => void;
    bounds: [number, number, number, number]; // [north, south, east, west]
    speedScale: number;
    wrapLongitude?: boolean;
    aircraft: Aircraft;
}

export const Helicopter: React.FC<HelicopterProps> = ({
    initialPosition,
    onPositionChange,
    bounds,
    speedScale,
    wrapLongitude = false,
    aircraft,
}) => {
    const map = useMap();
    const keysRef = useControls();

    const posRef = useRef<[number, number]>(initialPosition);
    const pointerActiveRef = useRef(false);
    const targetDestinationRef = useRef<[number, number] | null>(null);
    const scaleXRef = useRef(1);
    const rotationRef = useRef(0);
    const onPositionChangeRef = useRef(onPositionChange);

    const [scaleX, setScaleX] = useState<number>(1); // 1 = facing left, -1 = facing right
    const [rotation, setRotation] = useState<number>(0);

    useEffect(() => {
        onPositionChangeRef.current = onPositionChange;
    }, [onPositionChange]);

    // Listen for map clicks and drags (works for mouse input)
    useMapEvents({
        mousedown(e: LeafletMouseEvent) {
            pointerActiveRef.current = true;
            targetDestinationRef.current = [e.latlng.lat, e.latlng.lng];
        },
        mousemove(e: LeafletMouseEvent) {
            if (pointerActiveRef.current) {
                targetDestinationRef.current = [e.latlng.lat, e.latlng.lng];
            }
        },
        mouseup() {
            pointerActiveRef.current = false;
            targetDestinationRef.current = null;
        },
        mouseout() {
            pointerActiveRef.current = false;
            targetDestinationRef.current = null;
        },
    });

    // Native touch override (Leaflet sometimes swallows touchmove for panning)
    useEffect(() => {
        const container = map.getContainer();

        const handleTouchStart = (e: TouchEvent) => {
            if (e.touches.length > 0) {
                pointerActiveRef.current = true;
                const touch = e.touches[0];
                const latlng = map.mouseEventToLatLng(touch as unknown as MouseEvent);
                targetDestinationRef.current = [latlng.lat, latlng.lng];
            }
        };

        const handleTouchMove = (e: TouchEvent) => {
            if (pointerActiveRef.current && e.touches.length > 0) {
                const touch = e.touches[0];
                const latlng = map.mouseEventToLatLng(touch as unknown as MouseEvent);
                targetDestinationRef.current = [latlng.lat, latlng.lng];
            }
        };

        const handleTouchEnd = () => {
            pointerActiveRef.current = false;
            targetDestinationRef.current = null;
        };

        // Use capture phase to intercept before Leaflet's drag handlers stop propagation
        container.addEventListener('touchstart', handleTouchStart, { passive: true, capture: true });
        container.addEventListener('touchmove', handleTouchMove, { passive: true, capture: true });
        container.addEventListener('touchend', handleTouchEnd, { passive: true, capture: true });
        container.addEventListener('touchcancel', handleTouchEnd, { capture: true });

        return () => {
            container.removeEventListener('touchstart', handleTouchStart, { capture: true });
            container.removeEventListener('touchmove', handleTouchMove, { capture: true });
            container.removeEventListener('touchend', handleTouchEnd, { capture: true });
            container.removeEventListener('touchcancel', handleTouchEnd, { capture: true });
        };
    }, [map]);

    useEffect(() => {
        let animationFrameId: number;
        let lastTime: number | null = null;

        const gameLoop = (now: number) => {
            const dt = lastTime === null ? 1 / 60 : Math.min((now - lastTime) / 1000, 0.05);
            lastTime = now;

            const step = BASE_SPEED_DEG_PER_SEC * speedScale * dt;
            const keys = keysRef.current;

            let newLat = posRef.current[0];
            let newLng = posRef.current[1];
            let moved = false;
            let curScaleX = scaleXRef.current;
            let curRot = 0;

            const kbLat = (keys.w || keys.ArrowUp ? 1 : 0) - (keys.s || keys.ArrowDown ? 1 : 0);
            const kbLng = (keys.d || keys.ArrowRight ? 1 : 0) - (keys.a || keys.ArrowLeft ? 1 : 0);

            // 1. Keyboard Movement overrides Pointer Movement
            if (kbLat !== 0 || kbLng !== 0) {
                targetDestinationRef.current = null;
                const len = Math.hypot(kbLat, kbLng);
                newLat += (kbLat / len) * step;
                newLng += (kbLng / len) * step;
                moved = true;

                if (kbLng < 0) curScaleX = 1;
                else if (kbLng > 0) curScaleX = -1;

                if (kbLat > 0) curRot = 15; // pitch nose up towards North
                else if (kbLat < 0) curRot = -15; // pitch nose down towards South
            }
            // 2. Pointer Movement (Fly towards destination)
            else if (targetDestinationRef.current) {
                const [targetLat, targetLng] = targetDestinationRef.current;
                const dLat = targetLat - newLat;
                const dLng = targetLng - newLng;
                const distance = Math.hypot(dLat, dLng);

                if (distance > step) {
                    newLat += (dLat / distance) * step;
                    newLng += (dLng / distance) * step;
                    moved = true;

                    if (dLng > 0) curScaleX = -1; // Moving East
                    else if (dLng < 0) curScaleX = 1; // Moving West

                    if (dLat > 0) curRot = 15; // Moving North
                    else if (dLat < 0) curRot = -15; // Moving South
                } else {
                    newLat = targetLat;
                    newLng = targetLng;
                    targetDestinationRef.current = null;
                    moved = true;
                }
            }

            if (moved) {
                // Clamp to boundaries [north, south, east, west]
                const [northEdge, southEdge, eastEdge, westEdge] = bounds;

                if (newLat > northEdge) newLat = northEdge;
                if (newLat < southEdge) newLat = southEdge;

                if (wrapLongitude) {
                    // Endless horizontal flying: wrap around the antimeridian
                    if (newLng > 180) {
                        newLng -= 360;
                        if (targetDestinationRef.current) {
                            targetDestinationRef.current = [
                                targetDestinationRef.current[0],
                                targetDestinationRef.current[1] - 360,
                            ];
                        }
                    } else if (newLng < -180) {
                        newLng += 360;
                        if (targetDestinationRef.current) {
                            targetDestinationRef.current = [
                                targetDestinationRef.current[0],
                                targetDestinationRef.current[1] + 360,
                            ];
                        }
                    }
                } else {
                    if (newLng > eastEdge) newLng = eastEdge;
                    if (newLng < westEdge) newLng = westEdge;
                }

                const newPos: [number, number] = [newLat, newLng];
                posRef.current = newPos;
                map.panTo(newPos, { animate: false });
                onPositionChangeRef.current(newPos);
            }

            const nextScaleX = moved ? curScaleX : scaleXRef.current;
            const nextRot = moved ? curRot : 0;

            if (nextScaleX !== scaleXRef.current) {
                scaleXRef.current = nextScaleX;
                setScaleX(nextScaleX);
            }
            if (nextRot !== rotationRef.current) {
                rotationRef.current = nextRot;
                setRotation(nextRot);
            }

            animationFrameId = requestAnimationFrame(gameLoop);
        };

        animationFrameId = requestAnimationFrame(gameLoop);

        return () => cancelAnimationFrame(animationFrameId);
    }, [map, keysRef, bounds, speedScale, wrapLongitude]);

    return (
        <div style={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: `translate(-50%, -50%)`,
            zIndex: 1000,
            pointerEvents: 'none',
        }}>
            <div style={{ animation: 'hoverAnim 2s infinite ease-in-out' }}>
                <div style={{
                    fontSize: '48px',
                    transform: `scaleX(${scaleX * aircraft.baseScale}) rotate(${aircraft.baseRotation + (rotation * aircraft.baseScale)}deg)`,
                    transition: 'transform 0.1s ease-out',
                    textShadow: '2px 2px 4px rgba(0,0,0,0.5)',
                }}>
                    {aircraft.sprite}
                </div>
            </div>
            <style>
                {`
                @keyframes hoverAnim {
                    0% { transform: translateY(0px); }
                    50% { transform: translateY(-8px); }
                    100% { transform: translateY(0px); }
                }
                `}
            </style>
        </div>
    );
};
