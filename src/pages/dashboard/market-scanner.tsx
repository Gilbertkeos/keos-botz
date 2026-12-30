import React, { useState } from 'react';
import { localize } from '@deriv-com/translations';
import {
    scanCurrentDerivMarkets,
    scanCurrentDerivSmartGrid,
    MarketScanOptions,
    SmartGridScanResult,
} from '@/services/deriv-market-data.service';
import { MarketSignal } from '@/services/market-signal.service';
import './market-scanner.scss';

const SCAN_OPTIONS: MarketScanOptions = {
    granularity: 60,
    candleCount: 120,
    maxSymbols: 20,
};

const MarketScanner = () => {
    const [signals, setSignals] = useState<MarketSignal[]>([]);
    const [gridResults, setGridResults] = useState<SmartGridScanResult[]>([]);
    const [is_scanning, setIsScanning] = useState(false);
    const [message, setMessage] = useState('');

    const scanMarkets = async () => {
        setIsScanning(true);
        setMessage('');
        try {
            const results = await scanCurrentDerivMarkets(SCAN_OPTIONS);
            const grid = await scanCurrentDerivSmartGrid(SCAN_OPTIONS);
            setSignals(results);
            setGridResults(grid);
            if (results.length === 0 && grid.length === 0) {
                setMessage(localize('No markets are ready to scan. Check your Deriv connection and market list.'));
            }
        } catch {
            setMessage(localize('Market data could not be loaded. Please check your connection and try again.'));
        } finally {
            setIsScanning(false);
        }
    };

    const formatPrice = (value: number | null) =>
        value !== null && Number.isFinite(value)
            ? value.toLocaleString(undefined, { maximumFractionDigits: 6 })
            : '—';

    return (
        <section className='market-scanner' aria-labelledby='market-scanner-title'>
            <div className='market-scanner__heading'>
                <div>
                    <h3 id='market-scanner-title'>{localize('SUPREME FX Market Scanner')}</h3>
                    <p>{localize('One-minute market analysis using completed candles. No trades are placed.')}</p>
                </div>
                <button
                    className='market-scanner__button'
                    type='button'
                    onClick={scanMarkets}
                    disabled={is_scanning}
                >
                    {is_scanning ? localize('Scanning…') : localize('Scan markets')}
                </button>
            </div>
            {message && <p className='market-scanner__message' role='status'>{message}</p>}
            {signals.length > 0 && (
                <div className='market-scanner__table-wrap'>
                    <table className='market-scanner__table'>
                        <thead>
                            <tr>
                                <th>{localize('Market')}</th>
                                <th>{localize('Signal')}</th>
                                <th>{localize('Last close')}</th>
                                <th>{localize('RSI')}</th>
                                <th>{localize('Reason')}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {signals.map(item => (
                                <tr key={item.symbol}>
                                    <td>{item.symbol}</td>
                                    <td>
                                        <span className={`market-scanner__signal market-scanner__signal--${item.signal.toLowerCase()}`}>
                                            {item.signal}
                                        </span>
                                    </td>
                                    <td>{formatPrice(item.close)}</td>
                                    <td>{item.rsi === null ? '—' : item.rsi.toFixed(1)}</td>
                                    <td>{item.reason}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
            {gridResults.length > 0 && (
                <div className='market-scanner__table-wrap'>
                    <h4>{localize('Smart Grid AI — adaptive level analysis')}</h4>
                    <p>{localize('Range-only proposals using ATR spacing. TREND and high-volatility markets are paused.')}</p>
                    <table className='market-scanner__table'>
                        <thead>
                            <tr>
                                <th>{localize('Market')}</th>
                                <th>{localize('Regime')}</th>
                                <th>{localize('Grid')}</th>
                                <th>{localize('ATR spacing')}</th>
                                <th>{localize('Proposed levels')}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {gridResults.map(({ symbol, analysis }) => (
                                <tr key={symbol}>
                                    <td>{symbol}</td>
                                    <td>{analysis.regime.replace('_', ' ')}</td>
                                    <td>{analysis.gridAllowed ? localize('Analysis allowed') : localize('Paused')}</td>
                                    <td>{formatPrice(analysis.spacing)}</td>
                                    <td>
                                        {analysis.levels.length
                                            ? analysis.levels.map(level => `${level.side} ${formatPrice(level.price)}`).join(' · ')
                                            : analysis.reason}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
            <p className='market-scanner__disclaimer'>
                {localize('Signals and grid levels are informational proposals only. They do not place trades or guarantee results.')}
            </p>
        </section>
    );
};

export default MarketScanner;
