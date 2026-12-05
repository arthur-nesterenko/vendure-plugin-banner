import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useRerenderAtNextBoundary } from './use-next-boundary';

const START = new Date('2026-01-01T10:00:00Z');
const at = (minutes: number) => new Date(START.getTime() + minutes * 60_000).toISOString();

describe('useRerenderAtNextBoundary', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(START);
    });
    afterEach(() => vi.useRealTimers());

    const setup = (times: Array<string | null>) => {
        let renders = 0;
        const view = renderHook(() => {
            renders++;
            useRerenderAtNextBoundary(times);
        });
        return { view, renders: () => renders };
    };

    it('re-renders at each boundary and not in between', () => {
        const { renders } = setup([at(10), at(30), null]);
        expect(renders()).toBe(1);
        act(() => vi.advanceTimersByTime(9 * 60_000));
        expect(renders()).toBe(1);
        act(() => vi.advanceTimersByTime(60_000));
        expect(renders()).toBe(2);
        act(() => vi.advanceTimersByTime(20 * 60_000));
        expect(renders()).toBe(3);
        act(() => vi.advanceTimersByTime(60 * 60_000));
        expect(renders()).toBe(3); // nothing left to wait for
    });

    it('sets no timer without a future boundary and clears it on unmount', () => {
        expect(setup([at(-5), null]).renders()).toBe(1);
        expect(vi.getTimerCount()).toBe(0);
        const { view } = setup([at(10)]);
        expect(vi.getTimerCount()).toBe(1);
        view.unmount();
        expect(vi.getTimerCount()).toBe(0);
    });
});
