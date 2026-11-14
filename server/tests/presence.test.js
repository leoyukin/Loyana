import { describe, it, expect, vi, afterEach } from 'vitest';
import { recordHeartbeat, getStatus, clearPresence } from '../src/services/presence.service.js';
describe('presence', () => {
    afterEach(() => {
        vi.useRealTimers();
        clearPresence(1);
    });
    it('is offline with no heartbeat', () => {
        expect(getStatus(1)).toBe('offline');
    });
    it('is online after an active heartbeat', () => {
        recordHeartbeat(1, true);
        expect(getStatus(1)).toBe('online');
    });
    it('is away after an idle heartbeat', () => {
        recordHeartbeat(1, false);
        expect(getStatus(1)).toBe('away');
    });
    it('goes offline when heartbeats stop', () => {
        vi.useFakeTimers();
        recordHeartbeat(1, true);
        vi.advanceTimersByTime(91 * 1000);
        expect(getStatus(1)).toBe('offline');
    });
    it('goes offline immediately after clearPresence', () => {
        recordHeartbeat(1, true);
        clearPresence(1);
        expect(getStatus(1)).toBe('offline');
    });
});