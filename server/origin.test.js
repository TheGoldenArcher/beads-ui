import { once } from 'node:events';
import { createServer } from 'node:http';
import { afterEach, describe, expect, test } from 'vitest';
import WebSocket from 'ws';
import { isAllowedOrigin } from './origin.js';
import { attachWsServer } from './ws.js';

/**
 * @param {string | undefined} origin
 * @param {string} [host]
 */
function makeRequest(origin, host = '127.0.0.1:3000') {
  return /** @type {any} */ ({ headers: { origin, host } });
}

describe('isAllowedOrigin', () => {
  test.each([
    ['http://127.0.0.1:3000', '127.0.0.1:3000'],
    ['http://localhost:3000', 'localhost:3000'],
    ['http://[::1]:3000', '[::1]:3000'],
    ['http://192.168.1.5:3000', '192.168.1.5:3000'],
    ['http://127.0.0.1', '127.0.0.1:80']
  ])('allows own page %s', (origin, host) => {
    expect(isAllowedOrigin(makeRequest(origin, host))).toBe(true);
  });

  test('allows clients without an origin', () => {
    expect(isAllowedOrigin(makeRequest(undefined))).toBe(true);
  });

  test.each([
    'https://example.com',
    'http://127.0.0.1:8080',
    'http://localhost:3000',
    'http://127.0.0.1.example.com:3000',
    'null',
    ''
  ])('rejects foreign origin "%s"', (origin) => {
    expect(isAllowedOrigin(makeRequest(origin))).toBe(false);
  });

  test('rejects a foreign domain that resolves to this machine', () => {
    const req = makeRequest('http://example.com:3000', 'example.com:3000');

    expect(isAllowedOrigin(req)).toBe(false);
  });

  test('allows the configured host name', () => {
    const req = makeRequest('http://mymac.local:3000', 'mymac.local:3000');

    expect(isAllowedOrigin(req, 'MyMac.local')).toBe(true);
  });
});

describe('WebSocket handshake', () => {
  /** @type {Array<() => void>} */
  const cleanups = [];

  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) {
      cleanup();
    }
  });

  /**
   * @returns {Promise<string>} Host and port of a running server.
   */
  async function startServer() {
    const server = createServer();
    const { wss } = attachWsServer(server, { root_dir: process.cwd() });
    cleanups.push(() => {
      for (const client of wss.clients) {
        client.terminate();
      }
      wss.close();
      server.close();
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = /** @type {import('node:net').AddressInfo} */ (
      server.address()
    );
    return `127.0.0.1:${address.port}`;
  }

  test('accepts the own page', async () => {
    const host = await startServer();

    const ws = new WebSocket(`ws://${host}/ws`, { origin: `http://${host}` });
    await once(ws, 'open');

    expect(ws.readyState).toBe(WebSocket.OPEN);
  });

  test('refuses another website', async () => {
    const host = await startServer();

    const ws = new WebSocket(`ws://${host}/ws`, {
      origin: 'https://example.com'
    });
    const [error] = await once(ws, 'error');

    expect(error.message).toContain('403');
  });
});
