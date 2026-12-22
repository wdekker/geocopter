import React, { useEffect, useState, useCallback, useRef } from 'react';
import { MapContainer, TileLayer, Marker, Polygon, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Helicopter } from './Helicopter';
import { HUD } from './HUD';
import { StartScreen } from './StartScreen';
import { GameOverScreen } from './GameOverScreen';
import { useGameSession } from '../hooks/useGameSession';
import { useTargetTracking } from '../hooks/useTargetTracking';
import { useTranslation } from '../contexts/LanguageContext';
import type { City, RegionMeta } from '../data/types';
import styles from './Map.module.css';

const MAP_CONFIG = {
    normal: {
        url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    },
    hardcore: {
        url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        attribution: 'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community',
    },
} as const;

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
    iconAnchor: [12, 12],
});

const MapCenterUpdater: React.FC<{ center: [number, number]; zoom: number }> = ({ center, zoom }) => {
    const map = useMap();
    useEffect(() => {
        map.setView(center, zoom, { animate: false });
    }, [center, zoom, map]);
    return null;
};

export const GameMap: React.FC = () => {
    const { t } = useTranslation();
    const [tileError, setTileError] = useState(false);

    const sessionStartRef = useRef<(region: RegionMeta, cities: City[], activeCategories: string[]) => void>(() => {});
    const onSessionStart = useCallback((region: RegionMeta, cities: City[], activeCategories: string[]) => {
        sessionStartRef.current(region, cities, activeCategories);
    }, []);

    const session = useGameSession({ onSessionStart });

    const tracking = useTargetTracking({
        initialPosition: session.activeRegion.center,
        activeRegion: session.activeRegion,
        isPlaying: session.gameState === 'PLAYING',
        onTargetFound: session.recordTargetFound,
        regionCitiesRef: session.regionCitiesRef,
        categoriesRef: session.categoriesRef,
        activeRegionRef: session.activeRegionRef,
    });

    useEffect(() => {
        sessionStartRef.current = (region, cities, activeCategories) => {
            setTileError(false);
            tracking.resetPosition(region.center);
            tracking.assignNewTarget(cities, activeCategories);
        };
    }, [tracking]);

    const tileMode = session.hardcoreMode ? 'hardcore' : 'normal';
    const tileLayerConfig = MAP_CONFIG[tileMode];

    const handleSetHardcoreMode = useCallback((mode: boolean) => {
        setTileError(false);
        session.setHardcoreMode(mode);
    }, [session]);

    const handleSetActiveRegion = useCallback((region: RegionMeta) => {
        setTileError(false);
        session.setActiveRegion(region);
    }, [session]);

    return (
        <div className={styles.container}>
            {session.gameState === 'MENU' && (
                <StartScreen
                    onStart={session.startGame}
                    activeRegion={session.activeRegion}
                    setActiveRegion={handleSetActiveRegion}
                    hardcoreMode={session.hardcoreMode}
                    setHardcoreMode={handleSetHardcoreMode}
                    categories={session.categories}
                    setCategories={session.setCategories}
                    highScore={session.getBestScore(session.activeRegion.id, session.hardcoreMode)}
                    totalCareerScore={session.getTotalHighScore()}
                    activeAircraft={session.activeAircraft}
                    setActiveAircraft={session.setActiveAircraft}
                    isLoadingRegion={session.isLoadingRegion}
                />
            )}

            {session.gameState === 'GAME_OVER' && (
                <GameOverScreen
                    score={session.score}
                    bestScore={session.getBestScore(session.activeRegion.id, session.hardcoreMode)}
                    isNewHighScore={session.isNewHighScore}
                    onPlayAgain={session.resetToMenu}
                />
            )}

            {session.gameState === 'PLAYING' && tracking.currentTarget && (
                <HUD
                    score={session.score}
                    timeRemaining={session.timeRemaining}
                    targetCity={tracking.currentTarget.name}
                    targetState={tracking.currentTarget.state}
                    targetCountry={tracking.currentTarget.country}
                    targetType={tracking.currentTarget.type}
                    message={session.message}
                    hardcoreMode={session.hardcoreMode}
                    signalStrength={tracking.signalStrength}
                    bearing={tracking.bearing}
                    onQuit={session.handleQuitGame}
                />
            )}

            {tileError && (
                <div className={styles.tileErrorBanner} role="status">
                    {t('tileLoadError')}
                </div>
            )}

            <MapContainer
                center={tracking.helicopterPos}
                zoom={session.activeRegion.zoom}
                scrollWheelZoom={false}
                doubleClickZoom={false}
                touchZoom={false}
                dragging={false}
                keyboard={false}
                zoomControl={false}
                className={styles.map}
            >
                <MapCenterUpdater center={session.activeRegion.center} zoom={session.activeRegion.zoom} />

                <TileLayer
                    key={tileMode}
                    attribution={tileLayerConfig.attribution}
                    url={tileLayerConfig.url}
                    eventHandlers={{
                        tileerror: () => setTileError(true),
                        tileload: () => setTileError(false),
                    }}
                />

                {tracking.showTarget && session.gameState === 'PLAYING' && tracking.currentTarget && (
                    <>
                        {tracking.displayTargetArea ? (
                            <Polygon
                                positions={tracking.displayTargetArea}
                                pathOptions={{ color: 'red', fillColor: 'red', fillOpacity: 0.2, weight: 2 }}
                            />
                        ) : tracking.displayTargetLine ? (
                            <Polyline
                                positions={tracking.displayTargetLine}
                                pathOptions={{ color: 'red', weight: 4 }}
                            />
                        ) : tracking.displayTargetPos ? (
                            <Marker position={tracking.displayTargetPos} icon={targetIcon} />
                        ) : null}
                    </>
                )}

                {session.gameState === 'PLAYING' && (
                    <Helicopter
                        initialPosition={session.activeRegion.center}
                        onPositionChange={tracking.handleHelicopterMove}
                        bounds={session.activeRegion.bounds}
                        speedScale={session.activeRegion.proximityScale}
                        wrapLongitude={session.activeRegion.id === 'world'}
                        aircraft={session.activeAircraft}
                    />
                )}
            </MapContainer>
        </div>
    );
};
