import { UserInputError } from '@nestjs/apollo';
import { SimpleLockService } from '../services/simple.lock.service';

describe('SimpleLockService.getFarmTokenAttributes', () => {
    it('rejects an unknown farm token without an upstream call', async () => {
        const apiService = { getNftAttributesByTokenIdentifier: jest.fn() };
        const farmAbi = {
            getFarmAddressByFarmTokenID: jest.fn().mockResolvedValue(undefined),
        };
        const service = new SimpleLockService(
            null,
            null,
            farmAbi as any,
            null,
            apiService as any,
            { get: jest.fn(), set: jest.fn() } as any,
        );

        await expect(
            service.getFarmTokenAttributes(
                '../../../stats#',
                1,
                'erd1qqqqqqqqqqqqqpgq0tajepcazernwt74820t8ef7t28vjfgukp2sw239f3',
            ),
        ).rejects.toThrow(UserInputError);
        expect(
            apiService.getNftAttributesByTokenIdentifier,
        ).not.toHaveBeenCalled();
    });
});
