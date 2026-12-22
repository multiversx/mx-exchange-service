import { Field, InputType } from '@nestjs/graphql';
import { ArrayMaxSize } from 'class-validator';
import { constantsConfig } from 'src/config';

@InputType()
export class DecodeAttributesModel {
    @Field() identifier: string;
    @Field() attributes: string;
}

@InputType()
export class DecodeAttributesArgs {
    @Field(() => [DecodeAttributesModel])
    @ArrayMaxSize(constantsConfig.MAX_DECODE_ATTRIBUTES_BATCH_SIZE)
    batchAttributes: Array<{
        identifier: string;
        attributes: string;
    }>;
}
