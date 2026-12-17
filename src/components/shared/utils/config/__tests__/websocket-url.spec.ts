import { WS_SERVERS } from '../config';

describe('WS_SERVERS', () => {
    it('uses secure WebSocket URLs for the configured Deriv endpoints', () => {
        expect(WS_SERVERS.PRODUCTION).toBe('wss://api.derivws.com/trading/v1/options/ws/public');
        expect(WS_SERVERS.STAGING).toBe('wss://staging-api.derivws.com/trading/v1/options/ws/public');
    });
});
