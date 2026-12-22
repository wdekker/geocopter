export const HIGH_SCORES_STORAGE_KEY = 'geocopter_highscores_v1';

// Structure: { "europe_normal": 1500, "world_hardcore": 3200 }
export type HighScoreData = Record<string, number>;

export function getContextKey(regionId: string, hardcore: boolean): string {
    return `${regionId}_${hardcore ? 'hardcore' : 'normal'}`;
}

export function parseHighScores(raw: string | null): HighScoreData {
    if (!raw) return {};
    try {
        const parsed: unknown = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            return {};
        }
        const cleaned: HighScoreData = {};
        for (const [key, value] of Object.entries(parsed)) {
            if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
                cleaned[key] = value;
            }
        }
        return cleaned;
    } catch {
        return {};
    }
}

export function recordHighScore(
    scores: HighScoreData,
    regionId: string,
    hardcore: boolean,
    score: number,
): { updated: HighScoreData; isNewHighScore: boolean } {
    const key = getContextKey(regionId, hardcore);
    const currentBest = scores[key] ?? 0;
    if (score > currentBest) {
        return {
            updated: { ...scores, [key]: score },
            isNewHighScore: true,
        };
    }
    return {
        updated: scores,
        isNewHighScore: false,
    };
}

export function calculateTotalHighScore(scores: HighScoreData): number {
    return Object.values(scores).reduce((sum, score) => sum + score, 0);
}
