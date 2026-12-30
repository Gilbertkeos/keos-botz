import { MarketCandle } from './market-signal.service';

export type SmartGridRegime = 'RANGE' | 'TREND' | 'HIGH_VOLATILITY' | 'INSUFFICIENT_DATA';

export type SmartGridLevel = {
    price: number;
    side: 'BUY' | 'SELL';
    index: number;
};

export type SmartGridAnalysis = {
    regime: SmartGridRegime;
    referencePrice: number;
    support: number | null;
    resistance: number | null;
    atr: number | null;
    spacing: number | null;
    levels: SmartGridLevel[];
    gridAllowed: boolean;
    confidence: number;
    reason: string;
};

export type SmartGridOptions = {
    lookback?: number;
    atrPeriod?: number;
    gridLevelsPerSide?: number;
    spacingAtrMultiplier?: number;
    maxRangeAtr?: number;
    maxAtrPercent?: number;
    trendEmaPeriod?: number;
};

const ema = (values: readonly number[], period: number): number => {
    const seed = values.slice(0, period).reduce((sum, value) => sum + value, 0) / period;
    const multiplier = 2 / (period + 1);
    return values.slice(period).reduce((current, value) => current + (value - current) * multiplier, seed);
};

const trueRanges = (candles: readonly MarketCandle[]): number[] =>
    candles.slice(1).map((candle, index) => {
        const previousClose = candles[index].close;
        return Math.max(
            candle.high - candle.low,
            Math.abs(candle.high - previousClose),
            Math.abs(candle.low - previousClose)
        );
    });

/**
 * Analyse completed OHLC candles and propose adaptive grid levels.
 *
 * This is deliberately analysis-only. It does not size, open, modify, or close
 * trades. Callers must keep execution behind the existing demo/account,
 * contract-validation and risk-control gates.
 */
export const analyzeSmartGrid = (
    candles: readonly MarketCandle[],
    options: SmartGridOptions = {}
): SmartGridAnalysis => {
    const lookback = options.lookback ?? 60;
    const atrPeriod = options.atrPeriod ?? 14;
    const levelsPerSide = options.gridLevelsPerSide ?? 3;
    const spacingMultiplier = options.spacingAtrMultiplier ?? 1.0;
    const maxRangeAtr = options.maxRangeAtr ?? 8;
    const maxAtrPercent = options.maxAtrPercent ?? 2.5;
    const emaPeriod = options.trendEmaPeriod ?? 20;
    const lastClose = candles?.length ? candles[candles.length - 1].close : Number.NaN;

    const result = (
        regime: SmartGridRegime,
        reason: string,
        atr: number | null = null,
        support: number | null = null,
        resistance: number | null = null,
        spacing: number | null = null,
        levels: SmartGridLevel[] = [],
        confidence = 0
    ): SmartGridAnalysis => ({
        regime,
        referencePrice: lastClose,
        support,
        resistance,
        atr,
        spacing,
        levels,
        gridAllowed: regime === 'RANGE' && levels.length > 0,
        confidence,
        reason,
    });

    if (!Array.isArray(candles) || candles.length < Math.max(lookback, atrPeriod + 2, emaPeriod + 2) ||
        !Number.isInteger(lookback) || lookback < 20 ||
        !Number.isInteger(atrPeriod) || atrPeriod < 2 ||
        !Number.isInteger(levelsPerSide) || levelsPerSide < 1 || levelsPerSide > 5 ||
        !Number.isFinite(spacingMultiplier) || spacingMultiplier < 0.5 || spacingMultiplier > 3 ||
        !Number.isFinite(maxRangeAtr) || maxRangeAtr < 2 ||
        !Number.isFinite(maxAtrPercent) || maxAtrPercent <= 0 ||
        !Number.isInteger(emaPeriod) || emaPeriod < 3) {
        return result('INSUFFICIENT_DATA', 'Not enough valid completed candles or invalid grid settings.');
    }

    if (candles.some(c => !c || ![c.open, c.high, c.low, c.close].every(Number.isFinite) ||
        c.high < Math.max(c.open, c.close, c.low) || c.low > Math.min(c.open, c.close, c.high))) {
        return result('INSUFFICIENT_DATA', 'OHLC validation failed; grid entries are disabled.');
    }

    const window = candles.slice(-lookback);
    const ranges = trueRanges(candles.slice(-(atrPeriod + 1)));
    const atr = ranges.reduce((sum, value) => sum + value, 0) / ranges.length;
    const closes = window.map(c => c.close);
    const support = Math.min(...window.map(c => c.low));
    const resistance = Math.max(...window.map(c => c.high));
    const width = resistance - support;
    const spacing = Math.max(atr * spacingMultiplier, Number.EPSILON);
    const atrPercent = lastClose > 0 ? (atr / lastClose) * 100 : Number.POSITIVE_INFINITY;

    if (!Number.isFinite(atr) || atr <= 0 || !Number.isFinite(width) || width <= 0) {
        return result('INSUFFICIENT_DATA', 'ATR or price range is not usable.', atr, support, resistance);
    }

    if (atrPercent > maxAtrPercent) {
        return result('HIGH_VOLATILITY', 'ATR is elevated relative to price; grid entries are paused.', atr, support, resistance, spacing);
    }

    const fullCloses = candles.map(c => c.close);
    const trendEma = ema(fullCloses.slice(-(emaPeriod * 3)), emaPeriod);
    const recentEma = ema(fullCloses.slice(-(emaPeriod * 2)), emaPeriod);
    const trendMove = Math.abs(trendEma - recentEma);
    const trendThreshold = atr * 0.8;
    if (trendMove > trendThreshold || width > atr * maxRangeAtr) {
        return result('TREND', 'Directional movement or an expanded range makes mean-reversion grid entries unsafe.', atr, support, resistance, spacing);
    }

    const gridLevels: SmartGridLevel[] = [];
    for (let index = 1; index <= levelsPerSide; index += 1) {
        const buyPrice = lastClose - spacing * index;
        const sellPrice = lastClose + spacing * index;
        if (buyPrice > support && buyPrice < resistance) {
            gridLevels.push({ price: buyPrice, side: 'BUY', index });
        }
        if (sellPrice < resistance && sellPrice > support) {
            gridLevels.push({ price: sellPrice, side: 'SELL', index });
        }
    }

    if (gridLevels.length === 0) {
        return result('TREND', 'No safe grid levels fit inside the detected range.', atr, support, resistance, spacing);
    }

    const rangeFit = Math.max(0, 1 - width / (atr * maxRangeAtr));
    const volatilityFit = Math.max(0, 1 - atrPercent / maxAtrPercent);
    const confidence = Math.round(Math.min(0.95, 0.5 + rangeFit * 0.25 + volatilityFit * 0.2) * 100);
    return result(
        'RANGE',
        'Range conditions detected. Levels are analytical proposals; wait for independent entry confirmation.',
        atr,
        support,
        resistance,
        spacing,
        gridLevels,
        confidence
    );
};
