export type MarketCandle = {
    open: number;
    high: number;
    low: number;
    close: number;
    epoch?: number;
};

export type MarketSignal = {
    symbol: string;
    signal: 'BUY' | 'SELL' | 'HOLD';
    reason: string;
    close: number;
    emaFast: number | null;
    emaSlow: number | null;
    rsi: number | null;
};

/**
 * Calculate an analysis-only momentum signal from completed candles.
 * Candles must be ordered oldest to newest. This function never authorizes
 * or places trades; callers remain responsible for candle completion,
 * contract validation, account guards and risk controls.
 */
export const analyzeMarketCandles = (
    symbol: string,
    candles: readonly MarketCandle[],
    options: { fastPeriod?: number; slowPeriod?: number; rsiPeriod?: number } = {}
): MarketSignal => {
    const fastPeriod = options.fastPeriod ?? 9;
    const slowPeriod = options.slowPeriod ?? 21;
    const rsiPeriod = options.rsiPeriod ?? 14;
    const hold = (reason: string, close = Number.NaN): MarketSignal => ({
        symbol,
        signal: 'HOLD',
        reason,
        close,
        emaFast: null,
        emaSlow: null,
        rsi: null,
    });

    if (!symbol || !Array.isArray(candles) || !Number.isInteger(fastPeriod) ||
        !Number.isInteger(slowPeriod) || !Number.isInteger(rsiPeriod) ||
        fastPeriod < 2 || slowPeriod <= fastPeriod || rsiPeriod < 2) {
        return hold('Invalid symbol, candle input, or indicator periods.');
    }

    const required = Math.max(slowPeriod + 1, rsiPeriod + 1);
    if (candles.length < required) return hold('Not enough candles to calculate indicators.');

    if (candles.some(c => !c || ![c.open, c.high, c.low, c.close].every(Number.isFinite) ||
        c.high < c.low || c.high < Math.max(c.open, c.close) || c.low > Math.min(c.open, c.close))) {
        return hold('Candle data failed OHLC validation.');
    }

    const closes = candles.map(c => c.close);
    const emaSeries = (period: number): number[] => {
        const multiplier = 2 / (period + 1);
        let ema = closes.slice(0, period).reduce((sum, value) => sum + value, 0) / period;
        const values = [ema];
        for (let i = period; i < closes.length; i += 1) {
            ema += (closes[i] - ema) * multiplier;
            values.push(ema);
        }
        return values;
    };

    const fast = emaSeries(fastPeriod);
    const slow = emaSeries(slowPeriod);
    const fastNow = fast[fast.length - 1];
    const slowNow = slow[slow.length - 1];
    const fastPrev = fast[fast.length - 2];
    const slowPrev = slow[slow.length - 2];

    let gains = 0;
    let losses = 0;
    for (let i = closes.length - rsiPeriod; i < closes.length; i += 1) {
        const change = closes[i] - closes[i - 1];
        gains += Math.max(change, 0);
        losses += Math.max(-change, 0);
    }
    const avgGain = gains / rsiPeriod;
    const avgLoss = losses / rsiPeriod;
    const rsi = avgLoss === 0 ? (avgGain === 0 ? 50 : 100) : 100 - 100 / (1 + avgGain / avgLoss);

    let signal: MarketSignal['signal'] = 'HOLD';
    let reason = 'No confirmed EMA crossover with RSI confirmation.';
    if (fastPrev <= slowPrev && fastNow > slowNow && rsi >= 50 && rsi < 70) {
        signal = 'BUY';
        reason = 'Fast EMA crossed above slow EMA and RSI confirms bullish momentum.';
    } else if (fastPrev >= slowPrev && fastNow < slowNow && rsi <= 50 && rsi > 30) {
        signal = 'SELL';
        reason = 'Fast EMA crossed below slow EMA and RSI confirms bearish momentum.';
    } else if (rsi >= 70 || rsi <= 30) {
        reason = 'Momentum is extended; waiting avoids chasing an overbought or oversold move.';
    }

    return { symbol, signal, reason, close: closes[closes.length - 1], emaFast: fastNow, emaSlow: slowNow, rsi };
};
