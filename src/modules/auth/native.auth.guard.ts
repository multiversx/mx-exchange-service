import { NativeAuthServer } from '@multiversx/sdk-native-auth-server';
import {
    Injectable,
    CanActivate,
    ExecutionContext,
    UnauthorizedException,
    Inject,
} from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import { WINSTON_MODULE_PROVIDER } from 'nest-winston';
import { ApiConfigService } from 'src/helpers/api.config.service';
import { CacheService } from 'src/services/caching/cache.service';
import { AddressUtils, UrlUtils } from '@multiversx/sdk-nestjs-common';
import { Logger } from 'winston';

@Injectable()
export class NativeAuthGuard implements CanActivate {
    private authServer?: NativeAuthServer;

    constructor(
        private readonly apiConfigService: ApiConfigService,
        private readonly cachingService: CacheService,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const ctx = GqlExecutionContext.create(context);
        const { req } = ctx.getContext();

        // Kept local: one guard instance serves concurrent requests.
        const impersonateAddress: string | undefined =
            req.headers['impersonate-address'];
        const authorization: string = req.headers['authorization'];
        const origin = req.headers['origin'];

        if (!authorization) {
            throw new UnauthorizedException();
        }
        const jwt = authorization.replace('Bearer ', '');
        const authServer = this.getAuthServer();

        try {
            this.assertValidImpersonateAddress(authServer, jwt);
            const userInfo = await authServer.validate(jwt);
            if (
                !UrlUtils.isLocalhost(origin) &&
                origin !== userInfo.origin &&
                origin !== 'https://' + userInfo.origin
            ) {
                this.logger.info('Unhandled auth origin: ', {
                    origin,
                    userInfo,
                });
                // TO DO:  throw new NativeAuthInvalidOriginError(userInfo.origin, origin);
            }

            req.res.set('X-Native-Auth-Issued', userInfo.issued);
            req.res.set('X-Native-Auth-Expires', userInfo.expires);
            req.res.set('X-Native-Auth-Address', userInfo.address);
            req.res.set(
                'X-Native-Auth-Timestamp',
                Math.round(new Date().getTime() / 1000),
            );
            req.auth = userInfo;
            req.jwt = userInfo;

            if (impersonateAddress) {
                const admins = process.env.SECURITY_ADMINS.split(',');
                if (admins.find((admin) => admin === userInfo.signerAddress)) {
                    req.res.set('X-Native-Auth-Address', impersonateAddress);
                    req.auth.address = impersonateAddress;
                }
            }

            return true;
        } catch (error: any) {
            this.logger.error(`${NativeAuthGuard.name}: ${error.message}`);
            return false;
        }
    }

    // The SDK puts this value unescaped in the path of the impersonate URL.
    private assertValidImpersonateAddress(
        authServer: NativeAuthServer,
        jwt: string,
    ): void {
        const { extraInfo } = authServer.decode(jwt);
        const address = extraInfo?.multisig ?? extraInfo?.impersonate;
        if (address && !AddressUtils.isAddressValid(address)) {
            throw new Error('Invalid impersonate address');
        }
    }

    // Built on first use: Nest creates guards at boot in every container.
    private getAuthServer(): NativeAuthServer {
        if (!this.authServer) {
            this.authServer = new NativeAuthServer({
                apiUrl: this.apiConfigService.getApiUrl(),
                maxExpirySeconds:
                    this.apiConfigService.getNativeAuthMaxExpirySeconds(),
                acceptedOrigins:
                    this.apiConfigService.getNativeAuthAcceptedOrigins(),
                validateImpersonateUrl:
                    this.apiConfigService.getImpersonateUrl(),
                cache: {
                    getValue: async <T>(
                        key: string,
                    ): Promise<T | undefined> => {
                        if (key === 'block:timestamp:latest') {
                            // eslint-disable-next-line @typescript-eslint/ban-ts-comment
                            // @ts-ignore
                            return new Date().getTime() / 1000;
                        }
                        return await this.cachingService.get<T>(key);
                    },
                    setValue: async <T>(
                        key: string,
                        value: T,
                        ttl: number,
                    ): Promise<void> => {
                        await this.cachingService.set(key, value, ttl);
                    },
                },
            });
        }
        return this.authServer;
    }
}
