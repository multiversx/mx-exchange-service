import { Logger } from 'winston';
import { EnergyAbiService } from 'src/modules/energy/services/energy.abi.service';
import { FeesCollectorModel } from 'src/modules/fees-collector/models/fees-collector.model';
import { FeesCollectorAbiService } from 'src/modules/fees-collector/services/fees-collector.abi.service';
import { ContextGetterService } from 'src/services/context/context.getter.service';
import { MXApiService } from 'src/services/multiversx-communication/mx.api.service';
import { WeekTimekeepingModel } from 'src/submodules/week-timekeeping/models/week-timekeeping.model';
import { StateSyncService } from '../services/state.sync.service';
import { FeesCollectorSyncService } from '../services/sync/fees-collector.sync.service';
import { WeeklyRewardsSyncService } from '../services/sync/weekly-rewards.sync.service';

describe('FeesCollectorSyncService', () => {
    const onChain = {
        allTokens: ['MEX-123456', 'WEGLD-123456'],
        knownContracts: ['erd1known'],
        lockedTokensPerEpoch: '86400000',
        lockedTokensPerBlock: '600',
    };

    const time = new WeekTimekeepingModel({
        currentWeek: 10,
        startEpochForWeek: 70,
    });

    let service: FeesCollectorSyncService;
    let weeklyRewardsSync: WeeklyRewardsSyncService;

    beforeEach(() => {
        const feesCollectorAbi = {
            getAllTokensRaw: async () => onChain.allTokens,
            getKnownContractsRaw: async () => onChain.knownContracts,
            getLockedTokensPerEpochRaw: async () =>
                onChain.lockedTokensPerEpoch,
            getLastLockedTokensAddWeekRaw: async () => 10,
            getAccumulatedFeesRaw: async () => '5',
            getRewardsClaimedRaw: async () => '1',
        };

        weeklyRewardsSync = {
            getWeekTimekeeping: async () => time,
            getLastGlobalUpdateWeek: async () => 10,
            getGlobalInfoWeeklyModels: async () => [],
        } as unknown as WeeklyRewardsSyncService;

        service = new FeesCollectorSyncService(
            feesCollectorAbi as unknown as FeesCollectorAbiService,
            {
                lockedTokenID: async () => 'XMEX-123456',
            } as unknown as EnergyAbiService,
            {
                getStats: async () => ({ roundsPerEpoch: 144000 }),
            } as unknown as MXApiService,
            {
                getCurrentEpoch: async () => 71,
                getBlocksCountInEpoch: async () => 100,
            } as unknown as ContextGetterService,
            weeklyRewardsSync,
            { debug: jest.fn() } as unknown as Logger,
        );
    });

    it('should populate the fees collector with on-chain values', async () => {
        const feesCollector = await service.populateFeesCollector();

        expect(feesCollector).toMatchObject({
            ...onChain,
            lockedTokenId: 'XMEX-123456',
            time,
            endWeek: 10,
        });
    });

    it('should replace stale state values on refresh', async () => {
        const stateSync: StateSyncService = Object.assign(
            Object.create(StateSyncService.prototype),
            { feesCollectorSync: service, weeklyRewardsSync },
        );

        const updates = await stateSync.getFeesCollectorFeesAndWeeklyRewards(
            new FeesCollectorModel({
                address: 'erd1feescollector',
                lockedTokenId: 'XMEX-123456',
                allTokens: ['OLD-123456'],
                knownContracts: [],
                lockedTokensPerEpoch: '115197120',
                lockedTokensPerBlock: '799',
            }),
        );

        expect(updates).toMatchObject(onChain);
        expect(
            updates.accumulatedFees.map(({ tokenID, amount }) => [
                tokenID,
                amount,
            ]),
        ).toEqual([
            ['MEX-123456', '5'],
            ['WEGLD-123456', '5'],
            // 600 per block * 200 blocks
            ['MintedXMEX-123456', '120000'],
        ]);
    });
});
