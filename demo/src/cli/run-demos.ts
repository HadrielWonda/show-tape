import { alsoBoughtDemo } from '../demos/also-bought.js';
import { assistantDemo } from '../demos/assistant.js';
import { closestDemo } from '../demos/closest.js';
import { outageDemo } from '../demos/outage.js';
import { packingDemo } from '../demos/packing.js';
import { receiptDemo } from '../demos/receipt.js';
import { refundDemo } from '../demos/refund.js';
import { rushDemo } from '../demos/rush.js';
import { signInDemo } from '../demos/sign-in.js';
import { splitDemo } from '../demos/split.js';
import { stockDemo } from '../demos/stock.js';
import { serveDemos } from '../stage/demo-server.js';
import { Programme } from '../stage/programme.js';
import { openStage } from '../stage/stage.js';

const PORT = 4110;
const SHOP_URL = 'http://127.0.0.1:3100';

/**
 * The process behind the live demos: stand-in providers, the demos, and the server the website asks.
 * `npm run demo` starts it together with the website.
 */
const say = console.log.bind(console);
const complain = console.error.bind(console);
// The SDK logs every internal step; a presenter does not want them on the projector.
Object.assign(console, { log: mute, info: mute, warn: mute, debug: mute, error: mute });
// SDK bugs surface as unhandled events (ductape-emails#34, #42) and must not end the show.
process.on('uncaughtException', (error) => {
  complain(`  note: ${error.message}`);
});
process.on('unhandledRejection', (reason) => {
  complain(`  note: ${reason instanceof Error ? reason.message : String(reason)}`);
});

const stage = await openStage(SHOP_URL);
const programme = new Programme(
  [
    // The refund comes first: it registers the payment provider the shop needs.
    refundDemo,
    stockDemo,
    packingDemo,
    alsoBoughtDemo,
    closestDemo,
    signInDemo,
    receiptDemo,
    assistantDemo,
    outageDemo,
    splitDemo,
    rushDemo,
  ].map((create) => create(stage)),
);
await serveDemos(programme, PORT);
await programme.prepare();
for (const { id, state, reason } of programme.readiness())
  say(`  ${state === 'ready' ? 'ready      ' : 'unavailable'} ${id}${reason ? `: ${reason}` : ''}`);
say('  Demos prepared.');

function mute(): void {
  // Deliberately empty.
}
