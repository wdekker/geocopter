import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { translations, type Language, type TranslationKey } from '../i18n/translations';

interface LanguageContextType {
    language: Language;
    setLanguage: (lang: Language) => void;
    t: (key: TranslationKey, params?: Record<string, string | number>) => string;
}

// Provide a dummy default to satisfy TS before the provider mounts
const defaultContext: LanguageContextType = {
    language: 'en',
    setLanguage: () => {},
    t: (key) => key as string,
};

// eslint-disable-next-line react-refresh/only-export-components
export const LanguageContext = createContext<LanguageContextType>(defaultContext);

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [language, setLanguageState] = useState<Language>(() => {
        try {
            const saved = window.localStorage.getItem('geocopter_language') as Language | null;
            if (saved && translations[saved]) {
                return saved;
            }
            const browserLang = navigator.language.split('-')[0] as Language;
            if (translations[browserLang]) {
                return browserLang;
            }
        } catch {
            console.error('Local storage error');
        }
        return 'en';
    });

    useEffect(() => {
        document.documentElement.lang = language;
        document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
    }, [language]);

    const setLanguage = useCallback((lang: Language) => {
        setLanguageState(lang);
        try {
            window.localStorage.setItem('geocopter_language', lang);
        } catch {
            // Ignore quota/private mode errors
        }
    }, []);

    const t = useCallback(
        (key: TranslationKey, params?: Record<string, string | number>): string => {
            let text = translations[language][key] || translations['en'][key] || key;

            if (params) {
                Object.entries(params).forEach(([paramKey, paramValue]) => {
                    text = text.replaceAll('{' + paramKey + '}', String(paramValue));
                });
            }

            return text;
        },
        [language],
    );

    return <LanguageContext.Provider value={{ language, setLanguage, t }}>{children}</LanguageContext.Provider>;
};

// eslint-disable-next-line react-refresh/only-export-components
export const useTranslation = () => {
    const context = useContext(LanguageContext);
    if (!context) {
        throw new Error('useTranslation must be used within a LanguageProvider');
    }
    return context;
};
