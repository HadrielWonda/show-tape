import { connect } from 'node:net';
import { once } from 'node:events';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { SmtpServer } from './smtp-server.js';

const PORT = 41_907;
let server: SmtpServer;

beforeEach(async () => {
  server = new SmtpServer();
  await server.start(PORT);
});
afterEach(async () => server.stop());

it('records one effect per recipient, even when the lines arrive together', async () => {
  const socket = connect(PORT, '127.0.0.1');
  await once(socket, 'connect');
  socket.write(
    'EHLO test\r\nAUTH PLAIN AHUAcA==\r\nMAIL FROM:<shop@example.com>\r\nRCPT TO:<a@example.com>\r\n',
  );
  socket.write('RCPT TO:<b@example.com>\r\nDATA\r\nSubject: Paid\r\n\r\nThank you\r\n.\r\n');
  await expect.poll(() => server.ledger.effects('email').length).toBe(2);
  socket.destroy();

  const [first] = server.ledger.effects('email', 'a@example.com');
  expect(first?.detail.message).toBe('Subject: Paid\r\n\r\nThank you');
});
