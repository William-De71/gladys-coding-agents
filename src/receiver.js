// -----------------------------------------------------------------------------
// The hook receiver, run in the `receiver` sub-container (receiver-main.js):
// the only container of the integration with a published port (Gladys picks
// the host port). The coding agents POST their hook events to it; it keeps
// only a normalized summary (agents.js) and forwards it to the main container
// over a private link:
//
//   HTTP_PORT (8790, published)  POST /<agent>/<token>?machine=<name>  -> 200 {}
//                                GET  /health                           -> 200 {"ok":true}
//   LINK_PORT (8791, private)    main container <-> receiver, one JSON per line:
//     main -> receiver  { type: 'config', token }
//     receiver -> main  { type: 'event', agent, machine, event, at }
//
// Every answer to a hook is `{}` in JSON, even a refusal: Codex parses the
// standard output of a Stop hook (curl prints the body), and `{}` asks the
// agents for nothing. A refused request has its status (401, 404, 429, 503)
// and is never forwarded.
//
// Limits: POST bodies are parsed up to 1 MB; a larger one (a big tool output
// in PostToolUse) is read to the end but only its first 64 KB are looked at
// (scalarFields); beyond 32 MB the connection is closed. 64 connections
// (16 per address). The token is checked first: refused requests have their
// own small budget (1/s per address, burst 5), so they cannot exhaust the one
// of the real events (50/s per address, burst 200: a busy agent calls a hook
// for each tool). 500 events are kept while the main container is away.
// (Architecture of a receiver sub-container + private link adapted from
// guim31/gladys-geofency, Apache-2.0.)
// -----------------------------------------------------------------------------

import http from 'node:http';
import net from 'node:net';
import { createHash, timingSafeEqual } from 'node:crypto';
import { createLogger } from '@gladysassistant/integration-sdk';
import { AGENTS, machineOf, normalizeEvent, scalarFields } from './agents.js';

export const HTTP_PORT = 8790;
export const LINK_PORT = 8791;

const MAX_URL = 4 * 1024;
const MAX_PARSED = 1024 * 1024;
const MAX_HEAD = 64 * 1024;
const MAX_BODY = 32 * 1024 * 1024;
const MAX_CONNECTIONS = 64;
const MAX_CONNECTIONS_PER_IP = 16;
const MAX_BUFFERED = 500;
const MAX_LINE = 64 * 1024;
const LINK_HIGH_WATER = 1024 * 1024;

const digest = (text) => createHash('sha256').update(String(text)).digest();

/**
 * @description Constant-time comparison of two tokens.
 * @param {unknown} given - The token of the request.
 * @param {unknown} expected - The configured token.
 * @returns {boolean} They match (an empty configured token matches nothing).
 */
export function sameToken(given, expected) {
  if (typeof given !== 'string' || typeof expected !== 'string' || expected === '') return false;
  return timingSafeEqual(digest(given), digest(expected));
}

/**
 * @description A token bucket.
 * @param {number} rate - Tokens per second.
 * @param {number} burst - Capacity.
 * @param {Function} now - `() => ms`.
 * @returns {() => boolean} Take one token (false: refused).
 */
function bucket(rate, burst, now) {
  let tokens = burst;
  let at = now();
  return () => {
    const t = now();
    tokens = Math.min(burst, tokens + ((t - at) / 1000) * rate);
    at = t;
    if (tokens < 1) return false;
    tokens -= 1;
    return true;
  };
}

/**
 * @description Read a request body: parsed when small, its head otherwise.
 * @param {http.IncomingMessage} req - The request.
 * @returns {Promise<{ text: string, complete: boolean }>} The text (whole or head).
 */
function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let kept = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        req.destroy();
        reject(Object.assign(new Error('Body too large'), { status: 413 }));
        return;
      }
      if (kept < MAX_PARSED) {
        chunks.push(chunk);
        kept += chunk.length;
      }
    });
    req.on('end', () => {
      const buffer = Buffer.concat(chunks);
      resolve(
        size <= MAX_PARSED
          ? { text: buffer.toString('utf8'), complete: true }
          : { text: buffer.subarray(0, MAX_HEAD).toString('utf8'), complete: false },
      );
    });
    req.on('error', reject);
  });
}

/**
 * @description The payload of a hook: the JSON body, else its scalar fields.
 * @param {{ text: string, complete: boolean }} body - The body.
 * @returns {object|null} The payload.
 */
export function payloadOf(body) {
  if (body.complete) {
    try {
      const parsed = JSON.parse(body.text || '{}');
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
    } catch {
      return scalarFields(body.text.slice(0, MAX_HEAD));
    }
  }
  return scalarFields(body.text);
}

/**
 * @description The receiver: an HTTP server for the hooks, a link server for the main container.
 */
export class Receiver {
  /**
   * @param {object} [options] - Options.
   * @param {number} [options.httpPort] - HTTP port (0: any, tests).
   * @param {number} [options.linkPort] - Link port (0: any, tests).
   * @param {string} [options.host] - Listening address.
   * @param {Function} [options.now] - `() => ms`.
   * @param {object} [options.logger] - Logger.
   */
  constructor({
    httpPort = HTTP_PORT,
    linkPort = LINK_PORT,
    host = '0.0.0.0',
    now = () => Date.now(),
    logger = createLogger({ name: 'coding-agents-receiver' }),
  } = {}) {
    Object.assign(this, { httpPort, linkPort, host, now, logger });
    this.token = null;
    this.link = null;
    this.buffer = [];
    this.connections = 0;
    this.perIp = new Map();
    this.goodBuckets = new Map();
    this.badBuckets = new Map();
    this.stats = { accepted: 0, ignored: 0, refused: 0 };
  }

