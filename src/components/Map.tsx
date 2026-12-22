import React, { useState, useEffect, useCallback, useRef } from 'react';
import { MapContainer, TileLayer, Marker, Polygon, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Helicopter } from './Helicopter';
import { REGIONS, loadRegionCities, type RegionMeta, type City } from '../data/cities';
import {
    getBearing,
    getNearestPointOnCity,
    normalizeLngToReference,
} from '../utils/distance';
import { HUD } from './HUD';
import { StartScreen } from './StartScreen';
import { GameOverScreen } from './GameOverScreen';
import { UNLOCKABLE_AIRCRAFT, type Aircraft } from '../data/unlockables';
import { useAudio, type SoundType } from '../hooks/useAudio';
import { useHighScores } from '../hooks/useHighScores';
import { useTranslation } from '../contexts/LanguageContext';

const MAX_GAME_TIME_SECONDS = 120; // 2 minutes
const BASE_COLLISION_THRESHOLD_KM = 50; // Increased from 30km to 50km for a more forgiving hitbox
const BASE_VISIBILITY_THRESHOLD_KM = 300; // 300km base visibility
const BASE_MEDIUM_SIGNAL_THRESHOLD_KM = 800;

const MAP_URL_NORMAL = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
const MAP_URL_HARDCORE = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";

