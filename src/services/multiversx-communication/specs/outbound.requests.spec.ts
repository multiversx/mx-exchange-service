import {
    RecordingServer,
    startRecordingServer,
} from 'test/helpers/recording.server';
import { MXApiService } from '../mx.api.service';
import { MXDataApiService } from '../mx.data.api.service';
import { MXGatewayService } from '../mx.gateway.service';
import { MXProxyService } from '../mx.proxy.service';

const ADDRESS =
    'erd1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq6gq4hu';
const logger: any = { error: jest.fn(), warn: jest.fn(), info: jest.fn() };

const apiConfig = (url: string): any => ({
    getApiUrl: () => url,
    getGatewayUrl: () => url,
    getMXDataApiURL: () => url,
    getKeepAliveTimeoutDownstream: () => 1000,
});

describe('Outbound request URLs', () => {
    let server: RecordingServer;

    afterEach(async () => {
        await server?.close();
    });

    describe('MXApiService', () => {
        let service: MXApiService;

        beforeEach(async () => {
            server = await startRecordingServer('[]');
            service = new MXApiService(apiConfig(server.url), logger, null);
        });

        it('keeps a crafted token ID inside the tokens path', async () => {
            await service.getToken('../network/config#');

            expect(server.requests).toEqual([
                '/tokens/..%2Fnetwork%2Fconfig%23',
            ]);
        });

        it('keeps a crafted NFT identifier inside the account path', async () => {
            await service.getNftAttributesByTokenIdentifier(
                ADDRESS,
                '../../../accounts/erd1victim/tokens?size=10000#-01',
            );

            expect(server.requests).toEqual([
                `/accounts/${ADDRESS}/nfts/..%2F..%2F..%2Faccounts%2Ferd1victim%2Ftokens%3Fsize%3D10000%23-01?fields=attributes`,
            ]);
        });

        it('encodes query values', async () => {
            await service.getNftsForUser(ADDRESS, 'MetaESDT&size=1');

            expect(server.requests[0]).toContain('type=MetaESDT%26size%3D1&');
        });

        it('sends identifier lists with literal commas', async () => {
            await service.getNftsAttributesForUser(ADDRESS, 'MetaESDT', [
                'LKMEX-aab910-01',
                'LKMEX-aab910-0a#',
            ]);

            expect(server.requests).toEqual([
                `/accounts/${ADDRESS}/nfts?type=MetaESDT&fields=attributes&identifiers=LKMEX-aab910-01,LKMEX-aab910-0a%23`,
            ]);
        });

        it.each(['..', '.', ''])(
            'rejects address %j without a request',
            async (address) => {
                await expect(
                    service.getAccountStats(address),
                ).rejects.toThrow();
                expect(server.requests).toEqual([]);
            },
        );
    });

    describe('MXGatewayService', () => {
        it('keeps a crafted address inside the address path', async () => {
            server = await startRecordingServer('{"data":{"value":"01"}}');
            process.env.MX_GATEWAY_URL = server.url;
            const service = new MXGatewayService(apiConfig(server.url), logger);

            await service.getSCStorageKey('../../network/config#', 'k');

            expect(server.requests).toEqual([
                '/address/..%2F..%2Fnetwork%2Fconfig%23/key/6b',
            ]);
        });
    });

    describe('MXProxyService', () => {
        it('keeps a crafted address inside the shard path', async () => {
            server = await startRecordingServer(
                '{"data":{"shardID":1},"code":"successful"}',
            );
            const service = new MXProxyService(apiConfig(server.url), logger);

            await service.getAddressShardID('../network/config?x=');

            expect(server.requests).toEqual([
                '/address/..%2Fnetwork%2Fconfig%3Fx%3D/shard',
            ]);
        });
    });

    describe('MXDataApiService', () => {
        it('keeps a crafted ticker inside the quotes path', async () => {
            server = await startRecordingServer('1');
            const service = new MXDataApiService(
                apiConfig(server.url),
                null,
                logger,
            );

            await service.getTokenPriceRaw('../../admin#');

            expect(server.requests).toEqual([
                '/v1/quotes/cex/..%2F..%2Fadmin%23?extract=price',
            ]);
        });
    });
});
