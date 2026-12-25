import { createServer, type Server, type Socket } from 'node:net';
import { CallLedger } from '../ledger/call-ledger.js';

const LINE_END = '\r\n';
/** Commands that need more than `250 ok`. */
const REPLIES: readonly (readonly [RegExp, string])[] = [
  [/^EHLO/i, `250-mock${LINE_END}250 AUTH PLAIN LOGIN`],
  [/^AUTH/i, '235 accepted'],
  [/^DATA$/i, '354 go ahead'],
];
const DATA_END = `${LINE_END}.${LINE_END}`;

/** What a client has said so far on one connection. */
interface Conversation {
  recipients: string[];
  isReadingMessage: boolean;
  buffer: string;
}

/**
 * A mock SMTP server that accepts any login and records each message in its ledger: one `email`
 * effect per recipient, with the raw message as detail.
 */
export class SmtpServer {
  readonly #sockets = new Set<Socket>();
  readonly #server: Server;

  /** @param ledger - Where messages are recorded; share a mock's to read them over HTTP. */
  constructor(readonly ledger = new CallLedger()) {
    this.#server = createServer((socket) => {
      this.#converse(socket);
    });
  }

  /** Starts listening on a local port. */
  async start(port: number): Promise<void> {
    await new Promise<void>((resolve) => {
      this.#server.listen(port, '127.0.0.1', resolve);
    });
  }

  /** Stops, dropping open connections. */
  async stop(): Promise<void> {
    for (const socket of this.#sockets) socket.destroy();
    await new Promise((resolve) => this.#server.close(resolve));
  }

  #converse(socket: Socket): void {
    const conversation: Conversation = { recipients: [], isReadingMessage: false, buffer: '' };
    this.#sockets.add(socket);
    socket.on('close', () => this.#sockets.delete(socket));
    socket.on('error', () => socket.destroy());
    socket.write(`220 mock ESMTP${LINE_END}`);
    socket.on('data', (chunk) => {
      conversation.buffer += chunk.toString('utf8');
      for (const reply of this.#answers(conversation)) socket.write(`${reply}${LINE_END}`);
    });
  }

  /** Consumes every complete line or message in the buffer. */
  #answers(conversation: Conversation): string[] {
    const end = conversation.isReadingMessage ? DATA_END : LINE_END;
    const position = conversation.buffer.indexOf(end);
    if (position === -1) return [];
    const text = conversation.buffer.slice(0, position);
    conversation.buffer = conversation.buffer.slice(position + end.length);
    return [this.#answer(text, conversation), ...this.#answers(conversation)];
  }

  #answer(text: string, conversation: Conversation): string {
    if (conversation.isReadingMessage) return this.#keep(text, conversation);
    const recipient = /^RCPT TO:<(.*?)>/i.exec(text)?.[1];
    if (recipient !== undefined) conversation.recipients.push(recipient);
    conversation.isReadingMessage = /^DATA$/i.test(text);
    return REPLIES.find(([command]) => command.test(text))?.[1] ?? '250 ok';
  }

  #keep(message: string, conversation: Conversation): string {
    for (const recipient of conversation.recipients) this.ledger.happened('email', recipient, { message });
    conversation.recipients = [];
    conversation.isReadingMessage = false;
    return '250 queued';
  }
}
