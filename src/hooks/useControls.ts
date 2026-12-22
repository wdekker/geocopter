import { useEffect, useRef } from 'react';

export interface ControlKeys {
    w: boolean;
    a: boolean;
    s: boolean;
    d: boolean;
    ArrowUp: boolean;
    ArrowLeft: boolean;
    ArrowDown: boolean;
    ArrowRight: boolean;
}

const INITIAL_KEYS: ControlKeys = {
    w: false,
    a: false,
    s: false,
    d: false,
    ArrowUp: false,
    ArrowLeft: false,
    ArrowDown: false,
    ArrowRight: false,
};

function normalizeKey(rawKey: string): string {
    return rawKey.length === 1 ? rawKey.toLowerCase() : rawKey;
}

export function useControls() {
    const keysRef = useRef<ControlKeys>({ ...INITIAL_KEYS });

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            const key = normalizeKey(e.key);
            if (key in keysRef.current) {
                keysRef.current[key as keyof ControlKeys] = true;
            }
        };

        const handleKeyUp = (e: KeyboardEvent) => {
            const key = normalizeKey(e.key);
            if (key in keysRef.current) {
                keysRef.current[key as keyof ControlKeys] = false;
            }
        };

        const handleBlur = () => {
            keysRef.current = { ...INITIAL_KEYS };
        };

        window.addEventListener('keydown', handleKeyDown);
        window.addEventListener('keyup', handleKeyUp);
        window.addEventListener('blur', handleBlur);

        return () => {
            window.removeEventListener('keydown', handleKeyDown);
            window.removeEventListener('keyup', handleKeyUp);
            window.removeEventListener('blur', handleBlur);
        };
    }, []);

    return keysRef;
}
