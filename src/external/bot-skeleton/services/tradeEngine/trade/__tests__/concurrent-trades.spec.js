import TradeEngine from '../index';
import Observer from '../../../../utils/observer';
import { api_base } from '../../../api/api-base';

const createEngine = () => new TradeEngine({ observer: new Observer(), ticksService: {} });

describe('concurrent tick trades', () => {
    it('enables the concurrent path only for one-tick Rise/Fall contracts', () => {
        const engine = createEngine();
        engine.allowConcurrentTickTrades = true;
        engine.options = {
            symbol: 'R_100',
            contractTypes: ['CALL', 'PUT'],
            timeMachineEnabled: false,
        };
        engine.validateTradeOptions = options => options;
        engine.checkLimits = () => {};
        engine.makeDirectPurchaseDecision = () => {};

        engine.start({ duration: 1, duration_unit: 't' });
        expect(engine.canUseConcurrentTrades()).toBe(true);

        engine.start({ duration: 5, duration_unit: 't' });
        expect(engine.canUseConcurrentTrades()).toBe(false);
    });

    it('delivers queued tick snapshots in order', async () => {
        const engine = createEngine();
        const firstSnapshot = { ticks: [{ epoch: 1, quote: 100 }] };
        const secondSnapshot = { ticks: [{ epoch: 2, quote: 101 }] };

        engine.publishConcurrentEvent({ type: 'tick', sequence: 1, snapshot: firstSnapshot });
        engine.publishConcurrentEvent({ type: 'tick', sequence: 2, snapshot: secondSnapshot });

        const firstEvent = await engine.waitForConcurrentEvent();
        engine.beginConcurrentTick(firstEvent);
        expect(engine.concurrentTickSnapshot).toBe(firstSnapshot);
        engine.endConcurrentTick();

        const secondEvent = await engine.waitForConcurrentEvent();
        engine.beginConcurrentTick(secondEvent);
        expect(engine.concurrentTickSnapshot).toBe(secondSnapshot);
        engine.endConcurrentTick();
    });

    it('allows one purchase per current tick', () => {
        const engine = createEngine();
        engine.latestTickSequence = 7;
        engine.beginConcurrentTick({ sequence: 7 });

        expect(engine.claimConcurrentTickPurchase()).toBe(true);
        expect(engine.claimConcurrentTickPurchase()).toBe(false);

        engine.latestTickSequence = 8;
        expect(engine.claimConcurrentTickPurchase()).toBe(false);
    });

    it('tracks more than two overlapping contracts until each result is processed', async () => {
        const engine = createEngine();
        const contract = {
            contract_id: 123,
            status: 'sold',
            is_sold: true,
            is_expired: true,
            is_valid_to_sell: false,
            entry_tick: 100,
        };
        engine.registerConcurrentContract({ contract_id: contract.contract_id }, 'CALL');
        engine.registerConcurrentContract({ contract_id: 124 }, 'PUT');
        engine.registerConcurrentContract({ contract_id: 125 }, 'CALL');
        expect(engine.openConcurrentContracts.size).toBe(3);

        expect(engine.queueConcurrentSettlement(contract)).toBe(true);
        expect(engine.queueConcurrentSettlement(contract)).toBe(false);
        expect(engine.openConcurrentContracts.size).toBe(3);

        const event = await engine.waitForConcurrentEvent();
        engine.setConcurrentSettlement(event.contractId);
        expect(engine.currentSettlementContract).toBe(contract);

        engine.finishConcurrentSettlement(event.contractId);
        expect(engine.openConcurrentContracts.size).toBe(2);
        expect(engine.pendingConcurrentSettlements).toBe(0);
    });

    it('does not skip a current-tick purchase when several contracts are already open', async () => {
        const engine = createEngine();
        const previousApi = api_base.api;
        const send = jest.fn().mockResolvedValue({
            buy: { transaction_id: 126, contract_id: 126, buy_price: 0.35 },
        });

        engine.concurrentTradeMode = true;
        engine.latestTickSequence = 10;
        engine.beginConcurrentTick({ sequence: 10 });
        engine.options = { timeMachineEnabled: false };
        engine.tradeOptions = {
            amount: 0.35,
            basis: 'stake',
            currency: 'USD',
            duration: 1,
            duration_unit: 't',
            symbol: 'R_100',
        };
        engine.accountInfo = { loginid: 'CR123' };
        engine.updateAndReturnTotalRuns = jest.fn().mockReturnValue(4);
        engine.registerConcurrentContract({ contract_id: 123 }, 'CALL');
        engine.registerConcurrentContract({ contract_id: 124 }, 'PUT');
        engine.registerConcurrentContract({ contract_id: 125 }, 'CALL');
        api_base.api = { send };

        try {
            await engine.purchase('PUT');

            expect(send).toHaveBeenCalledTimes(1);
            expect(engine.openConcurrentContracts.size).toBe(4);
        } finally {
            api_base.api = previousApi;
        }
    });
});
