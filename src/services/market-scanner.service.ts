import { ActiveSymbolInput } from './active-symbols-processor.service';

/**
 * Build a deterministic, analysis-only watchlist from Deriv active_symbols data.
 *
 * This is symbol discovery, not trade authorization: callers must still request
 * contracts_for, validate the contract, check account/risk guards, and use the
 * existing demo-only execution path before any purchase.
 */
export const buildMarketWatchlist = (
    symbols: readonly ActiveSymbolInput[],
    limit = 100
): ActiveSymbolInput[] => {
    if (!Array.isArray(symbols) || !Number.isFinite(limit) || limit <= 0) {
        return [];
    }

    const maxItems = Math.floor(limit);
    const seen = new Set<string>();
    const watchlist: ActiveSymbolInput[] = [];

    for (const item of symbols) {
        if (!item || typeof item !== 'object') continue;
        if (item.is_trading_suspended === true || item.exchange_is_open === false) continue;

        const symbol = typeof item.symbol === 'string' ? item.symbol.trim() : '';
        if (!symbol || seen.has(symbol)) continue;

        seen.add(symbol);
        watchlist.push({ ...item, symbol });

        if (watchlist.length >= maxItems) break;
    }

    return watchlist;
};
