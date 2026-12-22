import { useState, useEffect, useCallback, useRef } from 'react';
import { REGIONS, loadRegionCities, type RegionMeta, type City } from '../data/cities';
import { getNewlyUnlockedAircraft, getUnlockedAircraftById, type Aircraft } from '../data/unlockables';
import { useAudio, type SoundType } from './useAudio';
import { useHighScores } from './useHighScores';
import { useTranslation } from '../contexts/LanguageContext';
import { sanitizeCategories } from '../utils/targetSelection';

export const MAX_GAME_TIME_SECONDS = 120;
export const SKIP_PENALTY_SECONDS = 10;
export type GameState = 'MENU' | 'PLAYING' | 'GAME_OVER';

const REGION_STORAGE_KEY = 'geocopter_region';
const AIRCRAFT_STORAGE_KEY = 'geocopter_aircraft';

interface UseGameSessionOptions {
    onSessionStart: (region: RegionMeta, cities: City[], activeCategories: string[]) => void;
}

export function useGameSession({ onSessionStart }: UseGameSessionOptions) {
    const { isMuted, toggleMute, preloadSound, playSound, stopSound } = useAudio();
    const { t } = useTranslation();
    const { saveScore, getBestScore, getTotalHighScore } = useHighScores();

    const [gameState, setGameState] = useState<GameState>('MENU');
    const [activeRegion, setActiveRegionState] = useState<RegionMeta>(() => {
        try {
            const savedId = window.localStorage.getItem(REGION_STORAGE_KEY);
            const matched = REGIONS.find((r) => r.id === savedId);
            if (matched) return matched;
        } catch {
            /* ignore localStorage errors */
        }
        return REGIONS[0];
    });

    const [activeAircraft, setActiveAircraftState] = useState<Aircraft>(() => {
        try {
            const savedId = window.localStorage.getItem(AIRCRAFT_STORAGE_KEY);
            return getUnlockedAircraftById(savedId, getTotalHighScore());
        } catch {
            return getUnlockedAircraftById(null, getTotalHighScore());
        }
    });

    const [isLoadingRegion, setIsLoadingRegion] = useState(false);
    const [isPaused, setIsPaused] = useState(false);
    const [score, setScore] = useState(0);
    const [targetsFound, setTargetsFound] = useState(0);
    const [isNewHighScore, setIsNewHighScore] = useState(false);
    const [newlyUnlockedAircraft, setNewlyUnlockedAircraft] = useState<Aircraft[]>([]);
    const [timeRemaining, setTimeRemaining] = useState(MAX_GAME_TIME_SECONDS);
    const [message, setMessage] = useState('');

    const [hardcoreMode, setHardcoreModeState] = useState<boolean>(() => {
        try {
            return window.localStorage.getItem('geocopter_hardcore') === 'true';
        } catch {
            /* ignore localStorage errors */
        }
        return false;
    });

    const [categories, setCategoriesState] = useState<string[]>(() => {
        try {
            const saved = window.localStorage.getItem('geocopter_categories');
            if (saved) {
                return sanitizeCategories(JSON.parse(saved));
            }
        } catch {
            /* ignore localStorage errors */
        }
        return ['city'];
    });

    const setActiveRegion = useCallback((region: RegionMeta) => {
        setActiveRegionState(region);
        try {
            window.localStorage.setItem(REGION_STORAGE_KEY, region.id);
        } catch {
            /* ignore localStorage errors */
        }
    }, []);

    const setActiveAircraft = useCallback((aircraft: Aircraft) => {
        setActiveAircraftState(aircraft);
        try {
            window.localStorage.setItem(AIRCRAFT_STORAGE_KEY, aircraft.id);
        } catch {
            /* ignore localStorage errors */
        }
    }, []);

    const setHardcoreMode = useCallback((mode: boolean) => {
        setHardcoreModeState(mode);
        try {
            window.localStorage.setItem('geocopter_hardcore', String(mode));
        } catch {
            /* ignore localStorage errors */
        }
    }, []);

    const setCategories = useCallback((cats: string[]) => {
        setCategoriesState(cats);
        try {
            window.localStorage.setItem('geocopter_categories', JSON.stringify(cats));
        } catch {
            /* ignore localStorage errors */
        }
    }, []);

    const regionCitiesRef = useRef<City[]>([]);
    const scoreRef = useRef(0);
    const timeRemainingRef = useRef(MAX_GAME_TIME_SECONDS);
    const isPausedRef = useRef(isPaused);
    const activeRegionRef = useRef<RegionMeta>(activeRegion);
    const hardcoreModeRef = useRef(hardcoreMode);
    const activeAircraftRef = useRef<Aircraft>(activeAircraft);
    const saveScoreRef = useRef(saveScore);
    const categoriesRef = useRef(categories);
    const tRef = useRef(t);
    const messageTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        isPausedRef.current = isPaused;
    }, [isPaused]);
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

    const showToast = useCallback(
        (text: string) => {
            setMessage(text);
            clearMessageTimeout();
            messageTimeoutRef.current = setTimeout(() => {
                setMessage('');
                messageTimeoutRef.current = null;
            }, 2500);
        },
        [clearMessageTimeout],
    );

    useEffect(() => {
        return () => clearMessageTimeout();
    }, [clearMessageTimeout]);

    const startGame = useCallback(
        async (region: RegionMeta, hardcore: boolean, activeCategories: string[]) => {
            if (isLoadingRegion) return;

            preloadSound('start');
            preloadSound('success');
            preloadSound('finish');
            preloadSound(activeAircraftRef.current.soundId as SoundType);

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
            timeRemainingRef.current = MAX_GAME_TIME_SECONDS;
            isPausedRef.current = false;

            setActiveRegion(region);
            setHardcoreMode(hardcore);
            setCategories(activeCategories);
            setScore(0);
            setTargetsFound(0);
            setIsNewHighScore(false);
            setNewlyUnlockedAircraft([]);
            setIsPaused(false);
            setTimeRemaining(MAX_GAME_TIME_SECONDS);
            setMessage('');

            onSessionStart(region, cities, activeCategories);

            setGameState('PLAYING');
            playSound('start');
            playSound(activeAircraftRef.current.soundId as SoundType);
        },
        [
            isLoadingRegion,
            preloadSound,
            clearMessageTimeout,
            setActiveRegion,
            setHardcoreMode,
            setCategories,
            onSessionStart,
            playSound,
        ],
    );

    const handleQuitGame = useCallback(() => {
        clearMessageTimeout();
        stopSound(activeAircraftRef.current.soundId as SoundType);
        stopSound('chopper');
        isPausedRef.current = false;
        setIsPaused(false);
        setMessage('');
        setGameState('MENU');
    }, [clearMessageTimeout, stopSound]);

    const resetToMenu = useCallback(() => {
        clearMessageTimeout();
        isPausedRef.current = false;
        setIsPaused(false);
        setMessage('');
        setGameState('MENU');
    }, [clearMessageTimeout]);

    const pauseGame = useCallback(() => {
        if (gameState !== 'PLAYING' || isPausedRef.current) return;
        isPausedRef.current = true;
        setIsPaused(true);
        stopSound(activeAircraftRef.current.soundId as SoundType);
    }, [gameState, stopSound]);

    const resumeGame = useCallback(() => {
        if (gameState !== 'PLAYING' || !isPausedRef.current) return;
        isPausedRef.current = false;
        setIsPaused(false);
        playSound(activeAircraftRef.current.soundId as SoundType);
    }, [gameState, playSound]);

    const togglePause = useCallback(() => {
        if (isPausedRef.current) {
            resumeGame();
        } else {
            pauseGame();
        }
    }, [pauseGame, resumeGame]);

    const recordTargetFound = useCallback(
        (target: City) => {
            playSound('success');
            scoreRef.current += hardcoreModeRef.current ? 200 : 100;
            setScore(scoreRef.current);
            setTargetsFound((count) => count + 1);
            showToast(tRef.current('foundCity', { city: target.name }));
        },
        [playSound, showToast],
    );

    const skipTarget = useCallback(
        (currentTarget: City, onAssignNext: () => void) => {
            if (gameState !== 'PLAYING' || isPausedRef.current) return;
            if (timeRemainingRef.current <= SKIP_PENALTY_SECONDS) return;

            timeRemainingRef.current -= SKIP_PENALTY_SECONDS;
            setTimeRemaining(timeRemainingRef.current);
            showToast(tRef.current('skippedTarget', { city: currentTarget.name }));
            onAssignNext();
        },
        [gameState, showToast],
    );

    // Countdown timer (paused when isPaused is true, preserving exact timeRemainingRef)
    useEffect(() => {
        if (gameState !== 'PLAYING' || isPaused) return;

        const interval = setInterval(() => {
            timeRemainingRef.current -= 1;
            if (timeRemainingRef.current <= 0) {
                clearInterval(interval);
                timeRemainingRef.current = 0;
                setTimeRemaining(0);
                isPausedRef.current = false;
                setIsPaused(false);
                setGameState('GAME_OVER');
                stopSound(activeAircraftRef.current.soundId as SoundType);

                const result = saveScoreRef.current(
                    activeRegionRef.current.id,
                    hardcoreModeRef.current,
                    scoreRef.current,
                );
                setIsNewHighScore(result.isNewHighScore);
                setNewlyUnlockedAircraft(getNewlyUnlockedAircraft(result.previousCareerScore, result.newCareerScore));
                playSound('finish');
            } else {
                setTimeRemaining(timeRemainingRef.current);
            }
        }, 1000);

        return () => clearInterval(interval);
    }, [gameState, isPaused, playSound, stopSound]);

    // Auto-pause when the browser tab becomes hidden
    useEffect(() => {
        if (gameState !== 'PLAYING') return;

        const handleVisibilityChange = () => {
            if (document.hidden) {
                pauseGame();
            }
        };

        document.addEventListener('visibilitychange', handleVisibilityChange);
        return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
    }, [gameState, pauseGame]);

    // Toggle pause with Escape while playing
    useEffect(() => {
        if (gameState !== 'PLAYING') return;

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                togglePause();
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [gameState, togglePause]);

    return {
        gameState,
        activeRegion,
        setActiveRegion,
        activeAircraft,
        setActiveAircraft,
        hardcoreMode,
        setHardcoreMode,
        categories,
        setCategories,
        score,
        targetsFound,
        timeRemaining,
        isNewHighScore,
        newlyUnlockedAircraft,
        isLoadingRegion,
        isPaused,
        isMuted,
        canSkip: timeRemaining > SKIP_PENALTY_SECONDS,
        message,
        regionCitiesRef,
        categoriesRef,
        activeRegionRef,
        getBestScore,
        getTotalHighScore,
        startGame,
        handleQuitGame,
        resetToMenu,
        togglePause,
        toggleMute,
        skipTarget,
        recordTargetFound,
    };
}
