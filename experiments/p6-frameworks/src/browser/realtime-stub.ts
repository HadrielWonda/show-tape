import type { AddressInfo } from 'node:net';
import { WebSocketServer } from 'ws';

/**
 * A realtime server that only accepts connections and notes what it is sent. Ductape's own address
 * answers 404 (ductape-emails#63), so this is the only way to see what the packages do once connected.
 */
export class RealtimeStub {
  readonly received: string[] = [];
  readonly #server: WebSocketServer;

  private constructor(server: WebSocketServer) {
    this.#server = server;
    server.on('connection', (socket) => {
      socket.on('message', (message: Buffer) => this.received.push(message.toString('utf8')));
    });
  }

  static async start(): Promise<RealtimeStub> {
    const server = new WebSocketServer({ port: 0, host: '127.0.0.1' });
    await new Promise((resolve) => server.once('listening', resolve));
    return new RealtimeStub(server);
  }

  get url(): string {
    return `ws://127.0.0.1:${String((this.#server.address() as AddressInfo).port)}`;
  }

  stop(): void {
    for (const socket of this.#server.clients) socket.terminate();
    this.#server.close();
  }
}
