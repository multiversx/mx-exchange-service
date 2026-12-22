import { UserInputError } from '@nestjs/apollo';
import { TokenIdentifierValidationPipe } from '../token.identifier.validator';

describe('TokenIdentifierValidationPipe', () => {
    const pipe = new TokenIdentifierValidationPipe();

    it.each(['MEX-455c57', 'WEGLD-bd4d79', 'EGLDMEXFL-ef2065', 'EGLD-000000'])(
        'accepts %s',
        (value) => {
            expect(pipe.transform(value)).toBe(value);
        },
    );

    it.each([
        '../network/config#',
        'MEX-455c57/../stats',
        'MEX-455c57?size=1',
        'MEX-455c57#',
        'MEX-455c57-01',
        'EGLD',
        '',
        undefined,
        42,
        ['MEX-455c57'],
    ])('rejects %j', (value) => {
        expect(() => pipe.transform(value)).toThrow(UserInputError);
    });
});
