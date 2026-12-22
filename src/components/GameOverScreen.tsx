import React from 'react';
import { useTranslation } from '../contexts/LanguageContext';
import type { City } from '../data/types';
import type { Aircraft } from '../data/unlockables';
import type { TranslationKey } from '../i18n/translations';
import styles from './GameOverScreen.module.css';

const AIRCRAFT_LABEL_KEYS: Record<string, TranslationKey> = {
    classic_heli: 'aircraft_classic_heli',
    light_aircraft: 'aircraft_light_aircraft',
    commercial_jet: 'aircraft_commercial_jet',
    ufo: 'aircraft_ufo',
    rocket: 'aircraft_rocket',
    eagle: 'aircraft_eagle',
};

interface GameOverScreenProps {
    score: number;
    bestScore: number;
    targetsFound: number;
    missedTarget: City | null;
    isNewHighScore: boolean;
    newlyUnlockedAircraft: Aircraft[];
    onPlayAgain: () => void;
}

export const GameOverScreen: React.FC<GameOverScreenProps> = ({
    score,
    bestScore,
    targetsFound,
    missedTarget,
    isNewHighScore,
    newlyUnlockedAircraft,
    onPlayAgain,
}) => {
    const { t } = useTranslation();

    return (
        <div className={styles.overlay} role="dialog" aria-modal="true" aria-labelledby="gameover-title">
            <h1 id="gameover-title" className={styles.title}>
                {t('gameOver')}
            </h1>

            {isNewHighScore && <div className={styles.badge}>🏆 {t('newHighScore')} 🏆</div>}

            {newlyUnlockedAircraft.length > 0 && (
                <div className={styles.unlockBanner}>
                    <div className={styles.unlockHeading}>🎉 {t('unlockedAircraft')}</div>
                    <div className={styles.unlockList}>
                        {newlyUnlockedAircraft.map((aircraft) => {
                            const key = AIRCRAFT_LABEL_KEYS[aircraft.id];
                            return (
                                <span key={aircraft.id} className={styles.unlockItem}>
                                    <span aria-hidden="true">{aircraft.sprite}</span> {key ? t(key) : aircraft.name}
                                </span>
                            );
                        })}
                    </div>
                </div>
            )}

            <div className={styles.summary}>
                <p className={styles.finalScore}>
                    {t('finalScore')}: <span className={styles.scoreValue}>{score}</span>
                </p>
                <p className={styles.detailLine}>
                    {t('targetsFound')}: <span className={styles.detailValue}>{targetsFound}</span>
                </p>
                {missedTarget && (
                    <p className={styles.detailLine}>
                        {t('missedTarget')}:{' '}
                        <span className={styles.missedValue}>
                            {missedTarget.name} ({missedTarget.country})
                        </span>
                    </p>
                )}
                <p className={styles.bestScore}>
                    {t('yourBestScore')}: <span className={styles.bestScoreValue}>{bestScore}</span>
                </p>
            </div>

            <button type="button" onClick={onPlayAgain} className={styles.playAgainButton}>
                {t('playAgain')}
            </button>
        </div>
    );
};
