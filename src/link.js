// -----------------------------------------------------------------------------
// Main container side of the private link to the receiver (receiver.js):
// connects to `receiver:8791` on the private network of the integration (the
// DNS alias of the sub-container), sends the configuration, reads one JSON
// object per line. Reconnects on its own, 1 s then up to 30 s apart.
// Events: `connected`, `disconnected`, `message`.
// -----------------------------------------------------------------------------

import net from 'node:net';
import { EventEmitter } from 'node:events';
import { LINK_PORT } from './receiver.js';

const MAX_LINE = 64 * 1024;

export class ReceiverLink extends EventEmitter {
  constructor({
    host = process.env.CODING_AGENTS_RECEIVER_HOST || 'receiver',
    port = Number(process.env.CODING_AGENTS_RECEIVER_PORT) || LINK_PORT,
    minDelayMs = 1000,
    maxDelayMs = 30_000,
  } = {}) {
    super();
    Object.assign(this, { host, port, minDelayMs, maxDelayMs });
    this.delay = minDelayMs;
    this.socket = null;
    this.connected = false;
    this.stopped = true;
    this.config = null;
    this.timer = null;
  }

  start() {
    if (!this.stopped) return;
    this.stopped = false;
    this.connect();
  }

  stop() {
    this.stopped = true;
    clearTimeout(this.timer);
    this.socket?.destroy();
  }

  /** The configuration of the receiver, sent now and on every reconnection. */
  configure(config) {
    this.config = config;
    this.send();
  }

  send() {
    if (this.connected && this.config) {
      this.socket.write(`${JSON.stringify({ type: 'config', ...this.config })}\n`);
    }
  }

  connect() {
    if (this.stopped) return;
    const socket = net.connect({ host: this.host, port: this.port });
    this.socket = socket;
    socket.setEncoding('utf8');
    let pending = '';
    socket.once('connect', () => {
      this.connected = true;
      this.delay = this.minDelayMs;
      this.send();
      this.emit('connected');
    });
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
        try {
          this.emit('message', JSON.parse(line));
        } catch {
          // not a message
        }
      }
    });
    socket.on('error', () => {});
    socket.once('close', () => {
      const was = this.connected;
      this.connected = false;
      if (this.socket === socket) this.socket = null;
      if (was) this.emit('disconnected');
      if (this.stopped) return;
      this.timer = setTimeout(() => this.connect(), this.delay);
      this.timer.unref?.();
      this.delay = Math.min(this.maxDelayMs, this.delay * 2);
    });
  }
}
