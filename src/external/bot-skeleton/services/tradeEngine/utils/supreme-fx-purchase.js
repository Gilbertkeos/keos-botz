import { prepareRiskManagedTrade } from './supreme-fx-risk';

/**
 * Final purchase boundary. Re-evaluate account identity, balance, daily stop,
 * and session limits immediately before invoking the API send callback.
 * The callback is never invoked when any guard rejects the purchase.
 */
export const sendRiskManagedPurchase = ({
    tradeOptions,
    balance,
    accountId,
    checkLimits,
    send,
    date = new Date(),
}) => {
    const approvedOptions = prepareRiskManagedTrade(tradeOptions, balance, accountId, date);

    if (approvedOptions.amount !== tradeOptions.amount) {
        throw new Error(
            'SUPREME FX: account balance changed; the approved stake is stale. Stop and restart the bot to request a fresh proposal.'
        );
    }

    checkLimits();
    return send();
};
