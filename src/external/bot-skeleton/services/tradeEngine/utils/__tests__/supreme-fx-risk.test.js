import {
    getApprovedPurchaseOptions,
    getDailyRiskSnapshot,
    prepareRiskManagedTrade,
    recordRiskManagedClose,
} from '../supreme-fx-risk';

describe('SUPREME FX risk guard', () => {
    const date = new Date('2026-12-25T10:00:00');
    const account = 'VRTC123456';

    it('caps each stake at 2 percent of current demo balance', () => {
        const options = prepareRiskManagedTrade({ amount: 100, basis: 'stake' }, 1000, account, date);
        expect(options.amount).toBe(20);
        expect(options.basis).toBe('stake');
    });

    it('does not increase a smaller requested stake', () => {
        const options = prepareRiskManagedTrade({ amount: 5, basis: 'stake' }, 1000, account, date);
        expect(options.amount).toBe(5);
    });

    it.each(['VRTC123456', 'VRW123456', 'DEM123456', 'DOT123456'])(
        'allows recognized demo account prefix %s while retaining the 2 percent stake cap',
        accountId => {
            const options = prepareRiskManagedTrade({ amount: 100, basis: 'stake' }, 1000, accountId, date);
            expect(options.amount).toBe(20);
            expect(options.basis).toBe('stake');
        }
    );

    it.each(['CR123456', 'MF123456', 'UNKNOWN123', undefined, null])(
        'blocks real, unknown, or missing account identity %s',
        accountId => {
            expect(() => prepareRiskManagedTrade({ amount: 5 }, 1000, accountId, date)).toThrow(/DEMO-ONLY/);
        }
    );

    it('pauses new trades after a 4 percent realized daily loss', () => {
        recordRiskManagedClose(account, -40, 960, date);
        expect(getDailyRiskSnapshot(account, 960, date).paused).toBe(true);
        expect(() => prepareRiskManagedTrade({ amount: 5 }, 960, account, date)).toThrow(/daily loss limit reached/);
    });

    it('rejects a missing or zero balance', () => {
        expect(() => prepareRiskManagedTrade({ amount: 1 }, 0, account, date)).toThrow(/balance is unavailable/);
    });

    it('approves an unchanged stake at the final purchase boundary', () => {
        const options = getApprovedPurchaseOptions({ amount: 20, basis: 'stake' }, 1000, account, date);
        expect(options).toEqual({ amount: 20, basis: 'stake' });
    });

    it('rejects a stale proposal when the refreshed balance lowers the 2 percent cap', () => {
        expect(() =>
            getApprovedPurchaseOptions({ amount: 20, basis: 'stake' }, 500, account, date)
        ).toThrow(/approved stake is stale/);
    });

    it('rejects a real or unknown account at the final purchase boundary', () => {
        expect(() =>
            getApprovedPurchaseOptions({ amount: 5, basis: 'stake' }, 1000, 'CR123456', date)
        ).toThrow(/DEMO-ONLY/);
    });

    it('rejects a purchase after the daily realized-loss stop', () => {
        recordRiskManagedClose(account, -40, 960, date);
        expect(() =>
            getApprovedPurchaseOptions({ amount: 5, basis: 'stake' }, 960, account, date)
        ).toThrow(/daily loss limit reached/);
    });

});
