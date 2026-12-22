import { useState, useCallback, useRef } from 'react';
import {
    HIGH_SCORES_STORAGE_KEY,
    calculateTotalHighScore,
    getContextKey,
    parseHighScores,
    recordHighScore,
    type HighScoreData,
} from '../utils/highScores';

export type { HighScoreData };

export interface SaveScoreResult {
    isNewHighScore: boolean;
    previousCareerScore: number;
    newCareerScore: number;
}

export function useHighScores() {
    const [highScores, setHighScores] = useState<HighScoreData>(() => {
        try {
            return parseHighScores(localStorage.getItem(HIGH_SCORES_STORAGE_KEY));
        } catch (e) {
            console.error('Failed to parse high scores from local storage', e);
            return {};
        }
    });

    const highScoresRef = useRef<HighScoreData>(highScores);

    const saveScore = useCallback((regionId: string, hardcore: boolean, score: number): SaveScoreResult => {
        const previousCareerScore = calculateTotalHighScore(highScoresRef.current);
        const { updated, isNewHighScore } = recordHighScore(highScoresRef.current, regionId, hardcore, score);

        if (isNewHighScore) {
            highScoresRef.current = updated;
            setHighScores(updated);
            try {
                localStorage.setItem(HIGH_SCORES_STORAGE_KEY, JSON.stringify(updated));
            } catch (e) {
                console.error('Failed to save high scores', e);
            }
        }

        return {
            isNewHighScore,
            previousCareerScore,
            newCareerScore: calculateTotalHighScore(updated),
        };
    }, []);

    const getBestScore = useCallback(
        (regionId: string, hardcore: boolean): number => {
            const key = getContextKey(regionId, hardcore);
            return highScores[key] ?? 0;
        },
        [highScores],
    );

    const getTotalHighScore = useCallback((): number => {
        return calculateTotalHighScore(highScores);
    }, [highScores]);

    return {
        highScores,
        saveScore,
        getBestScore,
        getTotalHighScore,
    };
}
