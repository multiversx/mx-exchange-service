import { UseGuards } from '@nestjs/common';
import { Args, Query, ResolveField, Resolver } from '@nestjs/graphql';
import { tokenCollection } from 'src/utils/token.converters';
import { NativeAuthGuard } from '../auth/native.auth.guard';
import { DecodeAttributesArgs } from '../proxy/models/proxy.args';
import {
    LockedTokenAttributesModel,
    LpProxyTokenAttributesModel,
} from './models/simple.lock.model';
import { SimpleLockService } from './services/simple.lock.service';
import { QueryArgsValidationPipe } from 'src/helpers/validators/query.args.validation.pipe';

@Resolver(LpProxyTokenAttributesModel)
export class LockedLpTokenResolver {
    constructor(private readonly simpleLockService: SimpleLockService) {}

    @ResolveField()
    async firstTokenLockedAttributes(
        parent: LpProxyTokenAttributesModel,
    ): Promise<LockedTokenAttributesModel> {
        if (parent.firstTokenLockedNonce === 0) {
            return null;
        }
        return this.simpleLockService.getLockedTokenAttributes(
            tokenCollection(parent.identifier),
            parent.firstTokenLockedNonce,
        );
    }

    @ResolveField()
    async secondTokenLockedAttributes(
        parent: LpProxyTokenAttributesModel,
    ): Promise<LockedTokenAttributesModel> {
        if (parent.secondTokenLockedNonce === 0) {
            return null;
        }
        return this.simpleLockService.getLockedTokenAttributes(
            tokenCollection(parent.identifier),
            parent.secondTokenLockedNonce,
        );
    }

    @UseGuards(NativeAuthGuard)
    @Query(() => [LpProxyTokenAttributesModel])
    async lpProxyTokenAttributes(
        @Args('args', new QueryArgsValidationPipe()) args: DecodeAttributesArgs,
    ): Promise<LpProxyTokenAttributesModel[]> {
        return this.simpleLockService.decodeBatchLpTokenProxyAttributes(args);
    }
}
