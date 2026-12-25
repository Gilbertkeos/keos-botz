import TotalMixin from './Total';

jest.mock('../../../utils/observer', () => ({
    observer: { register: jest.fn() },
}));
jest.mock('../../../utils/error', () => ({
    createError: jest.fn((name, message) => Object.assign(new Error(message), { name })),
}));
jest.mock('@/constants/backend-error-messages', () => ({
    getLocalizedErrorMessage: jest.fn(code => code),
}));

describe('SUPREME FX session risk limits', () => {
    const Total = TotalMixin(class {});

    let engine;

    beforeEach(() => {
        engine = new Total();
    });

    it('allows trades when no session limitations are configured', () => {
        expect(() => engine.checkLimits({})).not.toThrow();
        expect(() => engine.checkLimits({ limitations: {} })).not.toThrow();
    });

    it('blocks at the configured maximum trade count', () => {
        engine.sessionRuns = 3;
        expect(() => engine.checkLimits({ limitations: { maxTrades: 3 } })).toThrow('MaxTradesReached');
    });

    it('blocks when session profit reaches the configured maximum loss', () => {
        engine.sessionProfit = -25;
        expect(() => engine.checkLimits({ limitations: { maxLoss: 25 } })).toThrow('MaxLossReached');
    });

    it.each([NaN, Infinity, -1, 1.5, '3'])(
        'rejects an invalid max-trades setting: %s',
        maxTrades => {
            expect(() => engine.checkLimits({ limitations: { maxTrades } })).toThrow(
                'SUPREME FX: invalid session max-trades limit.'
            );
        }
    );

    it.each([NaN, Infinity, -1, '25'])(
        'rejects an invalid max-loss setting: %s',
        maxLoss => {
            expect(() => engine.checkLimits({ limitations: { maxLoss } })).toThrow(
                'SUPREME FX: invalid session max-loss limit.'
            );
        }
    );

    it('treats zero limits as disabled', () => {
        expect(() => engine.checkLimits({ limitations: { maxTrades: 0, maxLoss: 0 } })).not.toThrow();
    });
});
