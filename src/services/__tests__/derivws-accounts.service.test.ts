jest.mock('@/components/shared', () => ({ isProduction: () => true }));

import { DerivWSAccountsService } from '../derivws-accounts.service';

const accounts = [
    {
        account_id: 'VRTC12345',
        account_type: 'demo' as const,
        balance: '1000',
        currency: 'USD',
        group: 'demo',
        status: 'active',
    },
];

describe('DerivWSAccountsService persisted accounts', () => {
    beforeEach(() => {
        localStorage.clear();
        sessionStorage.clear();
    });

    it('restores accounts after session storage is cleared', () => {
        DerivWSAccountsService.storeAccounts(accounts);
        sessionStorage.clear();

        expect(DerivWSAccountsService.getStoredAccounts()).toEqual(accounts);
    });

    it('clears persisted accounts on logout', () => {
        DerivWSAccountsService.storeAccounts(accounts);

        DerivWSAccountsService.clearStoredAccounts();

        expect(DerivWSAccountsService.getStoredAccounts()).toBeNull();
    });
});