  async start() {
    this.http = http.createServer((req, res) => this.handle(req, res));
    this.http.headersTimeout = 10_000;
    this.http.requestTimeout = 60_000;
    this.http.keepAliveTimeout = 5000;
    this.http.on('connection', (socket) => this.admit(socket));
    this.linkServer = net.createServer((socket) => this.attach(socket));
    await Promise.all([
      new Promise((resolve, reject) => {
        this.http.once('error', reject);
        this.http.listen(this.httpPort, this.host, resolve);
      }),
      new Promise((resolve, reject) => {
        this.linkServer.once('error', reject);
        this.linkServer.listen(this.linkPort, this.host, resolve);
      }),
    ]);
    this.httpPort = this.http.address().port;
    this.linkPort = this.linkServer.address().port;
    this.logger.info(`Hook receiver on port ${this.httpPort}, link on port ${this.linkPort}`);
  }

  async stop() {
    this.link?.destroy();
    await Promise.all(
      [this.http, this.linkServer].filter(Boolean).map(
        (server) =>
          new Promise((resolve) => {
            server.closeAllConnections?.();
            server.close(() => resolve());
          }),
      ),
    );
  }

  /** Limit the connections, in all and per address. */
  admit(socket) {
    const ip = socket.remoteAddress ?? '?';
    const count = this.perIp.get(ip) ?? 0;
    if (this.connections >= MAX_CONNECTIONS || count >= MAX_CONNECTIONS_PER_IP) {
      socket.destroy();
      return;
    }
    this.connections += 1;
    this.perIp.set(ip, count + 1);
    socket.once('close', () => {
      this.connections -= 1;
      const left = (this.perIp.get(ip) ?? 1) - 1;
      if (left <= 0) this.perIp.delete(ip);
      else this.perIp.set(ip, left);
    });
  }

  budget(map, ip, rate, burst) {
    let take = map.get(ip);
    if (!take) {
      if (map.size > 1000) map.clear();
      take = bucket(rate, burst, this.now);
      map.set(ip, take);
    }
    return take();
  }

  reply(res, status, body = '{}') {
    if (res.headersSent) return;
    res.writeHead(status, {
      'content-type': 'application/json',
      'cache-control': 'no-store',
      'content-length': Buffer.byteLength(body),
    });
    res.end(body);
  }

  async handle(req, res) {
    const ip = req.socket.remoteAddress ?? '?';
    if ((req.url ?? '').length > MAX_URL) {
      this.reply(res, 414);
      return;
    }
    const url = new URL(req.url ?? '/', 'http://receiver');
    const segments = url.pathname.split('/').filter(Boolean);
    if (req.method === 'GET' && url.pathname === '/health') {
      this.reply(res, 200, JSON.stringify({ ok: true, ready: this.token !== null }));
      return;
    }
    if (req.method !== 'POST') {
      res.setHeader('allow', 'POST');
      this.reply(res, 405);
      req.resume();
      return;
    }
    if (this.token === null) {
      this.reply(res, 503);
      req.resume();
      return;
    }
    let token = segments.length === 2 ? segments[1] : null;
    try {
      token = token === null ? null : decodeURIComponent(token);
    } catch {
      token = null;
    }
    const bearer = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization ?? '')?.[1] ?? null;
    if (!sameToken(token, this.token) && !sameToken(bearer, this.token)) {
      this.stats.refused += 1;
      req.resume();
      this.reply(res, this.budget(this.badBuckets, ip, 1, 5) ? 401 : 429);
      return;
    }
    const agent = segments[0]?.toLowerCase();
    if (!AGENTS[agent]) {
      req.resume();
      this.reply(res, 404);
      return;
    }
    if (!this.budget(this.goodBuckets, ip, 50, 200)) {
      req.resume();
      this.reply(res, 429);
      return;
    }
    let body;
    try {
      body = await readBody(req);
    } catch (err) {
      this.reply(res, err.status ?? 400);
      return;
    }
    // Answer first: the agent waits for this response.
    this.reply(res, 200);
    const event = normalizeEvent(agent, payloadOf(body));
    if (!event) {
      this.stats.ignored += 1;
      return;
    }
    this.stats.accepted += 1;
    this.forward({
      type: 'event',
      agent,
      machine: machineOf(url.searchParams.get('machine')),
      event,
      at: this.now(),
    });
  }

  forward(message) {
    if (this.link && !this.link.destroyed && this.link.writableLength < LINK_HIGH_WATER) {
      this.link.write(`${JSON.stringify(message)}\n`);
      return;
    }
    this.buffer.push(message);
    if (this.buffer.length > MAX_BUFFERED) this.buffer.shift();
  }

  /** The main container connected: newest link wins, the buffer is flushed. */
  attach(socket) {
    this.link?.destroy();
    this.link = socket;
    socket.setEncoding('utf8');
    let pending = '';
    socket.on('data', (chunk) => {
      pending += chunk;
      if (pending.length > MAX_LINE) {
        socket.destroy();
        return;
      }
      let index;
      while ((index = pending.indexOf('\n')) >= 0) {
        const line = pending.slice(0, index);
        pending = pending.slice(index + 1);
        this.command(line);
      }
    });
    socket.on('error', () => {});
    socket.on('close', () => {
      if (this.link === socket) this.link = null;
    });
  }

  command(line) {
    let message;
    try {
      message = JSON.parse(line);
    } catch {
      return;
    }
    if (message?.type !== 'config') return;
    const first = this.token === null;
    this.token = typeof message.token === 'string' && message.token ? message.token : null;
    if (first && this.token) this.logger.info('Configuration received from the integration');
    const queued = this.buffer.splice(0);
    for (const item of queued) this.forward(item);
  }
}
