import { updateTicks } from '../ticks_service';

describe('updateTicks', () => {
    it('keeps distinct quotes that arrive in the same epoch', () => {
        const history = [
            { epoch: 100, quote: 1.2 },
            { epoch: 101, quote: 1.3 },
        ];

        expect(updateTicks(history, { epoch: 101, quote: 1.4 })).toEqual([
            { epoch: 101, quote: 1.3 },
            { epoch: 101, quote: 1.4 },
        ]);
    });

    it('ignores identical and out-of-order ticks', () => {
        const history = [
            { epoch: 100, quote: 1.2 },
            { epoch: 101, quote: 1.3 },
        ];

        expect(updateTicks(history, { epoch: 101, quote: 1.3 })).toBe(history);
        expect(updateTicks(history, { epoch: 100, quote: 1.4 })).toBe(history);
    });
});
