import {
    fetchCompletedMarketCandles,
    scanMarketWatchlist,
    CandleRequest,
} from '../deriv-market-data.service';
import { ActiveSymbolInput } from '../active-symbols-processor.service';

const rawCandles = (count: number) =>
    Array.from({ length: count }, (_, index) => ({
        open: index + 1,
        high: index + 2,
        low: index,
        close: index + 1.5,
        epoch: index * 60,
    }));

describe('fetchCompletedMarketCandles', () => {
    it('requests a bounded one-shot candle history without subscribing', async () => {
        const request = jest.fn(async () => ({ candles: rawCandles(41) }));
        const candles = await fetchCompletedMarketCandles(request, 'R_100', 60, 40);

        expect(request).toHaveBeenCalledWith({
            ticks_history: 'R_100',
            end: 'latest',
            count: 41,
            granularity: 60,
            style: 'candles',
        });
        expect(candles).toHaveLength(40);
        expect(candles[candles.length - 1].epoch).toBe(39 * 60);
    });

    it('rejects invalid symbol, timeframe and history size without calling the API', async () => {
        const request = jest.fn(async () => ({ candles: rawCandles(41) }));
        expect(await fetchCompletedMarketCandles(request, '', 60, 40)).toEqual([]);
        expect(await fetchCompletedMarketCandles(request, 'R_100', 7, 40)).toEqual([]);
        expect(await fetchCompletedMarketCandles(request, 'R_100', 60, 10)).toEqual([]);
        expect(request).not.toHaveBeenCalled();
    });

    it('drops malformed candles and excludes the final forming candle', async () => {
        const candles = rawCandles(4);
        candles[1] = { open: 10, high: 5, low: 8, close: 9, epoch: 60 };
        const request = jest.fn(async () => ({ candles }));
        const result = await fetchCompletedMarketCandles(request, 'R_100', 60, 30);
        expect(result).toHaveLength(2);
        expect(result.some(candle => candle.epoch === 180)).toBe(false);
    });
});

describe('scanMarketWatchlist', () => {
    const symbols: ActiveSymbolInput[] = [
        { symbol: 'R_100', market: 'synthetic_index', submarket: 'random_index' },
        { symbol: 'R_100', market: 'synthetic_index', submarket: 'random_index' },
        { symbol: 'frxEURUSD', market: 'forex', submarket: 'major_pairs' },
    ];

    it('scans unique symbols sequentially and returns analysis only', async () => {
        const calls: string[] = [];
        const request: CandleRequest = async input => {
            calls.push(input.ticks_history);
            return { candles: rawCandles(42) };
        };
        const results = await scanMarketWatchlist(request, symbols, { candleCount: 40 });

        expect(calls).toEqual(['R_100', 'frxEURUSD']);
        expect(results.map(result => result.symbol)).toEqual(['R_100', 'frxEURUSD']);
        expect(results.every(result => ['BUY', 'SELL', 'HOLD'].includes(result.signal))).toBe(true);
    });

    it('returns HOLD for an individual market request failure and continues', async () => {
        const request: CandleRequest = async input => {
            if (input.ticks_history === 'R_100') throw new Error('temporary API error');
            return { candles: rawCandles(42) };
        };
        const results = await scanMarketWatchlist(request, symbols, { candleCount: 40 });

        expect(results[0]).toMatchObject({
            symbol: 'R_100',
            signal: 'HOLD',
            reason: 'Candle history request failed; no signal generated.',
        });
        expect(results[1].symbol).toBe('frxEURUSD');
    });

    it('enforces a maximum watchlist size', async () => {
        const request = jest.fn(async () => ({ candles: rawCandles(42) }));
        const results = await scanMarketWatchlist(request, symbols, { maxSymbols: 0 });
        expect(results).toEqual([]);
        expect(request).not.toHaveBeenCalled();
    });
});
