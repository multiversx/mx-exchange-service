import { NativeAuthServer } from '@multiversx/sdk-native-auth-server';
import axios from 'axios';
import {
    RecordingServer,
    startRecordingServer,
    startRedirectServer,
} from 'test/helpers/recording.server';
import { disableAxiosRedirects } from '../outbound.http';

const ORIGIN = 'https://xexchange.com';
const base64url = (value: string) => Buffer.from(value).toString('base64url');

// Unsigned token: the SDK fetches the block before checking the signature.
const token = (blockHash: string) =>
    [
        base64url(
            'erd1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq6gq4hu',
        ),
        base64url(`${base64url(ORIGIN)}.${blockHash}.600.${base64url('{}')}`),
        '00',
    ].join('.');

describe('disableAxiosRedirects', () => {
    const original = axios.defaults.maxRedirects;
    let target: RecordingServer;
    let redirect: RecordingServer;

    beforeEach(async () => {
        target = await startRecordingServer('1700000000');
        redirect = await startRedirectServer(`${target.url}/latest/meta-data/`);
    });

    afterEach(async () => {
        axios.defaults.maxRedirects = original;
        await redirect.close();
        await target.close();
    });

    it('stops native auth from following an API redirect', async () => {
        disableAxiosRedirects();
        const server = new NativeAuthServer({
            apiUrl: redirect.url,
            maxExpirySeconds: 86400,
            acceptedOrigins: [ORIGIN],
        });

        await expect(server.validate(token('ab'.repeat(32)))).rejects.toThrow();
        expect(redirect.requests).toEqual([
            `/blocks/${'ab'.repeat(32)}?extract=timestamp`,
        ]);
        expect(target.requests).toEqual([]);
    });
});
