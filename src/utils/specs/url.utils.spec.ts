import { encodeUrlComponent, urlPath } from '../url.utils';

describe('url utils', () => {
    describe('encodeUrlComponent', () => {
        it.each([
            ['MEX-455c57', 'MEX-455c57'],
            ['../stats', '..%2Fstats'],
            ['%2e%2e/x', '%252e%252e%2Fx'],
            ['..\\x', '..%5Cx'],
            ['x?size=1', 'x%3Fsize%3D1'],
            ['x#', 'x%23'],
            [42, '42'],
        ])('encodes %j', (value, expected) => {
            expect(encodeUrlComponent(value)).toBe(expected);
        });

        it.each(['', '.', '..', null, undefined])('rejects %j', (value) => {
            expect(() => encodeUrlComponent(value)).toThrow();
        });
    });

    describe('urlPath', () => {
        it('encodes every interpolated value and keeps literals', () => {
            const address = '../admin';
            const id = 'A-01#';

            expect(
                urlPath`accounts/${address}/nfts/${id}?fields=a,b&size=${10}`,
            ).toBe('accounts/..%2Fadmin/nfts/A-01%23?fields=a,b&size=10');
        });

        it('encodes list items one by one and keeps commas', () => {
            const ids = ['A-01', 'B/02', 'C#03'];

            expect(urlPath`nfts?identifiers=${ids}`).toBe(
                'nfts?identifiers=A-01,B%2F02,C%2303',
            );
        });

        it.each([[[]], [['A-01', '..']], [['A-01', '']]])(
            'throws on list %j',
            (ids) => {
                expect(() => urlPath`nfts?identifiers=${ids}`).toThrow();
            },
        );

        it('throws on a dot segment', () => {
            const address = '..';

            expect(() => urlPath`accounts/${address}/tokens/count`).toThrow(
                'Invalid URL component',
            );
        });
    });
});
