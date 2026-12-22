import { UserInputError } from '@nestjs/apollo';
import { scAddress } from 'src/config';
import { FarmVersion } from 'src/modules/farm/models/farm.model';
import { farmsAddresses, farmVersion } from 'src/utils/farm.utils';
import { tokenIdentifier } from 'src/utils/token.converters';
import { ProxyService } from '../services/proxy.service';
import { WrappedFarmTokenResolverV2 } from '../wrappedFarm.token.v2.resolver';
import { WrappedLpTokenAttributesResolverV2 } from '../wrappedLp.token.v2.resolver';

const CRAFTED = '../../../stats#';
const LKMEX = 'LKMEX-aab910';
const XMEX = 'XMEX-fda355';
const WRAPPED_LP = 'WLPXMEX-dc4e25';

describe('Lookups of token IDs decoded from client attributes', () => {
    describe('ProxyService.getFarmTokenAttributes', () => {
        const apiService = { getNftAttributesByTokenIdentifier: jest.fn() };
        const cacheService = { get: jest.fn(), set: jest.fn() };
        const farmAbi = { getFarmAddressByFarmTokenID: jest.fn() };
        const service = new ProxyService(
            null,
            null,
            null,
            null,
            farmAbi as any,
            apiService as any,
            null,
            cacheService as any,
            null,
        );

        beforeEach(() => jest.clearAllMocks());

        it('rejects an unknown farm token without an upstream call', async () => {
            farmAbi.getFarmAddressByFarmTokenID.mockResolvedValue(undefined);

            await expect(
                service.getFarmTokenAttributes(
                    scAddress.proxyDexAddress.v2,
                    CRAFTED,
                    1,
                ),
            ).rejects.toThrow(UserInputError);
            expect(
                apiService.getNftAttributesByTokenIdentifier,
            ).not.toHaveBeenCalled();
        });

        it('still resolves a known farm token', async () => {
            const farmAddress = farmsAddresses().find(
                (address) => farmVersion(address) === FarmVersion.V2,
            );
            farmAbi.getFarmAddressByFarmTokenID.mockResolvedValue(farmAddress);
            cacheService.get.mockResolvedValue({ rewardPerShare: '1' });

            const result = await service.getFarmTokenAttributes(
                scAddress.proxyDexAddress.v2,
                'XMEXFARM-abcdef',
                1,
            );

            expect(result).toMatchObject({ rewardPerShare: '1' });
        });
    });

    describe('WrappedLpTokenAttributesResolverV2.lockedAssetsAttributes', () => {
        const proxyService = {
            getLockedAssetsAttributes: jest.fn().mockResolvedValue('old'),
            getLockedTokenAttributes: jest.fn().mockResolvedValue('new'),
        };
        const resolver = new WrappedLpTokenAttributesResolverV2(
            proxyService as any,
            { getLockedTokenID: jest.fn().mockResolvedValue(LKMEX) } as any,
            {
                lockedAssetTokenID: jest.fn().mockResolvedValue([XMEX]),
            } as any,
        );
        const parent = (id: string): any => ({
            lockedTokens: { tokenIdentifier: id, tokenNonce: 1 },
        });

        beforeEach(() => jest.clearAllMocks());

        it('rejects an unknown locked token without an upstream call', async () => {
            await expect(
                resolver.lockedAssetsAttributes(parent(CRAFTED)),
            ).rejects.toThrow('Unknown locked token');
            expect(
                proxyService.getLockedAssetsAttributes,
            ).not.toHaveBeenCalled();
            expect(
                proxyService.getLockedTokenAttributes,
            ).not.toHaveBeenCalled();
        });

        it('resolves the old locked asset and proxy locked tokens', async () => {
            await expect(
                resolver.lockedAssetsAttributes(parent(LKMEX)),
            ).resolves.toBe('old');
            await expect(
                resolver.lockedAssetsAttributes(parent(XMEX)),
            ).resolves.toBe('new');
        });
    });

    describe('WrappedFarmTokenResolverV2.lockedLpProxyTokenAttributes', () => {
        const apiService = {
            getNftByTokenIdentifier: jest
                .fn()
                .mockResolvedValue({ attributes: 'AA==', identifier: 'x' }),
        };
        const proxyService = {
            decodeWrappedLpTokenAttributesV2: jest.fn().mockReturnValue('lp'),
        };
        const resolver = new WrappedFarmTokenResolverV2(
            proxyService as any,
            apiService as any,
            {
                wrappedLpTokenID: jest.fn().mockResolvedValue(WRAPPED_LP),
            } as any,
        );
        const parent = (id: string): any => ({
            proxyFarmingToken: { tokenIdentifier: id, tokenNonce: 1 },
        });

        beforeEach(() => jest.clearAllMocks());

        it('returns null for a non wrapped LP token without an upstream call', async () => {
            await expect(
                resolver.lockedLpProxyTokenAttributes(parent(CRAFTED)),
            ).resolves.toBeNull();
            expect(apiService.getNftByTokenIdentifier).not.toHaveBeenCalled();
        });

        it('looks up the wrapped LP token', async () => {
            await expect(
                resolver.lockedLpProxyTokenAttributes(parent(WRAPPED_LP)),
            ).resolves.toBe('lp');
            expect(apiService.getNftByTokenIdentifier).toHaveBeenCalledWith(
                scAddress.proxyDexAddress.v2,
                tokenIdentifier(WRAPPED_LP, 1),
            );
        });
    });
});
