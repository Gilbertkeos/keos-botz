import { analyzeSmartGrid } from '../smart-grid-analysis.service';
import { MarketCandle } from '../market-signal.service';

const rangingCandles = (count = 100): MarketCandle[] =>
    Array.from({ length: count }, (_, index) => {
        const close = 100 + Math.sin(index * 0.45) * 2;
        return {
            open: close - 0.1,
            high: close + 0.5,
            low: close - 0.5,
            close,
        };
    });

describe('analyzeSmartGrid', () => {
    it('proposes adaptive levels in a quiet range without authorizing trades', () => {
        const analysis = analyzeSmartGrid(rangingCandles());

        expect(analysis.regime).toBe('RANGE');
        expect(analysis.gridAllowed).toBe(true);
        expect(analysis.levels.length).toBeGreaterThan(0);
        expect(analysis.atr).toBeGreaterThan(0);
        expect(analysis.spacing).toBeGreaterThan(0);
        expect(analysis.levels.every(level => Number.isFinite(level.price))).toBe(true);
    });

    it('fails closed when there is insufficient candle history', () => {
        const analysis = analyzeSmartGrid(rangingCandles(10));

        expect(analysis.regime).toBe('INSUFFICIENT_DATA');
        expect(analysis.gridAllowed).toBe(false);
        expect(analysis.levels).toHaveLength(0);
    });

    it('rejects malformed OHLC candles', () => {
        const candles = rangingCandles();
        candles[20] = { open: 10, high: 5, low: 8, close: 9 };

        const analysis = analyzeSmartGrid(candles);

        expect(analysis.regime).toBe('INSUFFICIENT_DATA');
        expect(analysis.gridAllowed).toBe(false);
    });

    it('does not propose entries when settings are invalid', () => {
        const analysis = analyzeSmartGrid(rangingCandles(), { gridLevelsPerSide: 99 });

        expect(analysis.gridAllowed).toBe(false);
        expect(analysis.levels).toHaveLength(0);
    });
});
