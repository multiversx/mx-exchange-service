import { ArgumentMetadata } from '@nestjs/common';
import { GqlParamtype } from '@nestjs/graphql/dist/enums/gql-paramtype.enum';
import { GraphQLError } from 'graphql';
import { constantsConfig } from 'src/config';
import { QueryArgsValidationPipe } from 'src/helpers/validators/query.args.validation.pipe';
import { DecodeAttributesArgs } from '../models/proxy.args';

const metadata = {
    type: GqlParamtype.ARGS,
    metatype: DecodeAttributesArgs,
    data: 'args',
} as unknown as ArgumentMetadata;

const batch = (size: number) => ({
    batchAttributes: Array.from({ length: size }, (_, index) => ({
        identifier: `WLPXMEX-dc4e25-${index}`,
        attributes: 'AA==',
    })),
});

describe('DecodeAttributesArgs batch size', () => {
    const pipe = new QueryArgsValidationPipe();
    const maxSize = constantsConfig.MAX_DECODE_ATTRIBUTES_BATCH_SIZE;

    it('accepts a batch at the limit', async () => {
        const args = await pipe.transform(batch(maxSize), metadata);

        expect(args.batchAttributes).toHaveLength(maxSize);
        expect(args.batchAttributes[0]).toEqual({
            identifier: 'WLPXMEX-dc4e25-0',
            attributes: 'AA==',
        });
    });

    it('rejects a batch over the limit as bad user input', async () => {
        await expect(
            pipe.transform(batch(maxSize + 1), metadata),
        ).rejects.toMatchObject({
            constructor: GraphQLError,
            extensions: { code: 'BAD_USER_INPUT' },
        });
    });
});
