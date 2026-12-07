import { Inject, Injectable } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { RedisPubSub } from 'graphql-redis-subscriptions';
import { WINSTON_MODULE_PROVIDER } from 'nest-winston';
import { ApiConfigService } from 'src/helpers/api.config.service';
import { delay } from 'src/helpers/helpers';
import { AnalyticsHistoricSetterService } from 'src/modules/analytics/services/analytics.historic.setter.service';
import { TokenService } from 'src/modules/tokens/services/token.service';
import { PerformanceProfiler } from 'src/utils/performance.profiler';
import { Logger } from 'winston';
import { AnalyticsQueryService } from '../analytics/services/analytics.query.service';
import { PUB_SUB } from '../redis.pubSub.module';
import { RouterAbiService } from 'src/modules/router/services/router.abi.service';
import { Lock } from '@multiversx/sdk-nestjs-common';
import { constantsConfig } from 'src/config';
import { HistoricDataModel } from 'src/modules/analytics/models/analytics.model';
import BigNumber from 'bignumber.js';
import { PairComputeService } from 'src/modules/pair/services/pair.compute.service';
import moment from 'moment';

@Injectable()
export class AnalyticsHistoricCacheWarmerService {
    constructor(
        private readonly analyticsQuery: AnalyticsQueryService,
        private readonly tokenService: TokenService,
        private readonly routerAbi: RouterAbiService,
        private readonly pairCompute: PairComputeService,
        private readonly analyticsHistoricSetter: AnalyticsHistoricSetterService,
        private readonly apiConfig: ApiConfigService,
        @Inject(PUB_SUB) private pubSub: RedisPubSub,
        @Inject(WINSTON_MODULE_PROVIDER) protected readonly logger: Logger,
    ) {}

    @Cron(CronExpression.EVERY_5_MINUTES)
    @Lock({ name: 'updateHistoricTokensData', verbose: true })
    async updateHistoricTokensData(): Promise<void> {
        if (!this.apiConfig.isAWSTimestreamRead()) {
            return;
        }

        const tokens = await this.tokenService.getUniqueTokenIDs(false);
        this.logger.info('Start refresh tokens analytics');
        const profiler = new PerformanceProfiler();
        for (const tokenID of tokens) {
            const priceUSD24h = await this.analyticsQuery.getValues24h({
                series: tokenID,
                metric: 'priceUSD',
            });
            await delay(constantsConfig.ANALYTICS_QUERY_DELAY);
            const priceUSDCompleteValues =
                await this.analyticsQuery.getLatestCompleteValues({
                    series: tokenID,
                    metric: 'priceUSD',
                });
            await delay(constantsConfig.ANALYTICS_QUERY_DELAY);
            const lockedValueUSD24h = await this.analyticsQuery.getValues24h({
                series: tokenID,
                metric: 'lockedValueUSD',
            });
            await delay(constantsConfig.ANALYTICS_QUERY_DELAY);
            const lockedValueUSDCompleteValues =
                await this.analyticsQuery.getLatestCompleteValues({
                    series: tokenID,
                    metric: 'lockedValueUSD',
                });
            await delay(constantsConfig.ANALYTICS_QUERY_DELAY);
            const volumeUSD24hSum = await this.analyticsQuery.getValues24hSum({
                series: tokenID,
                metric: 'volumeUSD',
            });
            await delay(constantsConfig.ANALYTICS_QUERY_DELAY);
            const volumeUSDCompleteValuesSum =
                await this.analyticsQuery.getSumCompleteValues({
                    series: tokenID,
                    metric: 'volumeUSD',
                });
            await delay(constantsConfig.ANALYTICS_QUERY_DELAY);

            const cachedKeys = await Promise.all([
                this.analyticsHistoricSetter.setValues24h(
                    tokenID,
                    'priceUSD',
                    priceUSD24h,
                ),
                this.analyticsHistoricSetter.setLatestCompleteValues(
                    tokenID,
                    'priceUSD',
                    priceUSDCompleteValues,
                ),
                this.analyticsHistoricSetter.setValues24h(
                    tokenID,
                    'lockedValueUSD',
                    lockedValueUSD24h,
                ),
                this.analyticsHistoricSetter.setLatestCompleteValues(
                    tokenID,
                    'lockedValueUSD',
                    lockedValueUSDCompleteValues,
                ),
                this.analyticsHistoricSetter.setValues24hSum(
                    tokenID,
                    'volumeUSD',
                    volumeUSD24hSum,
                ),
                this.analyticsHistoricSetter.setSumCompleteValues(
                    tokenID,
                    'volumeUSD',
                    volumeUSDCompleteValuesSum,
                ),
            ]);
            await this.deleteCacheKeys(cachedKeys);
        }
        profiler.stop();
        this.logger.info(
            `Finish refresh tokens analytics in ${profiler.duration}`,
        );
    }

