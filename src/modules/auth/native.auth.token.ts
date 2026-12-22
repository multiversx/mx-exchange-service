import { Address } from '@multiversx/sdk-core';
import { NativeAuthServer } from '@multiversx/sdk-native-auth-server';

const BLOCK_HASH_PATTERN = /^[0-9a-f]{64}$/i;
const ERD_ADDRESS_PATTERN = /^erd1[qpzry9x8gf2tvdw0s3jn54khce6mua7l]{58}$/;
const IMPERSONATE_KEYS = ['multisig', 'impersonate'];

// Lowercase erd1 bech32 with a valid checksum, nothing else.
function isErdAddress(value: unknown): boolean {
    if (typeof value !== 'string' || !ERD_ADDRESS_PATTERN.test(value)) {
        return false;
    }
    try {
        Address.newFromBech32(value);
        return true;
    } catch {
        return false;
    }
}

export function assertSafeTokenPathValues(
    authServer: NativeAuthServer,
    jwt: string,
): void {
    const { address, blockHash, extraInfo } = authServer.decode(jwt);
    if (!BLOCK_HASH_PATTERN.test(blockHash)) {
        throw new Error('Invalid block hash');
    }

    if (!isErdAddress(address)) {
        throw new Error('Invalid signer address');
    }

    for (const key of IMPERSONATE_KEYS) {
        const value = extraInfo?.[key];
        if (value !== undefined && value !== null && !isErdAddress(value)) {
            throw new Error('Invalid impersonate address');
        }
    }
}
