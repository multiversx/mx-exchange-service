import { IsValidSeriesConstraint } from '../series.validator';

describe('IsValidSeriesConstraint', () => {
    const constraint = new IsValidSeriesConstraint();

    it.each([
        'erd1qqqqqqqqqqqqqpgqq66xk9gfr4esuhem3jru86wg5hvp33a62jps2fy57p',
        'MEX-455c57',
        'EGLDMEXLP-2b5d81',
        'factory',
    ])('accepts %s', (series) => {
        expect(constraint.validate(series)).toBe(true);
    });

    it.each(['../x-y', 'x-y', 'MEX-abc', 'MEX-455c57/../x', 'EGLD', ''])(
        'rejects %j',
        (series) => {
            expect(constraint.validate(series)).toBe(false);
        },
    );
});
