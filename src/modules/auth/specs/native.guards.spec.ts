import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host';
import { NativeAuthServer } from '@multiversx/sdk-native-auth-server';
import { ApiConfigService } from 'src/helpers/api.config.service';
import { CacheService } from 'src/services/caching/cache.service';
import { NativeAuthGuard } from '../native.auth.guard';
import { NativeAdminGuard } from '../native.admin.guard';

const mockValidate = jest.fn();
const mockDecode = jest.fn();
jest.mock('@multiversx/sdk-native-auth-server', () => ({
    NativeAuthServer: jest.fn().mockImplementation(() => ({
        validate: mockValidate,
        decode: mockDecode,
    })),
}));

const ADMIN = 'erd1admin';
const USER = 'erd1user';
const TARGET = 'erd1target';
const VALID_ADDRESS =
    'erd1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq6gq4hu';
const BLOCK_HASH = 'ab'.repeat(32);
const INVALID_BLOCK_HASHES = [
    '',
    'ab',
    '%2e%2e/path',
    `${BLOCK_HASH}/path`,
    `${BLOCK_HASH}?a=`,
];
const ORIGIN = 'https://xexchange.com';

const logger: any = { info: jest.fn(), warn: jest.fn(), error: jest.fn() };
const cache = {} as CacheService;

function apiConfig(): ApiConfigService {
    return {
        getApiUrl: jest.fn().mockReturnValue('https://api.multiversx.com'),
        getNativeAuthMaxExpirySeconds: jest.fn().mockReturnValue(86400),
        getNativeAuthAcceptedOrigins: jest.fn().mockReturnValue([ORIGIN]),
        getImpersonateUrl: jest.fn().mockReturnValue('https://impersonate'),
    } as unknown as ApiConfigService;
}

function gqlRequest(headers: Record<string, string>) {
    const req: any = {
        headers: { origin: ORIGIN, ...headers },
        res: { set: jest.fn() },
    };
    const host = new ExecutionContextHost([{}, {}, { req }, {}]);
    host.setType('graphql');
    return { req, context: host as ExecutionContext };
}

function userInfo(address: string, signerAddress = address) {
    return {
        address,
        signerAddress,
        origin: 'xexchange.com',
        issued: 1,
        expires: 2,
    };
}

function deferred<T>() {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((done) => (resolve = done));
    return { promise, resolve };
}

