import React from 'react';
import { REGIONS, type RegionMeta, type RegionId } from '../data/cities';
import { UNLOCKABLE_AIRCRAFT, type Aircraft } from '../data/unlockables';
import { useTranslation } from '../contexts/LanguageContext';
import type { Language, TranslationKey } from '../i18n/translations';
import styles from './StartScreen.module.css';

interface FullscreenDocument extends Document {
    webkitFullscreenEnabled?: boolean;
}

interface FullscreenDocumentElement extends HTMLElement {
    webkitRequestFullscreen?: () => Promise<void> | void;
}

interface CategoryGroup {
    id: string;
    icon: string;
    labelKey: TranslationKey;
    types: string[];
}

const CATEGORY_GROUPS: CategoryGroup[] = [
    { id: 'city', icon: '🏢', labelKey: 'cities', types: ['city'] },
    { id: 'river', icon: '〰️', labelKey: 'rivers', types: ['river'] },
    { id: 'lake_sea', icon: '🌊', labelKey: 'lakesAndSeas', types: ['lake', 'sea'] },
    { id: 'mountain', icon: '⛰️', labelKey: 'mountains', types: ['mountain'] },
    { id: 'island', icon: '🏝️', labelKey: 'islands', types: ['island'] },
    { id: 'national_park', icon: '🌲', labelKey: 'national_parks', types: ['national_park'] },
    { id: 'canal', icon: '🌁', labelKey: 'canals', types: ['canal'] },
    { id: 'desert', icon: '🐪', labelKey: 'deserts', types: ['desert'] },
];

const REGION_LABEL_KEYS: Record<RegionId, TranslationKey> = {
    world: 'region_world',
    europe: 'region_europe',
    asia: 'region_asia',
    africa: 'region_africa',
    americas: 'region_americas',
    oceania: 'region_oceania',
    netherlands: 'region_netherlands',
};

const AIRCRAFT_LABEL_KEYS: Record<string, TranslationKey> = {
    classic_heli: 'aircraft_classic_heli',
    light_aircraft: 'aircraft_light_aircraft',
    commercial_jet: 'aircraft_commercial_jet',
    ufo: 'aircraft_ufo',
    rocket: 'aircraft_rocket',
    eagle: 'aircraft_eagle',
};

interface StartScreenProps {
    onStart: (region: RegionMeta, hardcore: boolean, categories: string[]) => void;
    activeRegion: RegionMeta;
    setActiveRegion: (region: RegionMeta) => void;
    hardcoreMode: boolean;
    setHardcoreMode: (hardcore: boolean) => void;
    categories: string[];
    setCategories: (categories: string[]) => void;
    highScore: number;
    totalCareerScore: number;
    activeAircraft: Aircraft;
    setActiveAircraft: (aircraft: Aircraft) => void;
    isMuted: boolean;
    onToggleMute: () => void;
    isLoadingRegion?: boolean;
}

