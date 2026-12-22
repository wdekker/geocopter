import React from 'react';
import { useTranslation } from '../contexts/LanguageContext';
import type { TranslationKey } from '../i18n/translations';
import styles from './HUD.module.css';

const TARGET_TYPE_LABEL_KEYS: Record<string, TranslationKey> = {
    river: 'rivers',
    lake: 'lakesAndSeas',
    sea: 'lakesAndSeas',
    mountain: 'mountains',
    island: 'islands',
    national_park: 'national_parks',
    canal: 'canals',
    desert: 'deserts',
};

interface HUDProps {
    score: number;
    timeRemaining: number;
    targetCity: string;
    targetState?: string;
    targetCountry: string;
    targetType?: string;
    message: string;
    hardcoreMode: boolean;
    signalStrength: string;
    bearing: number;
    onQuit: () => void;
}

export const HUD: React.FC<HUDProps> = ({
    score,
    timeRemaining,
    targetCity,
    targetState,
    targetCountry,
    targetType = 'city',
    message,
    hardcoreMode,
    signalStrength,
    bearing,
    onQuit,
}) => {
    const { t } = useTranslation();
    const targetTypeLabelKey = targetType !== 'city' ? TARGET_TYPE_LABEL_KEYS[targetType] : undefined;

    const formatTime = (seconds: number) => {
        const m = Math.floor(seconds / 60);
        const s = seconds % 60;
        return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    };

    const signalColorClass =
        signalStrength === 'Strong'
            ? styles.signalStrong
            : signalStrength === 'Medium'
                ? styles.signalMedium
                : styles.signalWeak;

    return (
        <div className={styles.container}>
            <div>
                <h1 className={styles.title}>GeoCopter</h1>
                <h2 className={styles.subtitle}>
                    {t('target')}: {targetCity}
                    {targetTypeLabelKey ? ` (${t(targetTypeLabelKey)})` : ''}{' '}
                    {hardcoreMode
                        ? '(???)'
                        : targetState
                            ? `(${targetState}, ${targetCountry})`
                            : `(${targetCountry})`}
                </h2>

                <div className={styles.signalBar}>
                    {t('signal')}:{' '}
                    <span className={`${styles.signalValue} ${signalColorClass}`}>
                        {t(signalStrength.toLowerCase() as TranslationKey)}
                    </span>

                    {signalStrength === 'Weak' && (
                        <div className={styles.hintChip}>
                            <span className={styles.hintLabel}>{t('hint')}</span>
                            <svg
                                width="20"
                                height="20"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="#00d0ff"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                className={styles.compassArrow}
                                style={{ transform: `rotate(${bearing}deg)` }}
                            >
                                <line x1="12" y1="19" x2="12" y2="5"></line>
                                <polyline points="5 12 12 5 19 12"></polyline>
                            </svg>
                        </div>
                    )}
                </div>

                {message && <div className={styles.message}>{message}</div>}
            </div>

            <div className={styles.stats}>
                <button onClick={onQuit} className={styles.quitButton}>
                    {t('quitGame')}
                </button>

                <div className={styles.statBox}>
                    <div className={styles.statLabel}>{t('time')}</div>
                    <div className={`${styles.statValue} ${timeRemaining <= 10 ? styles.timeUrgent : ''}`}>
                        {formatTime(timeRemaining)}
                    </div>
                </div>

                <div className={styles.statBox}>
                    <div className={styles.statLabel}>{t('score')}</div>
                    <div className={styles.statValue}>{score}</div>
                </div>
            </div>
        </div>
    );
};
