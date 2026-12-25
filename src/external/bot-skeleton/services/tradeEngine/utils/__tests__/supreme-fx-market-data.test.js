import { fetchCompletedCandles, getSupremeFxMarketAnalysis } from '../supreme-fx-market-data';

const makeCandles = (count, startEpoch = 1_000) =>
    Array.from({ length: count }, (_, index) => {
        const close = 100 + index * 0.1;
        return {
            open_time: startEpoch + index * 60,
            open: close - 0.02,
            high: close + 0.05,
            low: close - 0.05,
            close,
        };
    });

describe('SUPREME FX Deriv market-data adapter', () => {
    it('requests candle history and returns only completed, valid candles in time order', async () => {
        const candles = makeCandles(4);
        const api = { send: jest.fn().mockResolvedValue({ candles }) };
        const result = await fetchCompletedCandles({
            api,
            symbol: 'R_100',
            granularity: 60,
            count: 4,
            now: (1_000 + 4 * 60) * 1000,
        });

        expect(api.send).toHaveBeenCalledWith(
            expect.objectContaining({
                ticks_history: 'R_100',
                style: 'candles',
                granularity: 60,
                end: 'latest',
            })
        );
        expect(result).toHaveLength(4);
        expect(result[0].epoch).toBe(1_000);
        expect(result[3].epoch).toBe(1_180);
    });

    it('excludes the still-forming candle', async () => {
        const api = { send: jest.fn().mockResolvedValue({ candles: makeCandles(3) }) };
        const result = await fetchCompletedCandles({
            api,
            symbol: 'frxEURUSD',
            granularity: 60,
            now: (1_000 + 2 * 60 + 30) * 1000,
        });
        expect(result).toHaveLength(2);
    });

    it('rejects invalid API, symbol, and timeframe inputs', async () => {
        await expect(fetchCompletedCandles({ api: null, symbol: 'R_100', granularity: 60 })).rejects.toThrow(
            /authorized Deriv API/
        );
        await expect(fetchCompletedCandles({ api: { send: jest.fn() }, symbol: 'R 100', granularity: 60 })).rejects.toThrow(
            /valid Deriv market symbol/
        );
        await expect(fetchCompletedCandles({ api: { send: jest.fn() }, symbol: 'R_100', granularity: 5 })).rejects.toThrow(
            /granularity/
        );
    });

    it('surfaces Deriv API errors without attempting a trade', async () => {
        const api = { send: jest.fn().mockResolvedValue({ error: { message: 'Invalid symbol' } }) };
        await expect(
            fetchCompletedCandles({ api, symbol: 'NOT_A_SYMBOL', granularity: 60 })
        ).rejects.toThrow('Invalid symbol');
        expect(api.send).toHaveBeenCalledTimes(1);
    });

    it('returns an analysis snapshot from the fetched candles', async () => {
        const api = { send: jest.fn().mockResolvedValue({ candles: makeCandles(80) }) };
        const result = await getSupremeFxMarketAnalysis({
            api,
            symbol: 'R_100',
            granularity: 60,
            mode: 'scalping',
            now: (1_000 + 80 * 60) * 1000,
        });
        expect(result.symbol).toBe('R_100');
        expect(result.candleCount).toBe(80);
        expect(['BUY', 'SELL', 'HOLD']).toContain(result.signal);
        expect(api.send).toHaveBeenCalledTimes(1);
    });
});