export const StartScreen: React.FC<StartScreenProps> = ({
    onStart,
    activeRegion,
    setActiveRegion,
    hardcoreMode,
    setHardcoreMode,
    categories,
    setCategories,
    highScore,
    totalCareerScore,
    activeAircraft,
    setActiveAircraft,
    isMuted,
    onToggleMute,
    isLoadingRegion = false,
}) => {
    const [view, setView] = React.useState<'main' | 'settings'>('main');
    const { t, language, setLanguage } = useTranslation();

    const handleGroupToggle = (group: CategoryGroup) => {
        const isChecked = group.types.some((type) => categories.includes(type));
        if (isChecked) {
            const remaining = categories.filter((c) => !group.types.includes(c));
            if (remaining.length > 0) {
                setCategories(remaining);
            }
        } else {
            setCategories(Array.from(new Set([...categories, ...group.types])));
        }
    };

    const handleStart = () => {
        const fsDoc = document as FullscreenDocument;
        const canFullscreen = Boolean(document.fullscreenEnabled || fsDoc.webkitFullscreenEnabled);
        if (canFullscreen) {
            const docEl = document.documentElement as FullscreenDocumentElement;
            if (typeof docEl.requestFullscreen === 'function') {
                docEl.requestFullscreen().catch(() => {
                    /* ignore fullscreen rejections */
                });
            } else if (typeof docEl.webkitRequestFullscreen === 'function') {
                try {
                    const result = docEl.webkitRequestFullscreen();
                    if (result && typeof result.catch === 'function') {
                        result.catch(() => {
                            /* ignore fullscreen rejections */
                        });
                    }
                } catch {
                    /* ignore unsupported fullscreen calls */
                }
            }
        }
        onStart(activeRegion, hardcoreMode, categories);
    };

    return (
        <div className={styles.overlay} role="dialog" aria-modal="true" aria-labelledby="start-title">
            <h1 id="start-title" className={styles.title}>
                🚁 GeoCopter
            </h1>

            <div className={styles.modal}>
                {view === 'settings' && (
                    <div className={styles.settingsHeader}>
                        <h2 className={styles.settingsTitle}>{t('gameSettings')}</h2>
                    </div>
                )}

                {view === 'main' ? (
                    <>
                        <div className={styles.topBar}>
                            <div className={styles.careerScore}>
                                {t('totalCareerScore')}: {totalCareerScore.toLocaleString()}
                            </div>
                            <div className={styles.topControls}>
                                <button
                                    type="button"
                                    onClick={onToggleMute}
                                    className={styles.muteButton}
                                    aria-label={isMuted ? t('unmute') : t('mute')}
                                    title={isMuted ? t('unmute') : t('mute')}
                                >
                                    {isMuted ? '🔇' : '🔊'}
                                </button>
                                <select
                                    value={language}
                                    onChange={(e) => setLanguage(e.target.value as Language)}
                                    className={styles.languageSelect}
                                    aria-label={t('selectLanguage')}
                                >
                                    <option value="en">🇬🇧 EN</option>
                                    <option value="nl">🇳🇱 NL</option>
                                    <option value="es">🇪🇸 ES</option>
                                    <option value="zh">🇨🇳 ZH</option>
                                    <option value="hi">🇮🇳 HI</option>
                                    <option value="ar">🇸🇦 AR</option>
                                    <option value="fr">🇫🇷 FR</option>
                                    <option value="de">🇩🇪 DE</option>
                                    <option value="pt">🇵🇹 PT</option>
                                    <option value="it">🇮🇹 IT</option>
                                </select>
                            </div>
                        </div>

                        {/* Region Selection */}
                        <div className={styles.fieldGroup}>
                            <label htmlFor="region-select" className={styles.fieldLabel}>
                                {t('selectRegion')}:
                            </label>
                            <select
                                id="region-select"
                                value={activeRegion.id}
                                onChange={(e) => {
                                    const selected = REGIONS.find((r) => r.id === e.target.value);
                                    if (selected) setActiveRegion(selected);
                                }}
                                className={styles.regionSelect}
                            >
                                {REGIONS.map((region) => (
                                    <option key={region.id} value={region.id}>
                                        {t(REGION_LABEL_KEYS[region.id])}
                                    </option>
                                ))}
                            </select>
                        </div>

                        {/* Aircraft Selection */}
                        <div className={styles.fieldGroup}>
                            <div className={styles.fieldLabel}>{t('selectAircraft')}:</div>
                            <div className={styles.aircraftGrid}>
                                {UNLOCKABLE_AIRCRAFT.map((aircraft) => {
                                    const isLocked = totalCareerScore < aircraft.requiredScore;
                                    const aircraftLabelKey = AIRCRAFT_LABEL_KEYS[aircraft.id];
                                    const aircraftName = aircraftLabelKey ? t(aircraftLabelKey) : aircraft.name;
                                    const isActive = activeAircraft.id === aircraft.id;
                                    const label = isLocked
                                        ? `${aircraftName} (${t('unlocksAt', { score: aircraft.requiredScore.toLocaleString() })})`
                                        : aircraftName;
                                    return (
                                        <button
                                            type="button"
                                            key={aircraft.id}
                                            disabled={isLocked}
                                            onClick={() => setActiveAircraft(aircraft)}
                                            title={label}
                                            aria-label={label}
                                            aria-pressed={isActive}
                                            className={`${styles.aircraftButton} ${isActive ? styles.aircraftButtonActive : ''}`}
                                        >
                                            <span aria-hidden="true">{aircraft.sprite}</span>
                                            {isLocked && (
                                                <div className={styles.lockBadge} aria-hidden="true">
                                                    🔒
                                                </div>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {/* High Score Target */}
                        {highScore > 0 && (
                            <div className={styles.bestScore}>
                                {t('yourBestScore')}: <span className={styles.bestScoreValue}>{highScore}</span>
                            </div>
                        )}

                        {/* Actions */}
                        <div className={styles.actionRow}>
                            <button
                                type="button"
                                onClick={() => setView('settings')}
                                className={styles.secondaryButton}
                            >
                                ⚙️ {t('settings')}
                            </button>
                            <button
                                type="button"
                                className={styles.startButton}
                                onClick={handleStart}
                                disabled={categories.length === 0 || isLoadingRegion}
                            >
                                {isLoadingRegion ? '⏳ ...' : `🚁 ${t('startFlight')}`}
                            </button>
                        </div>
                    </>
                ) : (
                    <div className={styles.settingsPanel}>
                        <h3 className={styles.sectionHeading}>{t('targetTypes')}:</h3>

                        <div className={styles.categoryGrid}>
                            {CATEGORY_GROUPS.map((group) => {
                                const isChecked = group.types.some((type) => categories.includes(type));
                                const remainingIfUnchecked = categories.filter((c) => !group.types.includes(c));
                                const isDisabled = isChecked && remainingIfUnchecked.length === 0;
                                return (
                                    <label
                                        key={group.id}
                                        className={`${styles.categoryLabel} ${isDisabled ? styles.categoryLabelDisabled : ''}`}
                                    >
                                        <input
                                            type="checkbox"
                                            checked={isChecked}
                                            onChange={() => handleGroupToggle(group)}
                                            className={styles.categoryCheckbox}
                                            disabled={isDisabled}
                                        />{' '}
                                        {group.icon} {t(group.labelKey)}
                                    </label>
                                );
                            })}
                        </div>

                        <div className={styles.divider}></div>

                        <h3 className={styles.sectionHeading}>{t('difficulty')}:</h3>
                        <label className={styles.hardcoreLabel}>
                            <input
                                type="checkbox"
                                checked={hardcoreMode}
                                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setHardcoreMode(e.target.checked)}
                                className={styles.hardcoreCheckbox}
                            />
                            {t('hardcoreMode')}
                        </label>

                        <button
                            type="button"
                            onClick={() => setView('main')}
                            className={`${styles.secondaryButton} ${styles.fullWidthButton}`}
                        >
                            ⬅️ {t('backToMenu')}
                        </button>
                    </div>
                )}

                {/* Footer Attributions */}
                <div className={styles.footer}>
                    <div>
                        <a
                            href="https://github.com/wdekker/geocopter"
                            target="_blank"
                            rel="noopener noreferrer"
                            className={styles.footerLink}
                        >
                            {t('sourceCode')}
                        </a>
                        |
                        <a
                            href="https://www.dekker.dev/contact/"
                            target="_blank"
                            rel="noopener noreferrer"
                            className={styles.footerLink}
                        >
                            {t('contactAuthor')}
                        </a>
                    </div>
                    <div className={styles.footerLine}>{t('inspiredBy')}</div>
                    <div className={styles.footerDomain}>
                        {t('playAt')}{' '}
                        <a href="https://geocopter.dekker.dev" className={styles.footerDomainLink}>
                            geocopter.dekker.dev
                        </a>
                    </div>
                </div>
            </div>
        </div>
    );
};
