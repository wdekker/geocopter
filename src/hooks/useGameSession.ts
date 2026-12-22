import { useState, useEffect, useCallback, useRef } from 'react';
import { REGIONS, loadRegionCities, type RegionMeta, type City } from '../data/cities';
import { UNLOCKABLE_AIRCRAFT, type Aircraft } from '../data/unlockables';
import { useAudio, type SoundType } from './useAudio';
import { useHighScores } from './useHighScores';
import { useTranslation } from '../contexts/LanguageContext';
import { sanitizeCategories } from '../utils/targetSelection';

export const MAX_GAME_TIME_SECONDS = 120;
export type GameState = 'MENU' | 'PLAYING' | 'GAME_OVER';

interface UseGameSessionOptions {
    onSessionStart: (region: RegionMeta, cities: City[], activeCategories: string[]) => void;
}

export function useGameSession({ onSessionStart }: UseGameSessionOptions) {
    const { preloadSound, playSound, stopSound } = useAudio();
    const { t } = useTranslation();
    const { saveScore, getBestScore, getTotalHighScore } = useHighScores();

    const [gameState, setGameState] = useState<GameState>('MENU');
    const [activeRegion, setActiveRegion] = useState<RegionMeta>(REGIONS[0]);
    const [activeAircraft, setActiveAircraft] = useState<Aircraft>(UNLOCKABLE_AIRCRAFT[0]);
    const [isLoadingRegion, setIsLoadingRegion] = useState(false);

    const [score, setScore] = useState(0);
    const [isNewHighScore, setIsNewHighScore] = useState(false);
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

    const setHardcoreMode = useCallback((mode: boolean) => {
        setHardcoreModeState(mode);
        try {
            window.localStorage.setItem('geocopter_hardcore', String(mode));
        } catch {
            /* ignore localStorage errors */
        }
    }, []);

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
    const activeRegionRef = useRef<RegionMeta>(activeRegion);
    const hardcoreModeRef = useRef(hardcoreMode);
    const activeAircraftRef = useRef<Aircraft>(activeAircraft);
    const saveScoreRef = useRef(saveScore);
    const categoriesRef = useRef(categories);
    const tRef = useRef(t);
    const messageTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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

    const startGame = useCallback(async (region: RegionMeta, hardcore: boolean, activeCategories: string[]) => {
        if (isLoadingRegion) return;

        // Lazily initialize audio elements on the user gesture before awaiting region chunks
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

        setActiveRegion(region);
        setHardcoreMode(hardcore);
        setCategories(activeCategories);
        setScore(0);
        setIsNewHighScore(false);
        setTimeRemaining(MAX_GAME_TIME_SECONDS);
        setMessage('');

        onSessionStart(region, cities, activeCategories);

        setGameState('PLAYING');
        playSound('start');
        playSound(activeAircraftRef.current.soundId as SoundType);
    }, [isLoadingRegion, preloadSound, clearMessageTimeout, setHardcoreMode, setCategories, onSessionStart, playSound]);

    const handleQuitGame = useCallback(() => {
        clearMessageTimeout();
        stopSound(activeAircraftRef.current.soundId as SoundType);
        stopSound('chopper'); // failsafe for legacy
        setMessage('');
        setGameState('MENU');
    }, [clearMessageTimeout, stopSound]);

    const resetToMenu = useCallback(() => {
        clearMessageTimeout();
        setMessage('');
        setGameState('MENU');
    }, [clearMessageTimeout]);

    const recordTargetFound = useCallback((target: City) => {
        playSound('success');
        scoreRef.current += hardcoreModeRef.current ? 200 : 100;
        setScore(scoreRef.current);
        setMessage(tRef.current('foundCity', { city: target.name }));

        clearMessageTimeout();
        messageTimeoutRef.current = setTimeout(() => {
            setMessage('');
            messageTimeoutRef.current = null;
        }, 2500);
    }, [playSound, clearMessageTimeout]);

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
        timeRemaining,
        isNewHighScore,
        isLoadingRegion,
        message,
        regionCitiesRef,
        categoriesRef,
        activeRegionRef,
        getBestScore,
        getTotalHighScore,
        startGame,
        handleQuitGame,
        resetToMenu,
        recordTargetFound,
    };
}
