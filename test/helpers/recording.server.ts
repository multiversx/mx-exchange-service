import { createServer, IncomingMessage, ServerResponse } from 'http';
import { AddressInfo } from 'net';

export type RecordingServer = {
    url: string;
    requests: string[];
    close: () => Promise<void>;
};

type Handler = (req: IncomingMessage, res: ServerResponse) => void;

const jsonBody =
    (body: string): Handler =>
    (_req, res) => {
        res.setHeader('content-type', 'application/json');
        res.end(body);
    };

// Local HTTP server that records every request path it receives.
export async function startRecordingServer(
    handler: Handler | string = '{}',
): Promise<RecordingServer> {
    const respond = typeof handler === 'string' ? jsonBody(handler) : handler;
    const requests: string[] = [];
    const server = createServer((req, res) => {
        requests.push(req.url);
        respond(req, res);
    });
    await new Promise<void>((resolve) =>
        server.listen(0, '127.0.0.1', resolve),
    );
    const { port } = server.address() as AddressInfo;
    return {
        url: `http://127.0.0.1:${port}`,
        requests,
        close: () =>
            new Promise<void>((resolve) => {
                server.closeAllConnections();
                server.close(() => resolve());
            }),
    };
}

// Server that redirects every request to the given location.
export function startRedirectServer(
    location: string,
): Promise<RecordingServer> {
    return startRecordingServer((_req, res) => {
        res.writeHead(302, { location });
        res.end();
    });
}
