const mockSend = jest.fn();
const mockPrepareRiskManagedTrade = jest.fn();
const mockContractStatus = jest.fn();
const mockLog = jest.fn();
const mockInfo = jest.fn();
const mockDispatch = jest.fn();
const mockPurchaseSuccessful = jest.fn(() => ({ type: 'PURCHASE_SUCCESSFUL' }));
const mockDoUntilDone = jest.fn(action => Promise.resolve().then(action));
const mockTradeOptionToBuy = jest.fn(() => ({ amount: 10, basis: 'stake', contract_type: 'CALL' }));

jest.mock('../../api/api-base', () => ({ api_base: { api: { send: mockSend } } }));
jest.mock('../utils/broadcast', () => ({
    contractStatus: (...args) => mockContractStatus(...args),
    info: (...args) => mockInfo(...args),
    log: (...args) => mockLog(...args),
}));
jest.mock('../utils/helpers', () => ({
    doUntilDone: (...args) => mockDoUntilDone(...args),
    getUUID: jest.fn(),
    recoverFromError: jest.fn(),
    tradeOptionToBuy: (...args) => mockTradeOptionToBuy(...args),
}));
jest.mock('../utils/supreme-fx-risk', () => ({
    prepareRiskManagedTrade: (...args) => mockPrepareRiskManagedTrade(...args),
}));
jest.mock('./state/actions', () => ({
    purchaseSuccessful: (...args) => mockPurchaseSuccessful(...args),
}));
jest.mock('./state/constants', () => ({ BEFORE_PURCHASE: 'BEFORE_PURCHASE' }));
jest.mock('../../../constants/messages', () => ({ LogTypes: { PURCHASE: 'PURCHASE' } }));

const PurchaseFactory = require('./Purchase').default;

const createPurchase = () => {
    const Purchase = PurchaseFactory(class {});
    const instance = new Purchase();
    instance.store = {
        getState: () => ({ scope: 'BEFORE_PURCHASE' }),
        dispatch: mockDispatch,
    };
    instance.tradeOptions = { amount: 10, basis: 'stake' };
    instance.getBalance = jest.fn(() => 1000);
    instance.accountInfo = { loginid: 'VRTC123456' };
    instance.checkLimits = jest.fn();
    instance.options = { timeMachineEnabled: false };
    instance.is_proposal_subscription_required = false;
    instance.updateAndReturnTotalRuns = jest.fn(() => 1);
    return instance;
};

describe('SUPREME FX purchase boundary', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockPrepareRiskManagedTrade.mockImplementation(options => options);
        mockSend.mockResolvedValue({
            buy: { transaction_id: 11, contract_id: 22, buy_price: 10 },
        });
    });

    it('does not send a buy request when the demo/risk guard rejects the purchase', async () => {
        mockPrepareRiskManagedTrade.mockImplementation(() => {
            throw new Error('DEMO-ONLY');
        });
        const instance = createPurchase();

        await expect(instance.purchase('CALL')).rejects.toThrow('DEMO-ONLY');
        expect(mockSend).not.toHaveBeenCalled();
    });

    it('does not buy a stale proposal when the risk-approved stake differs', async () => {
        mockPrepareRiskManagedTrade.mockReturnValue({ amount: 20, basis: 'stake' });
        const instance = createPurchase();

        await expect(instance.purchase('CALL')).rejects.toThrow(/stake is stale/);
        expect(mockSend).not.toHaveBeenCalled();
    });

    it('checks limits and the risk guard before sending an approved demo buy request', async () => {
        const instance = createPurchase();

        await instance.purchase('CALL');

        expect(mockPrepareRiskManagedTrade).toHaveBeenCalledWith(
            instance.tradeOptions,
            1000,
            'VRTC123456',
            expect.any(Date)
        );
        expect(instance.checkLimits).toHaveBeenCalledWith(instance.tradeOptions);
        expect(mockSend).toHaveBeenCalledWith({
            amount: 10,
            basis: 'stake',
            contract_type: 'CALL',
        });
        expect(instance.contractId).toBe(22);
        expect(mockDispatch).toHaveBeenCalledWith({ type: 'PURCHASE_SUCCESSFUL' });
    });
});
