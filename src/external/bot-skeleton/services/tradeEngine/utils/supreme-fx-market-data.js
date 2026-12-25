import { analyzeMarket } from './supreme-fx-strategy';

const MIN_GRANULARITY_SECONDS = 60;
const MAX_GRANULARITY_SECONDS = 86400;
const DEFAULT_CANDLE_COUNT = 100;
const MAX_CANDLE_COUNT = 500;

/**
 * Fetches completed OHLC candles through an already-authorized Deriv API
 * instance and evaluates them. This function never subscribes to a stream
 * and never places or modifies an order.
 *
 * Pass the existing authenticated API instance from the app; do not create
 * a second connection or pass access tokens into this module.
 */
export const fetchCompletedCandles = async ({
    api,
    symbol,
    granularity,
    count = DEFAULT_CANDLE_COUNT,
    now = Date.now(),
}) => {
    if (!api || typeof api.send !== 'function') {
        throw new Error('SUPREME FX: an authorized Deriv API connection is required.');
    }
    if (typeof symbol !== 'string' || !/^[A-Za-z0-9_]+$/.test(symbol)) {
        throw new Error('SUPREME FX: a valid Deriv market symbol is required.');
    }
    if (
        !Number.isInteger(granularity) ||
        granularity < MIN_GRANULARITY_SECONDS ||
        granularity > MAX_GRANULARITY_SECONDS
    ) {
        throw new Error('SUPREME FX: candle granularity must be between 60 and 86400 seconds.');
    }
    if (!Number.isInteger(count) || count < 1) {
        throw new Error('SUPREME FX: candle count must be a positive integer.');
    }

    const requestedCount = Math.min(Math.max(count, DEFAULT_CANDLE_COUNT), MAX_CANDLE_COUNT);
    const response = await api.send({
        ticks_history: symbol,
        adjust_start_time: 1,
        count: requestedCount,
        end: 'latest',
        granularity,
        style: 'candles',
    });

    if (response?.error) {
        throw new Error(response.error.message || 'Deriv candle history request failed.');
    }
    if (!Array.isArray(response?.candles)) {
        throw new Error('SUPREME FX: Deriv returned no candle history.');
    }

    const nowSeconds = Math.floor(now / 1000);
    return response.candles
        .map(candle => ({
            epoch: Number(candle.open_time),
            open: Number(candle.open),
            high: Number(candle.high),
            low: Number(candle.low),
            close: Number(candle.close),
        }))
        .filter(candle => {
            const validNumbers = [candle.epoch, candle.open, candle.high, candle.low, candle.close].every(
                Number.isFinite
            );
            return (
                validNumbers &&
                candle.epoch > 0 &&
                candle.open > 0 &&
                candle.high >= candle.low &&
                candle.high >= Math.max(candle.open, candle.close) &&
                candle.low <= Math.min(candle.open, candle.close) &&
                candle.epoch + granularity <= nowSeconds
            );
        })
        .sort((a, b) => a.epoch - b.epoch)
        .slice(-requestedCount);
};

/**
 * Convenience boundary joining Deriv OHLC history to the pure strategy.
 * The returned signal is informational only and must not be treated as an
 * order instruction or a guarantee of future performance.
 */
export const getSupremeFxMarketAnalysis = async ({
    api,
    symbol,
    granularity,
    count,
    mode = 'scalping',
    now = Date.now(),
    strategyOptions = {},
}) => {
    const candles = await fetchCompletedCandles({ api, symbol, granularity, count, now });
    const analysis = analyzeMarket(candles, mode, strategyOptions);
    return {
        symbol,
        granularity,
        candleCount: candles.length,
        latestCandleEpoch: candles.length ? candles[candles.length - 1].epoch : null,
        ...analysis,
    };
};
