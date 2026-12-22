import { Args, Query, ResolveField, Resolver } from '@nestjs/graphql';
import { UserInputError } from '@nestjs/apollo';
import { scAddress } from 'src/config';
import { LockedAssetGetterService } from '../locked-asset-factory/services/locked.asset.getter.service';
import { LockedAssetAttributesUnion } from './models/locked.assets.attributes.union';
import { DecodeAttributesArgs } from './models/proxy.args';
import { WrappedLpTokenAttributesModelV2 } from './models/wrappedLpTokenAttributes.model';
import { ProxyService } from './services/proxy.service';
import { ProxyAbiServiceV2 } from './v2/services/proxy.v2.abi.service';
import { QueryArgsValidationPipe } from 'src/helpers/validators/query.args.validation.pipe';

@Resolver(() => WrappedLpTokenAttributesModelV2)
export class WrappedLpTokenAttributesResolverV2 {
    constructor(
        private readonly proxyService: ProxyService,
        private readonly lockedAssetsGetter: LockedAssetGetterService,
        private readonly proxyAbiV2: ProxyAbiServiceV2,
    ) {}

    @ResolveField()
    async lockedAssetsAttributes(
        parent: WrappedLpTokenAttributesModelV2,
    ): Promise<typeof LockedAssetAttributesUnion> {
        const { tokenIdentifier, tokenNonce } = parent.lockedTokens;
        const [oldLockedAssetID, lockedTokenIDs] = await Promise.all([
            this.lockedAssetsGetter.getLockedTokenID(),
            this.proxyAbiV2.lockedAssetTokenID(scAddress.proxyDexAddress.v2),
        ]);

        if (tokenIdentifier === oldLockedAssetID) {
            return this.proxyService.getLockedAssetsAttributes(
                scAddress.proxyDexAddress.v2,
                tokenIdentifier,
                tokenNonce,
            );
        }
        if (!lockedTokenIDs.includes(tokenIdentifier)) {
            throw new UserInputError('Unknown locked token');
        }
        return this.proxyService.getLockedTokenAttributes(
            scAddress.proxyDexAddress.v2,
            tokenIdentifier,
            tokenNonce,
        );
    }

    @Query(() => [WrappedLpTokenAttributesModelV2])
    async wrappedLpTokenAttributesV2(
        @Args('args', new QueryArgsValidationPipe()) args: DecodeAttributesArgs,
    ): Promise<WrappedLpTokenAttributesModelV2[]> {
        return this.proxyService.getWrappedLpTokenAttributesV2(args);
    }
}
