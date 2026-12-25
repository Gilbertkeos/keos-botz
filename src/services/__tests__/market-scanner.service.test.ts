import { ActiveSymbolInput } from '../active-symbols-processor.service';
import { buildMarketWatchlist } from '../market-scanner.service';

describe('buildMarketWatchlist', () => {
    const symbols: ActiveSymbolInput[] = [
        { symbol: ' R_10 ', market: 'synthetic_index', submarket: 'random_index' },
        { symbol: 'frxEURUSD', market: 'forex', submarket: 'major_pairs', exchange_is_open: true },
        { symbol: 'R_10', market: 'synthetic_index', submarket: 'random_index' },
        { symbol: 'R_25', market: 'synthetic_index', submarket: 'random_index', is_trading_suspended: true },
        { symbol: 'frxGBPUSD', market: 'forex', submarket: 'major_pairs', exchange_is_open: false },
        { symbol: '   ', market: 'forex', submarket: 'major_pairs' },
    ];

    it('keeps unique, named symbols and excludes explicitly unavailable markets', () => {
        expect(buildMarketWatchlist(symbols).map(item => item.symbol)).toEqual(['R_10', 'frxEURUSD']);
    });

    it('respects a positive item limit', () => {
        expect(buildMarketWatchlist(symbols, 1).map(item => item.symbol)).toEqual(['R_10']);
    });

    it('returns an empty list for invalid limits or invalid input', () => {
        expect(buildMarketWatchlist(symbols, 0)).toEqual([]);
        expect(buildMarketWatchlist(symbols, Number.NaN)).toEqual([]);
        expect(buildMarketWatchlist(null as any)).toEqual([]);
    });

    it('does not mutate the API response objects', () => {
        const input = [{ symbol: ' R_10 ', market: 'synthetic_index', submarket: 'random_index' }];
        const result = buildMarketWatchlist(input);
        expect(input[0].symbol).toBe(' R_10 ');
        expect(result[0].symbol).toBe('R_10');
    });
});
