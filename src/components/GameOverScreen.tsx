import React from 'react';
import { useTranslation } from '../contexts/LanguageContext';
import styles from './GameOverScreen.module.css';

interface GameOverScreenProps {
    score: number;
    bestScore: number;
    isNewHighScore: boolean;
    onPlayAgain: () => void;
}

export const GameOverScreen: React.FC<GameOverScreenProps> = ({
    score,
    bestScore,
    isNewHighScore,
    onPlayAgain,
}) => {
    const { t } = useTranslation();

    return (
        <div className={styles.overlay}>
            <h1 className={styles.title}>{t('gameOver')}</h1>

            {isNewHighScore && (
                <div className={styles.badge}>
                    🏆 {t('newHighScore')} 🏆
                </div>
            )}

            <div className={styles.summary}>
                <p className={styles.finalScore}>
                    {t('finalScore')}: <span className={styles.scoreValue}>{score}</span>
                </p>
                <p className={styles.bestScore}>
                    {t('yourBestScore')}: <span className={styles.bestScoreValue}>{bestScore}</span>
                </p>
            </div>

            <button onClick={onPlayAgain} className={styles.playAgainButton}>
                {t('playAgain')}
            </button>
        </div>
    );
};