    @Cron(CronExpression.EVERY_10_MINUTES)
    @Lock({ name: 'updateHistoricPairsData', verbose: true })
    async updateHistoricPairsData(): Promise<void> {
        if (!this.apiConfig.isAWSTimestreamRead()) {
            return;
        }

        const pairsAddresses = await this.routerAbi.pairsAddress();
        this.logger.info('Start refresh pairs analytics');
        const profiler = new PerformanceProfiler();

        const pairsLockedValueUSD24h: Record<string, HistoricDataModel[]> = {};
        const timestampsSet24h = new Set<string>();

        const pairsLockedValueUSDCompleteValues: Record<
            string,
            HistoricDataModel[]
        > = {};
        const timestampsSetCompleteValues = new Set<string>();

        const startTime = moment().utc().unix();

        for (const pairAddress of pairsAddresses) {
            const currentLockedValueUSD = await this.pairCompute.lockedValueUSD(
                pairAddress,
            );

            const lockedValueUSD24h = await this.analyticsQuery.getValues24h({
                series: pairAddress,
                metric: 'lockedValueUSD',
                time: startTime.toString(),
            });

            if (
                new BigNumber(currentLockedValueUSD).isGreaterThanOrEqualTo(100)
            ) {
                pairsLockedValueUSD24h[pairAddress] = lockedValueUSD24h;
                lockedValueUSD24h.forEach((dp) =>
                    timestampsSet24h.add(dp.timestamp),
                );
            }

            await delay(constantsConfig.ANALYTICS_QUERY_DELAY);
            const firstTokenPrice24h = await this.analyticsQuery.getValues24h({
                series: pairAddress,
                metric: 'firstTokenPrice',
            });
            await delay(constantsConfig.ANALYTICS_QUERY_DELAY);
            const secondTokenPrice24h = await this.analyticsQuery.getValues24h({
                series: pairAddress,
                metric: 'secondTokenPrice',
            });
            await delay(constantsConfig.ANALYTICS_QUERY_DELAY);
            const lockedValueUSDCompleteValues =
                await this.analyticsQuery.getLatestCompleteValues({
                    series: pairAddress,
                    metric: 'lockedValueUSD',
                });

            if (
                new BigNumber(currentLockedValueUSD).isGreaterThanOrEqualTo(100)
            ) {
                pairsLockedValueUSDCompleteValues[pairAddress] =
                    lockedValueUSDCompleteValues;
                lockedValueUSDCompleteValues.forEach((dp) =>
                    timestampsSetCompleteValues.add(dp.timestamp),
                );
            }

            await delay(constantsConfig.ANALYTICS_QUERY_DELAY);
            const feesUSD = await this.analyticsQuery.getValues24hSum({
                series: pairAddress,
                metric: 'feesUSD',
            });
            await delay(constantsConfig.ANALYTICS_QUERY_DELAY);
            const volumeUSD24hSum = await this.analyticsQuery.getValues24hSum({
                series: pairAddress,
                metric: 'volumeUSD',
            });
            await delay(constantsConfig.ANALYTICS_QUERY_DELAY);
            const volumeUSDCompleteValuesSum =
                await this.analyticsQuery.getSumCompleteValues({
                    series: pairAddress,
                    metric: 'volumeUSD',
                });
            await delay(constantsConfig.ANALYTICS_QUERY_DELAY);
            const feesUSDCompleteValuesSum =
                await this.analyticsQuery.getSumCompleteValues({
                    series: pairAddress,
                    metric: 'feesUSD',
                });
            await delay(constantsConfig.ANALYTICS_QUERY_DELAY);
            const firstTokenPriceCompleteValues =
                await this.analyticsQuery.getLatestCompleteValues({
                    series: pairAddress,
                    metric: 'firstTokenPrice',
                });
            await delay(constantsConfig.ANALYTICS_QUERY_DELAY);
            const secondTokenPriceCompleteValues =
                await this.analyticsQuery.getLatestCompleteValues({
                    series: pairAddress,
                    metric: 'secondTokenPrice',
                });
            await delay(constantsConfig.ANALYTICS_QUERY_DELAY);

            const cachedKeys = await Promise.all([
                this.analyticsHistoricSetter.setValues24h(
                    pairAddress,
                    'lockedValueUSD',
                    lockedValueUSD24h,
                ),
                this.analyticsHistoricSetter.setLatestCompleteValues(
                    pairAddress,
                    'lockedValueUSD',
                    lockedValueUSDCompleteValues,
                ),
                this.analyticsHistoricSetter.setValues24hSum(
                    pairAddress,
                    'feesUSD',
                    feesUSD,
                ),
                this.analyticsHistoricSetter.setValues24hSum(
                    pairAddress,
                    'volumeUSD',
                    volumeUSD24hSum,
                ),
                this.analyticsHistoricSetter.setSumCompleteValues(
                    pairAddress,
                    'volumeUSD',
                    volumeUSDCompleteValuesSum,
                ),
                this.analyticsHistoricSetter.setSumCompleteValues(
                    pairAddress,
                    'feesUSD',
                    feesUSDCompleteValuesSum,
                ),
                this.analyticsHistoricSetter.setValues24h(
                    pairAddress,
                    'firstTokenPrice',
                    firstTokenPrice24h,
                ),
                this.analyticsHistoricSetter.setValues24h(
                    pairAddress,
                    'secondTokenPrice',
                    secondTokenPrice24h,
                ),
                this.analyticsHistoricSetter.setLatestCompleteValues(
                    pairAddress,
                    'firstTokenPrice',
                    firstTokenPriceCompleteValues,
                ),
                this.analyticsHistoricSetter.setLatestCompleteValues(
                    pairAddress,
                    'secondTokenPrice',
                    secondTokenPriceCompleteValues,
                ),
            ]);
            await this.deleteCacheKeys(cachedKeys);
        }

        const allPairsVolumeUSDCompleteValuesSum =
            await this.analyticsQuery.getSumCompleteValues({
                series: 'erd1%',
                metric: 'volumeUSD',
            });
        await delay(constantsConfig.ANALYTICS_QUERY_DELAY);
        const allPairsVolumeUSD24hSum =
            await this.analyticsQuery.getValues24hSum({
                series: 'erd1%',
                metric: 'volumeUSD',
            });

        const totalLockedValueUSD24h: HistoricDataModel[] = Array.from(
            timestampsSet24h,
        )
            .sort()
            .map((timestamp) => {
                let totalValue = new BigNumber(0);
                Object.values(pairsLockedValueUSD24h).forEach((pairData) => {
                    const dataPoint = pairData.find(
                        (dp) => dp.timestamp === timestamp,
                    );
                    if (dataPoint?.value) {
                        totalValue = totalValue.plus(dataPoint.value);
                    }
                });
                return {
                    timestamp,
                    value: totalValue.toFixed(),
                };
            });

        const totalLockedValueUSD: HistoricDataModel[] = Array.from(
            timestampsSetCompleteValues,
        )
            .sort()
            .map((timestamp) => {
                let totalValue = new BigNumber(0);
                Object.values(pairsLockedValueUSDCompleteValues).forEach(
                    (pairData) => {
                        const dataPoint = pairData.find(
                            (dp) => dp.timestamp === timestamp,
                        );
                        if (dataPoint?.value) {
                            totalValue = totalValue.plus(dataPoint.value);
                        }
                    },
                );
                return {
                    timestamp,
                    value: totalValue.toFixed(),
                };
            });

        const factoryKeys = await Promise.all([
            this.analyticsHistoricSetter.setSumCompleteValues(
                'factory',
                'volumeUSD',
                allPairsVolumeUSDCompleteValuesSum,
            ),
            this.analyticsHistoricSetter.setValues24hSum(
                'factory',
                'volumeUSD',
                allPairsVolumeUSD24hSum,
            ),
            this.analyticsHistoricSetter.setLatestCompleteValues(
                'factory',
                'totalLockedValueUSD',
                totalLockedValueUSD,
            ),
            this.analyticsHistoricSetter.setValues24h(
                'factory',
                'totalLockedValueUSD',
                totalLockedValueUSD24h,
            ),
        ]);

        await this.deleteCacheKeys(factoryKeys);

        profiler.stop();
        this.logger.info(
            `Finish refresh pairs analytics in ${profiler.duration}`,
        );
    }

    private async deleteCacheKeys(invalidatedKeys: string[]) {
        await this.pubSub.publish('deleteCacheKeys', invalidatedKeys);
    }
}
