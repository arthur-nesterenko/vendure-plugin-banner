import { describe, expect, it } from 'vitest';
import { formatUtcOffset } from './time-zone';

describe('formatUtcOffset', () => {
    it('formats whole, fractional, negative and zero offsets', () => {
        expect(formatUtcOffset(120)).toBe('UTC+2');
        expect(formatUtcOffset(330)).toBe('UTC+5:30');
        expect(formatUtcOffset(-210)).toBe('UTC-3:30');
        expect(formatUtcOffset(0)).toBe('UTC');
    });
});
