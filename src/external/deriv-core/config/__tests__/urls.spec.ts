import { getApiBaseUrl, getAuthBaseUrl, getPublicWsUrl } from '../urls';

const originalEnv = process.env.NEXT_PUBLIC_DERIV_ENV;

afterEach(() => {
    if (originalEnv === undefined) {
        delete process.env.NEXT_PUBLIC_DERIV_ENV;
    } else {
        process.env.NEXT_PUBLIC_DERIV_ENV = originalEnv;
    }
});

describe.each(['preview', 'staging'])('%s environment', env => {
    beforeEach(() => {
        process.env.NEXT_PUBLIC_DERIV_ENV = env;
    });

    it('uses staging endpoints for OAuth and API requests', () => {
        expect(getAuthBaseUrl()).toBe('https://staging-auth.deriv.com/oauth2');
        expect(getApiBaseUrl()).toBe('https://staging-api.derivws.com/trading/v1/options');
        expect(getPublicWsUrl()).toBe('wss://staging-api.derivws.com/trading/v1/options/ws/public');
    });
});
