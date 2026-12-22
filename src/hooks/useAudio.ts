import { useEffect, useRef, useCallback } from 'react';

export type SoundType = 'start' | 'success' | 'finish' | 'chopper' | 'propeller' | 'jet' | 'ufo' | 'rocket' | 'eagle';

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

    useEffect(() => {
        const audios = audioRefs.current;
        return () => {
            // Cleanup: stop any loaded audio on unmount
            Object.values(audios).forEach(audio => {
                if (audio) {
                    audio.pause();
                    audio.currentTime = 0;
                }
            });
        };
    }, []);

    const getOrCreateAudio = useCallback((type: SoundType): HTMLAudioElement => {
        const existing = audioRefs.current[type];
        if (existing) return existing;

        const audio = new Audio(SOUND_FILES[type]);
        audio.preload = 'auto';
        if (LOOPING_SOUNDS.has(type)) {
            audio.loop = true;
            audio.volume = 0.3; // Keep aircraft background noise low
        } else {
            audio.volume = 0.6; // UI sounds
        }
        audioRefs.current[type] = audio;
        return audio;
    }, []);

    const preloadSound = useCallback((type: SoundType) => {
        getOrCreateAudio(type);
    }, [getOrCreateAudio]);

    const playSound = useCallback((type: SoundType) => {
        const audio = getOrCreateAudio(type);
        // Reset to start for one-shot sounds (for overlapping successes)
        if (!LOOPING_SOUNDS.has(type)) {
            audio.currentTime = 0;
        }

        if (audio.paused) {
            audio.play().catch(e => console.log('Audio play failed (might need user interaction first):', e));
        }
    }, [getOrCreateAudio]);

    const stopSound = useCallback((type: SoundType) => {
        const audio = audioRefs.current[type];
        if (audio && !audio.paused) {
            audio.pause();
            audio.currentTime = 0;
        }
    }, []);

    return { preloadSound, playSound, stopSound };
}
