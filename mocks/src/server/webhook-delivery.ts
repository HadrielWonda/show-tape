import { setTimeout as delay } from 'node:timers/promises';
import type { FaultRule } from '../faults/fault-rule.js';
import type { CallLedger } from '../ledger/call-ledger.js';
import type { WebhookConfig } from './webhook-config.js';

/** Everything a delivery needs besides the event. */
export interface DeliveryContext {
  readonly config: WebhookConfig;
  readonly faults: readonly FaultRule[];
  readonly ledger: CallLedger;
}

/**
 * Delivers a webhook in the background: signed, repeated by `duplicate-webhook` faults, and held
 * back by `hold-webhook` faults (which is how events arrive out of order).
 *
 * @param event - The event body.
 * @param context - Where, how and with which faults.
 */
export function deliverWebhook(event: Readonly<Record<string, unknown>>, context: DeliveryContext): void {
  const duplicate = context.faults.find((fault) => fault.kind === 'duplicate-webhook');
  const held = context.faults.find((fault) => fault.kind === 'hold-webhook');
  const deliveries = duplicate ? 1 + (duplicate.copies ?? 1) : 1;
  const rawBody = JSON.stringify(event);
  for (let index = 0; index < deliveries; index += 1) {
    void deliverOnce(rawBody, held?.milliseconds ?? 0, context);
  }
}

async function deliverOnce(
  rawBody: string,
  wait: number,
  { config, ledger }: DeliveryContext,
): Promise<void> {
  await delay(wait);
  const headers = { 'content-type': 'application/json', ...config.sign(rawBody) };
  const status = await fetch(config.url, { method: 'POST', headers, body: rawBody }).then(
    (response) => response.status,
    () => 0,
  );
  ledger.happened('webhook', config.url, { status });
}
