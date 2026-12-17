import Interpreter from '../interpreter';

describe('trade interpreter bindings', () => {
    it('passes object arguments from Blockly code through Bot methods', async () => {
        const interpreter = Interpreter();

        await expect(interpreter.run('Bot.beginConcurrentTick({ sequence: 42 });')).resolves.toBeUndefined();
        expect(interpreter.bot.tradeEngine.currentConcurrentTickSequence).toBe(42);
    });

    it('passes queued tick events through the asynchronous Bot bridge', async () => {
        const interpreter = Interpreter();
        const tradeEngine = interpreter.bot.tradeEngine;
        const snapshot = { ticks: [{ epoch: 42, quote: 101 }] };
        tradeEngine.concurrentTradeMode = true;

        const runPromise = interpreter.run(
            'var event = Bot.waitForConcurrentEvent(); Bot.beginConcurrentTick(event);'
        );
        setTimeout(() => {
            tradeEngine.publishConcurrentEvent({ type: 'tick', sequence: 42, snapshot });
        }, 0);

        await expect(runPromise).resolves.toBeUndefined();
        expect(tradeEngine.concurrentTickSnapshot).toBe(snapshot);
        expect(tradeEngine.currentConcurrentTickSequence).toBe(42);
    });

    it('continues processing while a concurrent purchase is awaiting confirmation', async () => {
        const interpreter = Interpreter();
        const tradeEngine = interpreter.bot.tradeEngine;
        tradeEngine.concurrentTradeMode = true;

        let confirmPurchase;
        const purchasePromise = new Promise(resolve => {
            confirmPurchase = resolve;
        });
        const purchase = jest.spyOn(tradeEngine, 'purchase').mockReturnValue(purchasePromise);

        const runPromise = interpreter.run('Bot.purchase("CALL");');
        const continued = await Promise.race([
            runPromise.then(() => true),
            new Promise(resolve => setTimeout(() => resolve(false), 20)),
        ]);
        confirmPurchase();

        await expect(runPromise).resolves.toBeUndefined();
        expect(continued).toBe(true);
        expect(purchase).toHaveBeenCalledWith('CALL');
    });
});
