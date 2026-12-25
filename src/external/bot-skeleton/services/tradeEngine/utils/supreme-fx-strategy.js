/**
 * SUPREME FX market-analysis primitives.
 *
 * Pure calculations only: this module does not place orders. Callers must supply
 * completed OHLC candles from an approved market-data feed and apply risk checks.
 */

export const calculateEMA = (values, period) => {
    if (!Array.isArray(values) || !Number.isInteger(period) || period < 2 || values.length < period) {
        return null;
    }
    const seed = values.slice(0, period).reduce((sum, value) => sum + Number(value), 0) / period;
    const multiplier = 2 / (period + 1);
    return values.slice(period).reduce(
        (ema, value) => (Number(value) - ema) * multiplier + ema,
        seed
    );
};

export const calculateRSI = (values, period = 14) => {
    if (!Array.isArray(values) || !Number.isInteger(period) || period < 2 || values.length <= period) {
        return null;
    }
    let gains = 0;
    let losses = 0;
    for (let i = 1; i <= period; i += 1) {
        const change = Number(values[i]) - Number(values[i - 1]);
        if (change > 0) gains += change;
        if (change < 0) losses -= change;
    }
    let averageGain = gains / period;
    let averageLoss = losses / period;
    for (let i = period + 1; i < values.length; i += 1) {
        const change = Number(values[i]) - Number(values[i - 1]);
        averageGain = (averageGain * (period - 1) + Math.max(change, 0)) / period;
        averageLoss = (averageLoss * (period - 1) + Math.max(-change, 0)) / period;
    }
    if (averageLoss === 0) return averageGain === 0 ? 50 : 100;
    const relativeStrength = averageGain / averageLoss;
    return 100 - 100 / (1 + relativeStrength);
};

export const calculateATR = (candles, period = 14) => {
    if (!Array.isArray(candles) || !Number.isInteger(period) || period < 1 || candles.length < period + 1) {
        return null;
    }
    const ranges = [];
    for (let i = 1; i < candles.length; i += 1) {
        const candle = candles[i];
        const previousClose = Number(candles[i - 1].close);
        const high = Number(candle.high);
        const low = Number(candle.low);
        if (![previousClose, high, low].every(Number.isFinite) || high < low) return null;
        ranges.push(Math.max(high - low, Math.abs(high - previousClose), Math.abs(low - previousClose)));
    }
    const seed = ranges.slice(0, period).reduce((sum, value) => sum + value, 0) / period;
    return ranges.slice(period).reduce((atr, value) => ((atr * (period - 1)) + value) / period, seed);
};

const STRATEGY_PRESETS = {
    scalping: { fastEMA: 9, slowEMA: 21, rsiPeriod: 14, minBars: 35, buyRsi: [52, 70], sellRsi: [30, 48] },
    day: { fastEMA: 20, slowEMA: 50, rsiPeriod: 14, minBars: 65, buyRsi: [52, 68], sellRsi: [32, 48] },
};

export const analyzeMarket = (candles, mode = 'scalping', options = {}) => {
    const preset = STRATEGY_PRESETS[mode];
    if (!preset) throw new Error('SUPREME FX: mode must be scalping or day.');
    if (!Array.isArray(candles) || candles.length < preset.minBars) {
        return { signal: 'HOLD', score: 0, reasons: ['Not enough completed candles for this strategy.'] };
    }
    const closes = candles.map(candle => Number(candle.close));
    if (!closes.every(Number.isFinite) || closes.some(value => value <= 0)) {
        return { signal: 'HOLD', score: 0, reasons: ['Market data contains invalid closing prices.'] };
    }
    const fast = calculateEMA(closes, preset.fastEMA);
    const slow = calculateEMA(closes, preset.slowEMA);
    const rsi = calculateRSI(closes, preset.rsiPeriod);
    const atr = calculateATR(candles, 14);
    if (![fast, slow, rsi, atr].every(Number.isFinite) || atr <= 0) {
        return { signal: 'HOLD', score: 0, reasons: ['Indicator data is incomplete or invalid.'] };
    }

    const close = closes[closes.length - 1];
    const atrRatio = atr / close;
    const maxAtrRatio = Number.isFinite(options.maxAtrRatio) ? options.maxAtrRatio : 0.05;
    if (atrRatio > maxAtrRatio) {
        return { signal: 'HOLD', score: 0, reasons: ['Volatility exceeds the configured filter.'], indicators: { fastEMA: fast, slowEMA: slow, rsi, atr, atrRatio } };
    }

    const upTrend = fast > slow && close > fast;
    const downTrend = fast < slow && close < fast;
    const buyMomentum = rsi >= preset.buyRsi[0] && rsi <= preset.buyRsi[1];
    const sellMomentum = rsi >= preset.sellRsi[0] && rsi <= preset.sellRsi[1];
    let signal = 'HOLD';
    let score = 0;
    const reasons = [];

    if (upTrend) {
        score += 50;
        reasons.push('Fast EMA is above slow EMA and price is above the fast EMA.');
    }
    if (downTrend) {
        score += 50;
        reasons.push('Fast EMA is below slow EMA and price is below the fast EMA.');
    }
    if (buyMomentum && upTrend) {
        score += 35;
        reasons.push('RSI confirms bullish momentum without entering the preset overbought zone.');
        signal = 'BUY';
    } else if (sellMomentum && downTrend) {
        score += 35;
        reasons.push('RSI confirms bearish momentum without entering the preset oversold zone.');
        signal = 'SELL';
    } else {
        reasons.push('Trend and momentum are not aligned; wait for confirmation.');
    }

    return {
        signal,
        score: signal === 'HOLD' ? 0 : score,
        mode,
        indicators: { fastEMA: fast, slowEMA: slow, rsi, atr, atrRatio },
        reasons,
    };
};
