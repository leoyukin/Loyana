import { describe, it, expect, beforeEach } from 'vitest';
import {
    getLease,
    acquireLease,
    releaseLease,
    resetLeaseForTests,
} from '../src/services/neko.lease.js';
describe('neko lease', () => {
    beforeEach(() => {
        resetLeaseForTests();
    });
    it('acquires lease when free', () => {
        const res = acquireLease(1, 10);
        expect(res.ok).toBe(true);
        expect(getLease().roomId).toBe(1);
    });
    it('returns busy when another room holds the lease', () => {
        acquireLease(1, 10);
        const res = acquireLease(2, 20);
        expect(res).toEqual({ ok: false, reason: 'busy' });
    });
    it('allows the same room to re-acquire', () => {
        acquireLease(1, 10);
        const res = acquireLease(1, 10);
        expect(res.ok).toBe(true);
    });
    it('ignores release from a different room', () => {
        acquireLease(1, 10);
        expect(releaseLease(2)).toBe(false);
        expect(getLease().roomId).toBe(1);
    });
    it('allows another room after release', () => {
        acquireLease(1, 10);
        expect(releaseLease(1)).toBe(true);
        expect(getLease()).toBe(null);
        expect(acquireLease(2, 20).ok).toBe(true);
    });
});