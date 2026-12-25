import { sendRiskManagedPurchase } from '../supreme-fx-purchase';
import { recordRiskManagedClose } from '../supreme-fx-risk';

describe('SUPREME FX final purchase boundary', () => {
    const date = new Date('2026-12-26T10:00:00');
    const demoAccount = 'VRTC900001';
    const makeArgs = overrides => ({
        tradeOptions: { amount: 20, basis: 'stake' },
        balance: 1000,
        accountId: demoAccount,
        checkLimits: jest.fn(),
        send: jest.fn(() => Promise.resolve({ buy: { contract_id: 123 } })),
        ...overrides,
    });

    it('sends only after demo, 2% stake, and session checks pass', async () => {
        const args = makeArgs();
        const result = await sendRiskManagedPurchase(args);
        expect(args.checkLimits).toHaveBeenCalledTimes(1);
        expect(args.send).toHaveBeenCalledTimes(1);
        expect(result.buy.contract_id).toBe(123);
    });

    it.each(['CR900001', 'UNKNOWN900001', undefined])(
        'does not send for real, unknown, or missing account identity (%s)',
        accountId => {
            const args = makeArgs({ accountId });
            expect(() => sendRiskManagedPurchase(args)).toThrow(/DEMO-ONLY/);
            expect(args.send).not.toHaveBeenCalled();
            expect(args.checkLimits).not.toHaveBeenCalled();
        }
    );

    it('does not send when the requested stake exceeds the fresh 2% cap', () => {
        const args = makeArgs({ tradeOptions: { amount: 21, basis: 'stake' } });
        expect(() => sendRiskManagedPurchase(args)).toThrow(/stake is stale/);
        expect(args.send).not.toHaveBeenCalled();
    });

    it('does not send when the daily realized-loss stop is active', () => {
        recordRiskManagedClose(demoAccount, -40, 960, date);
        const args = makeArgs({ balance: 960, date });
        expect(() => sendRiskManagedPurchase(args)).toThrow(/daily loss limit reached/);
        expect(args.send).not.toHaveBeenCalled();
    });

    it('does not send when the session limit check rejects', () => {
        const args = makeArgs({ checkLimits: () => { throw new Error('session limit'); } });
        expect(() => sendRiskManagedPurchase(args)).toThrow('session limit');
        expect(args.send).not.toHaveBeenCalled();
    });
});
