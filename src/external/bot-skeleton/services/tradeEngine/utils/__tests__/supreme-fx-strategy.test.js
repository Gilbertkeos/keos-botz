import { analyzeMarket, calculateATR, calculateEMA, calculateRSI } from '../supreme-fx-strategy';

const risingCandles = count => Array.from({ length: count }, (_, index) => {
    const close = 100 + index * 0.5;
    return { open: close - 0.1, high: close + 0.2, low: close - 0.2, close };
});

describe('SUPREME FX market analysis', () => {
    it('calculates EMA from a valid series', () => {
        expect(calculateEMA([1, 2, 3, 4, 5], 3)).toBeGreaterThan(3);
        expect(calculateEMA([1, 2], 3)).toBeNull();
    });

    it('calculates RSI and handles a no-loss series', () => {
        expect(calculateRSI(Array.from({ length: 20 }, (_, i) => i + 1), 14)).toBe(100);
        expect(calculateRSI([1, 2, 3], 14)).toBeNull();
    });

    it('calculates ATR from OHLC candles', () => {
        expect(calculateATR(risingCandles(20), 14)).toBeGreaterThan(0);
        expect(calculateATR(risingCandles(5), 14)).toBeNull();
    });

    it('holds when there are too few candles', () => {
        expect(analyzeMarket(risingCandles(10), 'scalping').signal).toBe('HOLD');
    });

    it('does not issue a signal for an unknown mode', () => {
        expect(() => analyzeMarket(risingCandles(70), 'swing')).toThrow(/mode must be scalping or day/);
    });

    it('does not issue an entry if volatility is above the configured filter', () => {
        const result = analyzeMarket(risingCandles(70), 'day', { maxAtrRatio: 0.00001 });
        expect(result.signal).toBe('HOLD');
        expect(result.reasons[0]).toMatch(/Volatility exceeds/);
    });
});
