/**
 * SUPREME FX risk guard for the Deriv Bot Builder.
 *
 * The current Blockly trade engine executes one contract at a time. This guard
 * caps stake size and realized daily drawdown; it does not promise profitability.
 */
import { isDemoAccount } from '@/utils/account-helpers';

const RISK_PER_TRADE = 0.02;
const MAX_DAILY_LOSS = 0.04;
const dailyAccounts = new Map();
const STORAGE_KEY = 'supreme_fx_daily_risk_v1';

const persistDailyAccounts = () => {
    try {
        if (typeof window !== 'undefined' && window.localStorage) {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(dailyAccounts.entries())));
        }
    } catch {
        // If browser storage is unavailable, this session still keeps an in-memory guard.
    }
};

const hydrateDailyAccounts = () => {
    try {
        if (typeof window !== 'undefined' && window.localStorage) {
            const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '[]');
            if (Array.isArray(saved)) saved.forEach(([key, value]) => dailyAccounts.set(key, value));
        }
    } catch {
        // Ignore malformed or blocked local storage; the in-memory guard remains active.
    }
};
hydrateDailyAccounts();

const localDayKey = (date = new Date()) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};

const getOrCreateDay = (accountId, balance, date = new Date()) => {
    const key = `${accountId}:${localDayKey(date)}`;
    if (!dailyAccounts.has(key)) {
        dailyAccounts.set(key, {
            startingBalance: Number(balance),
            realizedProfit: 0,
            tradesClosed: 0,
        });
        persistDailyAccounts();
    }
    return dailyAccounts.get(key);
};

export const prepareRiskManagedTrade = (tradeOptions, balance, accountId, date = new Date()) => {
    const numericBalance = Number(balance);
    if (!accountId || !isDemoAccount(String(accountId))) {
        throw new Error('SUPREME FX is in DEMO-ONLY mode. Connect a recognized Deriv demo account to start.');
    }
    if (!Number.isFinite(numericBalance) || numericBalance <= 0) {
        throw new Error('SUPREME FX risk guard: account balance is unavailable.');
    }
    if (tradeOptions.basis && tradeOptions.basis !== 'stake') {
        throw new Error('SUPREME FX risk guard: use Stake basis so the 2% risk cap can be enforced.');
    }

    const day = getOrCreateDay(accountId, numericBalance, date);
    const dailyLossLimit = day.startingBalance * MAX_DAILY_LOSS;
    if (day.realizedProfit <= -dailyLossLimit) {
        throw new Error('SUPREME FX daily loss limit reached (4% of starting balance). Trading is paused until the next local day.');
    }

    const maxStake = numericBalance * RISK_PER_TRADE;
    const requestedStake = Number(tradeOptions.amount);
    if (!Number.isFinite(requestedStake) || requestedStake <= 0) {
        throw new Error('SUPREME FX risk guard: trade stake must be greater than zero.');
    }

    const cappedStake = Math.floor(Math.min(requestedStake, maxStake) * 100) / 100;
    if (cappedStake <= 0) throw new Error('SUPREME FX risk guard: balance is too small for a positive stake under the 2% cap.');

    return {
        ...tradeOptions,
        basis: 'stake',
        amount: cappedStake,
    };
};

export const recordRiskManagedClose = (accountId, profit, balance, date = new Date()) => {
    if (!accountId || !Number.isFinite(Number(profit))) return;
    const day = getOrCreateDay(accountId, Number(balance), date);
    day.realizedProfit += Number(profit);
    day.tradesClosed += 1;
    persistDailyAccounts();
};

export const getDailyRiskSnapshot = (accountId, balance, date = new Date()) => {
    const day = getOrCreateDay(accountId, Number(balance), date);
    return {
        riskPerTrade: RISK_PER_TRADE,
        maxDailyLoss: MAX_DAILY_LOSS,
        startingBalance: day.startingBalance,
        realizedProfit: day.realizedProfit,
        tradesClosed: day.tradesClosed,
        dailyLossLimitAmount: day.startingBalance * MAX_DAILY_LOSS,
        paused: day.realizedProfit <= -(day.startingBalance * MAX_DAILY_LOSS),
    };
};

/**
 * Final purchase-boundary check. A proposal may have been priced against an
 * older balance, so reject it if the currently approved stake has changed.
 */
export const getApprovedPurchaseOptions = (tradeOptions, balance, accountId, date = new Date()) => {
    const approvedOptions = prepareRiskManagedTrade(tradeOptions, balance, accountId, date);
    if (approvedOptions.amount !== tradeOptions.amount) {
        throw new Error(
            'SUPREME FX: account balance changed; the approved stake is stale. Stop and restart the bot to request a fresh proposal.'
        );
    }
    return approvedOptions;
};
