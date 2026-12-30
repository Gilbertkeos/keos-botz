import { ActiveSymbolInput } from './active-symbols-processor.service';
import { api_base } from '../external/bot-skeleton/services/api/api-base';
import { doUntilDone } from '../external/bot-skeleton/services/tradeEngine/utils/helpers';
import { analyzeMarketCandles, MarketCandle, MarketSignal } from './market-signal.service';
import { analyzeSmartGrid, SmartGridAnalysis } from './smart-grid-analysis.service';

type CandleHistoryRequest = {
    ticks_history: string;
    end: 'latest';
    count: number;
    granularity: number;
    style: 'candles';
};

type CandleHistoryResponse = {
    candles?: Array<{
        open: number | string;
        high: number | string;
        low: number | string;
        close: number | string;
        epoch?: number | string;
        open_time?: number | string;
    }>;
    error?: { message?: string; code?: string };
};

export type CandleRequest = (request: CandleHistoryRequest) => Promise<CandleHistoryResponse>;

export type MarketScanOptions = {
    granularity?: number;
    candleCount?: number;
    maxSymbols?: number;
    fastPeriod?: number;
    slowPeriod?: number;
    rsiPeriod?: number;
};

export type SmartGridScanResult = {
    symbol: string;
    analysis: SmartGridAnalysis;
};

const ALLOWED_GRANULARITIES = new Set([60, 300, 900, 1800, 3600, 14400, 86400]);

const toCompletedCandles = (rawCandles: CandleHistoryResponse['candles'], requestedCount: number): MarketCandle[] => {
    if (!Array.isArray(rawCandles) || rawCandles.length < 2) return [];

    // Deriv returns the currently forming candle last. Exclude it so signals
    // are calculated only from closed candles and cannot repaint mid-candle.
    return rawCandles
        .slice(0, -1)
        .map(candle => ({
            open: Number(candle.open),
            high: Number(candle.high),
            low: Number(candle.low),
            close: Number(candle.close),
            epoch: Number(candle.open_time ?? candle.epoch),
        }))
        .filter(candle =>
            [candle.open, candle.high, candle.low, candle.close, candle.epoch].every(Number.isFinite) &&
            candle.high >= Math.max(candle.open, candle.close, candle.low) &&
            candle.low <= Math.min(candle.open, candle.close, candle.high)
        )
        .slice(-requestedCount);
};

/**
 * Request a bounded history snapshot without subscribing to a live stream.
 * The request deliberately omits "subscribe", preventing one websocket
 * subscription per watched market.
 */
export const fetchCompletedMarketCandles = async (
    request: CandleRequest,
    symbol: string,
    granularity = 60,
    candleCount = 120
): Promise<MarketCandle[]> => {
    const normalizedSymbol = typeof symbol === 'string' ? symbol.trim() : '';
    if (
        !normalizedSymbol ||
        !ALLOWED_GRANULARITIES.has(granularity) ||
        !Number.isInteger(candleCount) ||
        candleCount < 30 ||
        candleCount > 500
    ) {
        return [];
    }

    const response = await request({
        ticks_history: normalizedSymbol,
        end: 'latest',
        count: candleCount + 1,
        granularity,
        style: 'candles',
    });

    if (response?.error) {
        throw new Error(response.error.message || response.error.code || 'Deriv candle history request failed');
    }

    return toCompletedCandles(response?.candles, candleCount);
};

const getCurrentDerivCandleRequest = (): CandleRequest | null => {
    const api = api_base.api;
    if (!api) return null;

    return async payload => {
        const response = await doUntilDone(() => api.send(payload), [], api_base) as CandleHistoryResponse;
        if (response?.error) {
            throw new Error(response.error.message || response.error.code || 'Deriv candle history request failed');
        }
        return response;
    };
};

/**
 * Scan a small watchlist sequentially to respect API rate limits and avoid
 * opening subscriptions. A failed symbol produces HOLD, never an order.
 */
export const scanMarketWatchlist = async (
    request: CandleRequest,
    symbols: readonly ActiveSymbolInput[],
    options: MarketScanOptions = {}
): Promise<MarketSignal[]> => {
    const granularity = options.granularity ?? 60;
    const candleCount = options.candleCount ?? 120;
    const maxSymbols = options.maxSymbols ?? 20;

    if (!Array.isArray(symbols) || !Number.isInteger(maxSymbols) || maxSymbols < 1 || maxSymbols > 50) {
        return [];
    }

    const uniqueSymbols = Array.from(new Set(
        symbols
            .filter(item => item && typeof item.symbol === 'string')
            .map(item => item.symbol.trim())
            .filter(Boolean)
    )).slice(0, maxSymbols);

    const results: MarketSignal[] = [];
    for (const symbol of uniqueSymbols) {
        try {
            const candles = await fetchCompletedMarketCandles(request, symbol, granularity, candleCount);
            results.push(analyzeMarketCandles(symbol, candles, options));
        } catch {
            results.push({
                ...analyzeMarketCandles(symbol, []),
                reason: 'Candle history request failed; no signal generated.',
            });
        }
    }

    return results;
};

/** Analysis-only adaptive grid scan. It never sends trade or proposal requests. */
export const scanCurrentDerivSmartGrid = async (
    options: MarketScanOptions = {}
): Promise<SmartGridScanResult[]> => {
    const request = getCurrentDerivCandleRequest();
    const symbols = api_base.market_watchlist;
    const maxSymbols = options.maxSymbols ?? 20;
    if (!request || !Array.isArray(symbols) || symbols.length === 0 ||
        !Number.isInteger(maxSymbols) || maxSymbols < 1 || maxSymbols > 50) return [];

    const uniqueSymbols = Array.from(new Set(
        symbols.filter(item => item && typeof item.symbol === 'string')
            .map(item => item.symbol.trim()).filter(Boolean)
    )).slice(0, maxSymbols);

    const results: SmartGridScanResult[] = [];
    for (const symbol of uniqueSymbols) {
        try {
            const candles = await fetchCompletedMarketCandles(
                request, symbol, options.granularity ?? 60, options.candleCount ?? 120
            );
            results.push({ symbol, analysis: analyzeSmartGrid(candles) });
        } catch {
            results.push({
                symbol,
                analysis: analyzeSmartGrid([]),
            });
        }
    }
    return results;
};

/**
 * Run a manual, analysis-only scan against the app's existing Deriv connection.
 * Uses the app's established request/response correlation helper; no new
 * websocket is opened and no order/proposal endpoint is called.
 */
export const scanCurrentDerivMarkets = async (options: MarketScanOptions = {}): Promise<MarketSignal[]> => {
    if (!api_base.api || !Array.isArray(api_base.market_watchlist) || api_base.market_watchlist.length === 0) {
        return [];
    }
    const request = getCurrentDerivCandleRequest();
    return request ? scanMarketWatchlist(request, api_base.market_watchlist, options) : [];
};