describe('Native auth guards', () => {
    const previousAdmins = process.env.SECURITY_ADMINS;

    beforeAll(() => {
        process.env.SECURITY_ADMINS = ADMIN;
    });

    afterAll(() => {
        process.env.SECURITY_ADMINS = previousAdmins;
    });

    beforeEach(() => {
        mockValidate.mockReset();
        mockDecode.mockReset().mockReturnValue({ blockHash: BLOCK_HASH });
        (NativeAuthServer as unknown as jest.Mock).mockClear();
    });

    describe('NativeAuthGuard', () => {
        const newGuard = (config = apiConfig()) =>
            new NativeAuthGuard(config, cache, logger);

        it('reads no native-auth config until a request arrives', () => {
            const config = apiConfig();
            newGuard(config);

            expect(config.getNativeAuthAcceptedOrigins).not.toHaveBeenCalled();
            expect(NativeAuthServer).not.toHaveBeenCalled();
        });

        it('builds the auth server once across requests', async () => {
            const guard = newGuard();
            mockValidate.mockImplementation(async () => userInfo(USER));

            await guard.canActivate(gqlRequest({ authorization: 'a' }).context);
            await guard.canActivate(gqlRequest({ authorization: 'b' }).context);

            expect(NativeAuthServer).toHaveBeenCalledTimes(1);
        });

        it('rejects a request without an Authorization header', async () => {
            const { context } = gqlRequest({});

            await expect(newGuard().canActivate(context)).rejects.toThrow(
                UnauthorizedException,
            );
        });

        it('authenticates a valid native auth token', async () => {
            mockValidate.mockResolvedValue(userInfo(USER));
            const { req, context } = gqlRequest({
                authorization: 'Bearer token',
            });

            await expect(newGuard().canActivate(context)).resolves.toBe(true);
            expect(mockValidate).toHaveBeenCalledWith('token');
            expect(req.auth.address).toBe(USER);
        });

        it('denies a token that fails validation', async () => {
            mockValidate.mockRejectedValue(new Error('invalid token'));
            const { context } = gqlRequest({ authorization: 'Bearer bad' });

            await expect(newGuard().canActivate(context)).resolves.toBe(false);
        });

        it.each(INVALID_BLOCK_HASHES)(
            'denies invalid block hash "%s"',
            async (blockHash) => {
                mockDecode.mockReturnValue({ blockHash });
                const { context } = gqlRequest({
                    authorization: 'Bearer token',
                });

                await expect(newGuard().canActivate(context)).resolves.toBe(
                    false,
                );
                expect(mockValidate).not.toHaveBeenCalled();
            },
        );

        it.each([
            { impersonate: '../../../path' },
            { multisig: 'http://localhost/path' },
            { multisig: '../path', impersonate: VALID_ADDRESS },
            { impersonate: [VALID_ADDRESS] },
            { impersonate: `${VALID_ADDRESS}/../path` },
        ])('denies invalid impersonate address %j', async (extraInfo) => {
            mockDecode.mockReturnValue({ blockHash: BLOCK_HASH, extraInfo });
            const { context } = gqlRequest({ authorization: 'Bearer token' });

            await expect(newGuard().canActivate(context)).resolves.toBe(false);
            expect(mockValidate).not.toHaveBeenCalled();
        });

        it.each(['impersonate', 'multisig'])(
            'accepts a valid %s address',
            async (key) => {
                mockDecode.mockReturnValue({
                    blockHash: BLOCK_HASH,
                    extraInfo: { [key]: VALID_ADDRESS },
                });
                mockValidate.mockResolvedValue(userInfo(VALID_ADDRESS, USER));
                const { req, context } = gqlRequest({
                    authorization: 'Bearer token',
                });

                await expect(newGuard().canActivate(context)).resolves.toBe(
                    true,
                );
                expect(req.auth.address).toBe(VALID_ADDRESS);
            },
        );

        it('ignores impersonation requested by a non-admin', async () => {
            mockValidate.mockResolvedValue(userInfo(USER));
            const { req, context } = gqlRequest({
                authorization: 'Bearer token',
                'impersonate-address': TARGET,
            });

            await newGuard().canActivate(context);

            expect(req.auth.address).toBe(USER);
        });

        it('keeps impersonation per request on a shared instance', async () => {
            const guard = newGuard();
            const first = deferred<any>();
            const second = deferred<any>();
            mockValidate
                .mockReturnValueOnce(first.promise)
                .mockReturnValueOnce(second.promise);
            const a = gqlRequest({
                authorization: 'Bearer a',
                'impersonate-address': TARGET,
            });
            const b = gqlRequest({ authorization: 'Bearer b' });

            const pending = [
                guard.canActivate(a.context),
                guard.canActivate(b.context),
            ];
            first.resolve(userInfo(ADMIN));
            second.resolve(userInfo(ADMIN));
            await Promise.all(pending);

            expect(a.req.auth.address).toBe(TARGET);
            expect(b.req.auth.address).toBe(ADMIN);
        });
    });

    describe('NativeAdminGuard', () => {
        const newGuard = (config = apiConfig()) =>
            new NativeAdminGuard(config, cache, logger);

        it('reads no native-auth config until a request arrives', () => {
            const config = apiConfig();
            newGuard(config);

            expect(config.getNativeAuthAcceptedOrigins).not.toHaveBeenCalled();
            expect(NativeAuthServer).not.toHaveBeenCalled();
        });

        it('rejects a request without an Authorization header', async () => {
            const { context } = gqlRequest({});

            await expect(newGuard().canActivate(context)).rejects.toThrow(
                UnauthorizedException,
            );
        });

        it.each(INVALID_BLOCK_HASHES)(
            'denies invalid block hash "%s"',
            async (blockHash) => {
                mockDecode.mockReturnValue({ blockHash });
                const { context } = gqlRequest({
                    authorization: 'Bearer token',
                });

                await expect(newGuard().canActivate(context)).resolves.toBe(
                    false,
                );
                expect(mockValidate).not.toHaveBeenCalled();
            },
        );

        it('allows an admin address', async () => {
            mockValidate.mockResolvedValue(userInfo(ADMIN));
            const { context } = gqlRequest({ authorization: 'Bearer token' });

            await expect(newGuard().canActivate(context)).resolves.toBe(true);
        });

        it('denies a non-admin address', async () => {
            mockValidate.mockResolvedValue(userInfo(USER));
            const { context } = gqlRequest({ authorization: 'Bearer token' });

            await expect(newGuard().canActivate(context)).resolves.toBe(false);
        });
    });
});
