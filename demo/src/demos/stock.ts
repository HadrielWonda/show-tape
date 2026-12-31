import { target, unique } from '@showtape/experiment-support';
import type { Stage } from '../stage/stage.js';
import { promise, type Demo, type Tell } from '../story.js';

const DATABASE = { ...target, database: 'showtape_postgres' };
const TABLE = 'showtape_demo_stock';
const BUYERS = 10;
const TAPES = 5;

/** Ten buyers go for the last five tapes at the same moment. */
export function stockDemo({ client }: Stage): Demo {
  /** One statement, so the database decides who is first. False when nothing was left. */
  const buyOne = async (sku: string): Promise<boolean> => {
    const where = { sku, stock: { $gte: 1 } };
    const data = { stock: { $inc: -1 } };
    return (await client.databases.update({ ...DATABASE, table: TABLE, data, where })).count === 1;
  };
  const run = async (tell: Tell): Promise<string> => {
    const sku = unique('tape');
    await client.databases.insert({ ...DATABASE, table: TABLE, data: { sku, stock: TAPES } });
    tell(`${String(TAPES)} tapes are left. ${String(BUYERS)} people press Buy at the same moment.`);
    const attempts = await Promise.all(Array.from({ length: BUYERS }, async () => buyOne(sku)));
    const sold = attempts.filter((isSold) => isSold).length;
    tell(`${String(sold)} got a tape. ${String(BUYERS - sold)} were told it had sold out.`);
    const { data } = await client.databases.query<{ stock: number }>({
      ...DATABASE,
      table: TABLE,
      where: { sku },
    });
    const left = data[0]?.stock ?? Number.NaN;
    tell(`The shelf now says ${String(left)}.`);
    promise(sold === TAPES && left === 0, `${String(sold)} sold and ${String(left)} left`);
    return 'Every tape found a buyer, and none was sold twice.';
  };
  const prepare = async (): Promise<void> => {
    await client.databases.connect(DATABASE);
    if ((await client.databases.listTables()).includes(TABLE)) return;
    const columns = [
      { name: 'sku', type: 'varchar', length: 60, nullable: false, primaryKey: true },
      { name: 'stock', type: 'integer', nullable: false },
    ] as const;
    await client.databases.createTable({ name: TABLE, columns: [...columns] });
  };
  return { id: 'stock', needs: ['DATABASE_URL'], prepare, run };
}
