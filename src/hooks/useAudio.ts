import { useEffect, useRef, useCallback, useState } from 'react';

export type SoundType = 'start' | 'success' | 'finish' | 'chopper' | 'propeller' | 'jet' | 'ufo' | 'rocket' | 'eagle';

const MUTED_STORAGE_KEY = 'geocopter_muted';

const SOUND_FILES: Record<SoundType, string> = {
    start: '/sounds/start.wav',
    success: '/sounds/success.wav',
    finish: '/sounds/finish.wav',
    chopper: '/sounds/chopper.wav',
    propeller: '/sounds/propeller.wav',
    jet: '/sounds/jet.wav',
    ufo: '/sounds/ufo.wav',
    rocket: '/sounds/rocket.wav',
    eagle: '/sounds/eagle.m4a',
};

const LOOPING_SOUNDS = new Set<SoundType>(['chopper', 'propeller', 'jet', 'ufo', 'rocket', 'eagle']);

export function useAudio() {
    const audioRefs = useRef<Partial<Record<SoundType, HTMLAudioElement>>>({});
    const [isMuted, setIsMuted] = useState<boolean>(() => {
        try {
            return window.localStorage.getItem(MUTED_STORAGE_KEY) === 'true';
        } catch {
            return false;
        }
    });
    const mutedRef = useRef(isMuted);

    useEffect(() => {
        mutedRef.current = isMuted;
    }, [isMuted]);

    useEffect(() => {
        const audios = audioRefs.current;
        return () => {
            Object.values(audios).forEach((audio) => {
                if (audio) {
                    audio.pause();
                    audio.currentTime = 0;
                }
            });
        };
    }, []);

    const getOrCreateAudio = useCallback((type: SoundType): HTMLAudioElement => {
        const existing = audioRefs.current[type];
        if (existing) {
            existing.muted = mutedRef.current;
            return existing;
        }

        const audio = new Audio(SOUND_FILES[type]);
        audio.preload = 'auto';
        audio.muted = mutedRef.current;
        if (LOOPING_SOUNDS.has(type)) {
            audio.loop = true;
            audio.volume = 0.3;
        } else {
            audio.volume = 0.6;
        }
        audioRefs.current[type] = audio;
        return audio;
    }, []);

    const toggleMute = useCallback(() => {
        setIsMuted((prev) => {
            const next = !prev;
            mutedRef.current = next;
            Object.values(audioRefs.current).forEach((audio) => {
                if (audio) audio.muted = next;
            });
            try {
                window.localStorage.setItem(MUTED_STORAGE_KEY, String(next));
            } catch {
                /* ignore localStorage errors */
            }
            return next;
        });
    }, []);

    const preloadSound = useCallback(
        (type: SoundType) => {
            getOrCreateAudio(type);
        },
        [getOrCreateAudio],
    );

    const playSound = useCallback(
        (type: SoundType) => {
            const audio = getOrCreateAudio(type);
            if (!LOOPING_SOUNDS.has(type)) {
                audio.currentTime = 0;
            }

            if (audio.paused) {
                audio.play().catch((e) => console.log('Audio play failed (might need user interaction first):', e));
            }
        },
        [getOrCreateAudio],
    );

    const stopSound = useCallback((type: SoundType) => {
        const audio = audioRefs.current[type];
        if (audio && !audio.paused) {
            audio.pause();
            audio.currentTime = 0;
        }
    }, []);

    return { isMuted, toggleMute, preloadSound, playSound, stopSound };
}
