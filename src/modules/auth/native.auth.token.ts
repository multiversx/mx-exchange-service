import { NativeAuthServer } from '@multiversx/sdk-native-auth-server';
import { AddressUtils } from '@multiversx/sdk-nestjs-common';

const BLOCK_HASH_PATTERN = /^[0-9a-f]{64}$/i;

export function assertSafeTokenPathValues(
    authServer: NativeAuthServer,
    jwt: string,
): void {
    const { blockHash, extraInfo } = authServer.decode(jwt);
    if (!BLOCK_HASH_PATTERN.test(blockHash)) {
        throw new Error('Invalid block hash');
    }

    const address = extraInfo?.multisig ?? extraInfo?.impersonate;
    if (address && !AddressUtils.isAddressValid(address)) {
        throw new Error('Invalid impersonate address');
    }
}
