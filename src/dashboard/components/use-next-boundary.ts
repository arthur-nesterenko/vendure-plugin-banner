import { useEffect, useReducer } from 'react';
import { nextBoundary } from './banner-schedule';

const MAX_TIMEOUT = 2 ** 31 - 1;

/** Re-renders the caller once the next start or end in `times` passes. No ticking; one timer at a time. */
export function useRerenderAtNextBoundary(times: Array<string | null>) {
    const [tick, bump] = useReducer((n: number) => n + 1, 0);
    const at = nextBoundary(times, Date.now());
    useEffect(() => {
        if (at === undefined) return;
        const id = setTimeout(bump, Math.min(Math.max(at - Date.now(), 0), MAX_TIMEOUT));
        return () => clearTimeout(id);
    }, [at, tick]);
}
