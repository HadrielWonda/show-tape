import { target, unique } from '@showtape/experiment-support';
import { ensureStorage, STORAGE } from '@showtape/p2-commerce/storage';
import type { Stage } from '../stage/stage.js';
import { promise, type Demo, type Tell } from '../story.js';

/** Files a receipt in cloud storage, and checks that it comes back unchanged. */
export function receiptDemo({ client }: Stage): Demo {
  const at = { ...target, storage: STORAGE };
  const run = async (tell: Tell): Promise<string> => {
    const fileName = `${unique('demo-receipt')}.txt`;
    const receipt = Buffer.from(`ShowTape\n2 x Signal 60\nTotal: NGN 3,000\nReceipt ${fileName}\n`);
    await client.storage.upload({ ...at, fileName, buffer: receipt, mimeType: 'text/plain' });
    tell(`A receipt is filed: ${fileName}, ${String(receipt.length)} bytes.`);
    const { data } = await client.storage.download({ ...at, fileName });
    const isSame = Buffer.from(data ?? '').equals(receipt);
    tell('It is fetched again and compared, byte by byte.');
    await client.storage.remove({ ...at, fileName }).catch(() => undefined);
    promise(isSame, 'the file came back different');
    return 'The receipt came back identical.';
  };
  const prepare = async (): Promise<void> => ensureStorage(client);
  return { id: 'receipt', needs: ['CLOUDINARY_URL'], prepare, run };
}
