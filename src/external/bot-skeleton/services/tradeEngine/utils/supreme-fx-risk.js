/**
 * SUPREME FX risk guard for the Deriv Bot Builder.
 *
 * The current Blockly trade engine executes one contract at a time. This guard
 * caps stake size and realized daily drawdown; it does not promise profitability.
 */
const RISK_PER_TRADE = 0.02;
const MAX_DAILY_LOSS = 0.04;
const dailyAccounts = new Map();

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
    }
    return dailyAccounts.get(key);
};

export const prepareRiskManagedTrade = (tradeOptions, balance, accountId, date = new Date()) => {
    const numericBalance = Number(balance);
    if (!Number.isFinite(numericBalance) || numericBalance <= 0) {
        throw new Error('SUPREME FX risk guard: account balance is unavailable.');
    }
    if (!accountId) {
        throw new Error('SUPREME FX risk guard: account identity is unavailable.');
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

    return {
        ...tradeOptions,
        basis: 'stake',
        amount: Number(Math.min(requestedStake, maxStake).toFixed(2)),
    };
};

export const recordRiskManagedClose = (accountId, profit, balance, date = new Date()) => {
    if (!accountId || !Number.isFinite(Number(profit))) return;
    const day = getOrCreateDay(accountId, Number(balance), date);
    day.realizedProfit += Number(profit);
    day.tradesClosed += 1;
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