const VALID_CATEGORIES = new Set([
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

const targetIcon = L.divIcon({
    className: 'target-icon',
    html: `<div style="
    width: 24px; 
    height: 24px; 
    background-color: #ff3333; 
    border-radius: 50%;
    border: 2px solid white;
    animation: pulse 1s infinite;
    position: absolute;
    box-shadow: 0 0 10px rgba(255,0,0,0.8);
  "></div>`,
    iconSize: [24, 24],
    iconAnchor: [12, 12], // Anchors exactly into the center of the 24x24 box
});

// A small component simply to update the Map's center dynamically when Region changes
const MapCenterUpdater: React.FC<{ center: [number, number]; zoom: number }> = ({ center, zoom }) => {
    const map = useMap();
    useEffect(() => {
        map.setView(center, zoom, { animate: false });
    }, [center, zoom, map]);
    return null;
};

type GameState = 'MENU' | 'PLAYING' | 'GAME_OVER';

function getTargetKey(city: City): string {
    return `${city.name}|${city.country}|${city.type || 'city'}`;
}

function normalizeLineForDisplay(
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

export const GameMap: React.FC = () => {
    const { preloadSound, playSound, stopSound } = useAudio();
    const { t } = useTranslation();
    const { saveScore, getBestScore, getTotalHighScore } = useHighScores();
    const [gameState, setGameState] = useState<GameState>('MENU');
    const [activeRegion, setActiveRegion] = useState<RegionMeta>(REGIONS[0]);
    const [helicopterPos, setHelicopterPos] = useState<[number, number]>(activeRegion.center);
    const [activeAircraft, setActiveAircraft] = useState<Aircraft>(UNLOCKABLE_AIRCRAFT[0]);
    const [isLoadingRegion, setIsLoadingRegion] = useState(false);

    // Game stats
    const [score, setScore] = useState(0);
    const [isNewHighScore, setIsNewHighScore] = useState(false);
    const [timeRemaining, setTimeRemaining] = useState(MAX_GAME_TIME_SECONDS);
    const [currentTarget, setCurrentTarget] = useState<City | null>(null);
    const [message, setMessage] = useState('');

    // Mechanics
    const [hardcoreMode, setHardcoreModeState] = useState<boolean>(() => {
        try {
            return window.localStorage.getItem('geocopter_hardcore') === 'true';
        } catch {
            /* ignore localStorage errors */
        }
        return false;
    });

    const setHardcoreMode = (mode: boolean) => {
        setHardcoreModeState(mode);
        try {
            window.localStorage.setItem('geocopter_hardcore', String(mode));
        } catch {
            /* ignore localStorage errors */
        }
    };

    const [categories, setCategoriesState] = useState<string[]>(() => {
        try {
            const saved = window.localStorage.getItem('geocopter_categories');
            if (saved) {
                const parsed: unknown = JSON.parse(saved);
                if (Array.isArray(parsed)) {
                    const filtered = parsed.filter(
                        (cat): cat is string => typeof cat === 'string' && VALID_CATEGORIES.has(cat),
                    );
                    if (filtered.length > 0) return filtered;
                }
            }
        } catch {
            /* ignore localStorage errors */
        }
        return ['city'];
    });

    const setCategories = (cats: string[]) => {
        setCategoriesState(cats);
        try {
            window.localStorage.setItem('geocopter_categories', JSON.stringify(cats));
        } catch {
            /* ignore localStorage errors */
        }
    };

    // Refs for stable timers, event-driven collisions, and cleanup
    const lastTargetKeyRef = useRef<string>('');
    const regionCitiesRef = useRef<City[]>([]);
    const scoreRef = useRef(0);
    const currentTargetRef = useRef<City | null>(currentTarget);
    const activeRegionRef = useRef<RegionMeta>(activeRegion);
    const hardcoreModeRef = useRef(hardcoreMode);
    const activeAircraftRef = useRef<Aircraft>(activeAircraft);
    const saveScoreRef = useRef(saveScore);
    const categoriesRef = useRef(categories);
    const tRef = useRef(t);
    const messageTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        currentTargetRef.current = currentTarget;
    }, [currentTarget]);
    useEffect(() => {
        activeRegionRef.current = activeRegion;
    }, [activeRegion]);
    useEffect(() => {
        hardcoreModeRef.current = hardcoreMode;
    }, [hardcoreMode]);
    useEffect(() => {
        activeAircraftRef.current = activeAircraft;
    }, [activeAircraft]);
    useEffect(() => {
        saveScoreRef.current = saveScore;
    }, [saveScore]);
    useEffect(() => {
        categoriesRef.current = categories;
    }, [categories]);
    useEffect(() => {
        tRef.current = t;
    }, [t]);

    const clearMessageTimeout = useCallback(() => {
        if (messageTimeoutRef.current !== null) {
            clearTimeout(messageTimeoutRef.current);
            messageTimeoutRef.current = null;
        }
    }, []);

    useEffect(() => {
        return () => clearMessageTimeout();
    }, [clearMessageTimeout]);

    const assignNewTarget = useCallback((cities: City[], activeCategories: string[]) => {
        let availableCities = cities.filter(c => activeCategories.includes(c.type || 'city'));
        if (availableCities.length === 0) availableCities = cities; // Failsafe

        let newTarget = availableCities[Math.floor(Math.random() * availableCities.length)];

        // Avoid picking the exact same target twice in a row (disambiguated by name + country + type)
        let attempts = 0;
        while (getTargetKey(newTarget) === lastTargetKeyRef.current && availableCities.length > 1 && attempts < 10) {
            newTarget = availableCities[Math.floor(Math.random() * availableCities.length)];
            attempts++;
        }

        lastTargetKeyRef.current = getTargetKey(newTarget);
        currentTargetRef.current = newTarget;
        setCurrentTarget(newTarget);
    }, []);

    const startGame = async (region: RegionMeta, hardcore: boolean, activeCategories: string[]) => {
        if (isLoadingRegion) return;

        // Lazily initialize audio elements on the user gesture before awaiting region chunks
        preloadSound('start');
        preloadSound('success');
        preloadSound('finish');
        preloadSound(activeAircraft.soundId as SoundType);

        setIsLoadingRegion(true);
        let cities: City[];
        try {
            cities = await loadRegionCities(region.id);
        } catch (err) {
            console.error(`Failed to load region "${region.id}"`, err);
            return;
        } finally {
            setIsLoadingRegion(false);
        }

        clearMessageTimeout();
        regionCitiesRef.current = cities;
        activeRegionRef.current = region;
        hardcoreModeRef.current = hardcore;
        categoriesRef.current = activeCategories;
        scoreRef.current = 0;

        setActiveRegion(region);
        setHardcoreMode(hardcore);
        setCategories(activeCategories);
        setHelicopterPos(region.center);
        setScore(0);
        setIsNewHighScore(false);
        setTimeRemaining(MAX_GAME_TIME_SECONDS);
        assignNewTarget(cities, activeCategories);
        setMessage('');
        setGameState('PLAYING');
        playSound('start');
        playSound(activeAircraft.soundId as SoundType);
    };

    const handleQuitGame = () => {
        clearMessageTimeout();
        stopSound(activeAircraft.soundId as SoundType);
        stopSound('chopper'); // failsafe for legacy
        setMessage('');
        setGameState('MENU');
    };

    // Single stable 1s countdown interval per playing session
    useEffect(() => {
        if (gameState !== 'PLAYING') return;

        let remaining = MAX_GAME_TIME_SECONDS;
        const interval = setInterval(() => {
            remaining -= 1;
            if (remaining <= 0) {
                clearInterval(interval);
                setTimeRemaining(0);
                setGameState('GAME_OVER');
                stopSound(activeAircraftRef.current.soundId as SoundType);

                const newHighScoreAchieved = saveScoreRef.current(
                    activeRegionRef.current.id,
                    hardcoreModeRef.current,
                    scoreRef.current,
                );
                setIsNewHighScore(newHighScoreAchieved);
                playSound('finish');
            } else {
                setTimeRemaining(remaining);
            }
        }, 1000);

        return () => clearInterval(interval);
    }, [gameState, playSound, stopSound]);

    // Event-driven collision handling invoked by Helicopter's rAF loop
    const handleHelicopterMove = useCallback((newPos: [number, number]) => {
        setHelicopterPos(newPos);

        const target = currentTargetRef.current;
        if (!target) return;

        const region = activeRegionRef.current;
        const collisionThresh = BASE_COLLISION_THRESHOLD_KM * region.proximityScale;
        const nearest = getNearestPointOnCity(newPos[0], newPos[1], target);

        const hit = target.area
            ? nearest.inside
            : target.line
                ? nearest.distanceKm <= collisionThresh
                : nearest.distanceKm < collisionThresh;

        if (hit) {
            playSound('success');
            scoreRef.current += hardcoreModeRef.current ? 200 : 100;
            setScore(scoreRef.current);
            setMessage(tRef.current('foundCity', { city: target.name }));

            clearMessageTimeout();
            messageTimeoutRef.current = setTimeout(() => {
                setMessage('');
                messageTimeoutRef.current = null;
            }, 2500);

            assignNewTarget(regionCitiesRef.current, categoriesRef.current);
        }
    }, [assignNewTarget, clearMessageTimeout, playSound]);

    // Derived proximity metrics computed against the nearest point on the target geometry
    let bearing = 0;
    let showTarget = false;
    let signalStrength = 'Weak';

    if (gameState === 'PLAYING' && currentTarget) {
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
    const displayTargetLine = currentTarget?.line
        ? normalizeLineForDisplay(currentTarget.line, refLng)
        : undefined;

    return (
        <div
            style={{ height: '100vh', width: '100vw', position: 'relative', touchAction: 'none' }}
        >
            {gameState === 'MENU' && (
                <StartScreen
                    onStart={startGame}
                    activeRegion={activeRegion}
                    setActiveRegion={setActiveRegion}
                    hardcoreMode={hardcoreMode}
                    setHardcoreMode={setHardcoreMode}
                    categories={categories}
                    setCategories={setCategories}
                    highScore={getBestScore(activeRegion.id, hardcoreMode)}
                    totalCareerScore={getTotalHighScore()}
                    activeAircraft={activeAircraft}
                    setActiveAircraft={setActiveAircraft}
                    isLoadingRegion={isLoadingRegion}
                />
            )}

            {gameState === 'GAME_OVER' && (
                <GameOverScreen
                    score={score}
                    bestScore={getBestScore(activeRegion.id, hardcoreMode)}
                    isNewHighScore={isNewHighScore}
                    onPlayAgain={() => setGameState('MENU')}
                />
            )}

            {gameState === 'PLAYING' && currentTarget && (
                <HUD
                    score={score}
                    timeRemaining={timeRemaining}
                    targetCity={currentTarget.name}
                    targetState={currentTarget.state}
                    targetCountry={currentTarget.country}
                    targetType={currentTarget.type}
                    message={message}
                    hardcoreMode={hardcoreMode}
                    signalStrength={signalStrength}
                    bearing={bearing}
                    onQuit={handleQuitGame}
                />
            )}

            <MapContainer
                center={helicopterPos}
                zoom={activeRegion.zoom}
                scrollWheelZoom={false}
                doubleClickZoom={false}
                touchZoom={false}
                dragging={false}
                keyboard={false}
                zoomControl={false}
                style={{ height: '100%', width: '100%' }}
            >
                <MapCenterUpdater center={activeRegion.center} zoom={activeRegion.zoom} />

                <TileLayer
                    attribution='&copy; OpenStreetMap contributors & CartoDB'
                    url={hardcoreMode ? MAP_URL_HARDCORE : MAP_URL_NORMAL}
                />

                {showTarget && gameState === 'PLAYING' && currentTarget && (
                    <>
                        {displayTargetArea ? (
                            <Polygon
                                positions={displayTargetArea}
                                pathOptions={{ color: 'red', fillColor: 'red', fillOpacity: 0.2, weight: 2 }}
                            />
                        ) : displayTargetLine ? (
                            <Polyline
                                positions={displayTargetLine}
                                pathOptions={{ color: 'red', weight: 4 }}
                            />
                        ) : displayTargetPos ? (
                            <Marker position={displayTargetPos} icon={targetIcon} />
                        ) : null}
                    </>
                )}

                {gameState === 'PLAYING' && (
                    <Helicopter
                        initialPosition={activeRegion.center}
                        onPositionChange={handleHelicopterMove}
                        bounds={activeRegion.bounds}
                        speedScale={activeRegion.proximityScale}
                        wrapLongitude={activeRegion.id === 'world'}
                        aircraft={activeAircraft}
                    />
                )}
            </MapContainer>
        </div>
    );
};
