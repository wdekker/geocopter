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
    isPaused: boolean;
    isMuted: boolean;
    canSkip: boolean;
    onTogglePause: () => void;
    onToggleMute: () => void;
    onSkip: () => void;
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
    isPaused,
    isMuted,
    canSkip,
    onTogglePause,
    onToggleMute,
    onSkip,
    onQuit,
}) => {
    const { t } = useTranslation();
    const targetTypeLabelKey = targetType !== 'city' ? TARGET_TYPE_LABEL_KEYS[targetType] : undefined;

    const formatTime = (seconds: number) => {
        const m = Math.floor(seconds / 60);
        const s = seconds % 60;
        return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    };

    const signalLevel = signalStrength === 'Strong' ? 3 : signalStrength === 'Medium' ? 2 : 1;
    const signalColorClass =
        signalLevel === 3 ? styles.signalStrong : signalLevel === 2 ? styles.signalMedium : styles.signalWeak;

    return (
        <div className={styles.container}>
            <div>
                <h1 className={styles.title}>GeoCopter</h1>
                <h2 className={styles.subtitle} aria-live="polite" aria-atomic="true">
                    {t('target')}: {targetCity}
                    {targetTypeLabelKey ? ` (${t(targetTypeLabelKey)})` : ''}{' '}
                    {hardcoreMode ? '(???)' : targetState ? `(${targetState}, ${targetCountry})` : `(${targetCountry})`}
                </h2>

                <div className={styles.signalBar}>
                    {t('signal')}:{' '}
                    <span className={styles.signalMeter} aria-hidden="true">
                        <span
                            className={`${styles.signalPip} ${styles.signalPip1} ${signalLevel >= 1 ? signalColorClass : ''}`}
                        />
                        <span
                            className={`${styles.signalPip} ${styles.signalPip2} ${signalLevel >= 2 ? signalColorClass : ''}`}
                        />
                        <span
                            className={`${styles.signalPip} ${styles.signalPip3} ${signalLevel >= 3 ? signalColorClass : ''}`}
                        />
                    </span>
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
                                aria-hidden="true"
                            >
                                <line x1="12" y1="19" x2="12" y2="5"></line>
                                <polyline points="5 12 12 5 19 12"></polyline>
                            </svg>
                        </div>
                    )}
                </div>

                {message && (
                    <div className={styles.message} role="status" aria-live="polite">
                        {message}
                    </div>
                )}
            </div>

            <div className={styles.stats}>
                <div className={styles.actionButtons}>
                    <button
                        type="button"
                        onClick={onToggleMute}
                        className={styles.iconButton}
                        aria-label={isMuted ? t('unmute') : t('mute')}
                        title={isMuted ? t('unmute') : t('mute')}
                    >
                        {isMuted ? '🔇' : '🔊'}
                    </button>
                    <button
                        type="button"
                        onClick={onTogglePause}
                        className={styles.iconButton}
                        aria-label={isPaused ? t('resume') : t('pause')}
                        title={isPaused ? t('resume') : t('pause')}
                    >
                        {isPaused ? '▶️' : '⏸️'}
                    </button>
                    <button
                        type="button"
                        onClick={onSkip}
                        disabled={!canSkip || isPaused}
                        className={styles.skipButton}
                    >
                        ⏭️ {t('skipTarget')}
                    </button>
                    <button type="button" onClick={onQuit} className={styles.quitButton}>
                        {t('quitGame')}
                    </button>
                </div>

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
