import { ApiModuleOptions, ApiService } from '@multiversx/sdk-nestjs-http';
import {
    RecordingServer,
    startRecordingServer,
    startRedirectServer,
} from 'test/helpers/recording.server';
import { XoxnoAggregatorService } from 'src/modules/auto-router/services/xoxno-aggregator.service';
import { CurrencyConverterService } from 'src/modules/currency-converter/services/currency.converter.service';
import { DustConverterService } from 'src/modules/dust-converter/services/dust.converter.service';
import { MXApiService } from '../mx.api.service';
import { MXDataApiService } from '../mx.data.api.service';
import { MXGatewayService } from '../mx.gateway.service';
import { MXProxyService } from '../mx.proxy.service';
import { XPortalApiService } from '../mx.xportal.api.service';

const ADDRESS =
    'erd1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq6gq4hu';
const logger: any = { error: jest.fn(), warn: jest.fn(), info: jest.fn() };

const apiConfig = (url: string): any => ({
    getApiUrl: () => url,
    getGatewayUrl: () => url,
    getMXDataApiURL: () => url,
    getXoxnoApiUrl: () => url,
    getXoxnoReferralID: () => undefined,
    getOpenExchangeRateUrl: () => url,
    getOpenExchangeRateAppID: () => 'app',
    getNotificationsApiUrl: () => url,
    getNotificationsApiKey: () => 'key',
    getKeepAliveTimeoutDownstream: () => 1000,
});

const apiService = () =>
    new ApiService(
        new ApiModuleOptions({ axiosTimeout: 1000, rateLimiterSecret: 's' }),
        {
            setApiConcurrentRequests: jest.fn(),
            setExternalCall: jest.fn(),
        } as any,
    );

describe('Outbound clients do not follow redirects', () => {
    let target: RecordingServer;
    let redirect: RecordingServer;

    beforeEach(async () => {
        target = await startRecordingServer('{}');
        redirect = await startRedirectServer(`${target.url}/latest/meta-data/`);
    });

    afterEach(async () => {
        expect(redirect.requests).toHaveLength(1);
        expect(target.requests).toEqual([]);
        await redirect.close();
        await target.close();
    });

    it('MXApiService', async () => {
        const service = new MXApiService(apiConfig(redirect.url), logger, null);

        await expect(service.getAccountStats(ADDRESS)).rejects.toThrow();
    });

    it('MXProxyService', async () => {
        const service = new MXProxyService(apiConfig(redirect.url), logger);

        await expect(service.getAddressShardID(ADDRESS)).rejects.toThrow();
    });

    it('MXGatewayService', async () => {
        process.env.MX_GATEWAY_URL = redirect.url;
        const service = new MXGatewayService(apiConfig(redirect.url), logger);

        await expect(service.getSCStorageKey(ADDRESS, 'k')).rejects.toThrow();
    });

    it('MXDataApiService', async () => {
        const service = new MXDataApiService(
            apiConfig(redirect.url),
            null,
            logger,
        );

        await expect(service.get('v1/quotes/cex/USDC')).rejects.toBeDefined();
    });

    it('XoxnoAggregatorService', async () => {
        const service = new XoxnoAggregatorService(
            apiConfig(redirect.url),
            logger,
        );

        await expect(
            service.getQuote('MEX-455c57', 'WEGLD-bd4d79', '1', 0.01),
        ).resolves.toBeUndefined();
    });

    it('DustConverterService', async () => {
        const service = new DustConverterService(
            apiConfig(redirect.url),
            logger,
        );
        const args: any = {
            inputs: [{ token: 'MEX-455c57', amount: '1' }],
            to: 'WEGLD-bd4d79',
            slippage: 0.01,
        };

        await expect(service.getQuote(args, ADDRESS)).rejects.toBeDefined();
    });

    it('CurrencyConverterService', async () => {
        const service = new CurrencyConverterService(
            apiService(),
            apiConfig(redirect.url),
            null,
            null,
        );

        await expect(service.fetchFiatCurrencies()).rejects.toThrow();
    });

    it('XPortalApiService', async () => {
        const service = new XPortalApiService(
            apiConfig(redirect.url),
            apiService(),
        );

        await expect(
            service.sendPushNotifications({
                addresses: [ADDRESS],
                chainId: 1,
                title: 't',
                body: 'b',
            }),
        ).resolves.toBe('failed');
    });
});
