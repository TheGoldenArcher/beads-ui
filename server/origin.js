/**
 * @import { IncomingMessage } from 'node:http'
 */
import { isIP } from 'node:net';

/**
 * Decide whether a WebSocket handshake may proceed.
 *
 * Browsers do not apply the same-origin policy to WebSockets, so without this
 * check any website could connect to the local server and edit issues. Browsers
 * always send an `Origin` header, which must match the requested `Host`.
 * Clients without the header are not browsers and are allowed.
 *
 * Matching alone does not stop DNS rebinding, where a foreign domain resolves
 * to this machine and both headers name that domain. The host must therefore
 * also be an IP address, `localhost`, or the configured host name.
 *
 * @param {IncomingMessage} req
 * @param {string} [configured_host] - Host name the server was started with.
 */
export function isAllowedOrigin(req, configured_host) {
  const origin = req.headers.origin;
  if (origin === undefined) {
    return true;
  }

  /** @type {URL} */
  let origin_url;
  /** @type {URL} */
  let host_url;
  try {
    origin_url = new URL(origin);
    host_url = new URL(`${origin_url.protocol}//${req.headers.host || ''}`);
  } catch {
    return false;
  }
  if (origin_url.host !== host_url.host) {
    return false;
  }

  const hostname = origin_url.hostname.replace(/^\[|\]$/g, '');
  return (
    isIP(hostname) !== 0 ||
    hostname === 'localhost' ||
    hostname === configured_host?.toLowerCase()
  );
}
