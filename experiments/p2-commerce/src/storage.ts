import { CheckBlocked, describeError, expectClaim, expectRefusal } from '@showtape/harness';
import { openClient, runExperiment, sleep, target, unique } from '@showtape/experiment-support';
import { renderInvoice } from './invoice/invoice-pdf.js';
import { ensureStorage, STORAGE } from './setup/storage.js';

const LINK_LIFE_SECONDS = 5;

await runExperiment('P2-storage', 'Storage: invoices on Cloudinary', async (experiment) => {
  const client = openClient();
  const at = { ...target, storage: STORAGE };
  const number = unique('INV');
  const fileName = `${number}.pdf`;
  /** The same invoice as text: free Cloudinary accounts store PDFs but refuse to deliver them (HTTP 401). */
  const textName = `${unique('receipt')}.txt`;
  const text = Buffer.from(`Invoice ${number}\nTotal: NGN 3000.00\n`);
  const pdf = renderInvoice({
    number,
    buyer: 'Ada Buyer',
    currency: 'NGN',
    lines: [{ name: 'Blank tape', quantity: 2, unitPrice: 150_000 }],
  });

  const ready = await experiment.check(
    {
      name: 'Cloudinary can be registered and the connection test agrees',
      operations: ['storage.create', 'storage.testConnection'],
    },
    async () => {
      await ensureStorage(client);
      const tested = await client.storage.testConnection(at);
      expectClaim(tested.connected, JSON.stringify(tested));
      return `connected in ${String(tested.latency)} ms`;
    },
  );
  if (!ready) return;

  const uploaded = await experiment.check(
    { name: 'an invoice PDF uploads and returns its URL', operations: ['storage.upload'], limit: 60_000 },
    async () => {
      const result = await client.storage.upload({
        ...at,
        fileName,
        buffer: pdf,
        mimeType: 'application/pdf',
      });
      await client.storage.upload({ ...at, fileName: textName, buffer: text, mimeType: 'text/plain' });
      expectClaim(JSON.stringify(result).includes(number), JSON.stringify(result).slice(0, 200));
      return `${String(pdf.length)} bytes stored`;
    },
  );
  const need = (): void => {
    if (!uploaded) throw new CheckBlocked('the invoice was not uploaded');
  };

  await experiment.check(
    { name: 'the download is byte for byte what was uploaded', operations: ['storage.download'] },
    async () => {
      need();
      const { data } = await client.storage.download({ ...at, fileName: textName });
      const received = Buffer.from(data ?? '');
      expectClaim(received.equals(text), `sent ${String(text.length)} bytes, got ${String(received.length)}`);
      return 'identical';
    },
  );
  await experiment.check(
    { name: 'listFiles finds it by prefix, under the name it was given', operations: ['storage.list'] },
    async () => {
      need();
      const { files } = await client.storage.listFiles({ ...at, prefix: number });
      const names = files.map((file) => file.name).join(', ');
      expectClaim(
        files.some((file) => file.name.endsWith(`/${fileName}`) || file.name === fileName),
        `listed: ${names}`,
      );
      return names;
    },
  );
  await experiment.check(
    {
      name: `a signed URL for ${String(LINK_LIFE_SECONDS)} s stops working after it`,
      operations: ['storage.getSignedUrl'],
      security: true,
    },
    async () => {
      need();
      const signed = await client.storage.getSignedUrl({
        ...at,
        fileName: textName,
        expiresIn: LINK_LIFE_SECONDS,
      });
      const before = (await fetch(signed.url)).status;
      await sleep((LINK_LIFE_SECONDS + 3) * 1000);
      const after = (await fetch(`${signed.url}${signed.url.includes('?') ? '&' : '?'}later=1`)).status;
      const exact = (await fetch(signed.url)).status;
      const seen = `HTTP ${String(before)} at once, ${String(exact)} (${String(after)} uncached) after expiry`;
      expectClaim(before === 200 && exact !== 200, seen);
      return seen;
    },
  );
  await experiment.check(
    {
      name: 'two files that differ only in extension stay two files',
      operations: ['storage.upload', 'storage.download'],
    },
    async () => {
      const base = unique('report');
      for (const extension of ['txt', 'csv'])
        await client.storage.upload({
          ...at,
          fileName: `${base}.${extension}`,
          buffer: Buffer.from(`content of ${extension}`),
          mimeType: 'text/plain',
        });
      const { data } = await client.storage.download({ ...at, fileName: `${base}.txt` });
      await client.storage.remove({ ...at, fileName: `${base}.txt` });
      const received = Buffer.from(data ?? '').toString();
      expectClaim(received === 'content of txt', `the .txt file now holds "${received}"`);
      return 'both kept';
    },
  );
  await experiment.check({ name: 'delete removes the file', operations: ['storage.delete'] }, async () => {
    need();
    await client.storage.remove({ ...at, fileName });
    await client.storage.remove({ ...at, fileName: textName });
    return describeError(
      await expectRefusal(
        async () => client.storage.download({ ...at, fileName: textName }),
        'a deleted file',
      ),
    );
  });
  await experiment.check(
    {
      name: 'deleting a file that does not exist is not reported as success',
      operations: ['storage.delete'],
    },
    async () => {
      const result = await client.storage
        .remove({ ...at, fileName: unique('missing') })
        .catch(() => ({ success: false }));
      expectClaim(!result.success, `answered ${JSON.stringify(result)}`);
      return 'refused or success: false';
    },
  );
});
