import { analyzeMarketCandles, MarketCandle } from '../market-signal.service';

const candlesFromCloses = (closes: number[]): MarketCandle[] =>
    closes.map((close, index) => ({
        open: close,
        high: close + 1,
        low: close - 1,
        close,
        epoch: index * 60,
    }));

describe('analyzeMarketCandles', () => {
    it('returns HOLD when there is insufficient history', () => {
        expect(analyzeMarketCandles('R_100', candlesFromCloses([1, 2, 3]))).toMatchObject({
            signal: 'HOLD',
            emaFast: null,
            rsi: null,
        });
    });

    it('rejects malformed OHLC data without throwing', () => {
        const candles = candlesFromCloses(Array.from({ length: 30 }, (_, i) => i + 1));
        candles[10] = { open: 10, high: 5, low: 8, close: 9 };
        expect(analyzeMarketCandles('R_100', candles)).toMatchObject({ signal: 'HOLD' });
    });

    it('returns a structured HOLD for flat markets', () => {
        const result = analyzeMarketCandles('R_100', candlesFromCloses(Array(40).fill(100)));
        expect(result.signal).toBe('HOLD');
        expect(result.emaFast).toBe(100);
        expect(result.emaSlow).toBe(100);
        expect(result.rsi).toBe(50);
    });

    it('does not produce a trade signal for an invalid symbol or periods', () => {
        const candles = candlesFromCloses(Array.from({ length: 40 }, (_, i) => i + 1));
        expect(analyzeMarketCandles('', candles).signal).toBe('HOLD');
        expect(analyzeMarketCandles('R_100', candles, { fastPeriod: 21, slowPeriod: 9 }).signal).toBe('HOLD');
    });
});
