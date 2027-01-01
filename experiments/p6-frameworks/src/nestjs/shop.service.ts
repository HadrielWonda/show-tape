import {
  Api,
  Cache,
  Database,
  Events,
  InjectContext,
  type CacheHandle,
  type DatabaseHandle,
  type DuctapeContext,
} from '@ductape/nestjs';
import { Injectable } from '@nestjs/common';
import type { openClient } from '@showtape/experiment-support';
import { CACHE, CHARGE, CHECKOUT_LIMIT, DATABASE, ORDERS, PAID } from './names.js';

type Client = ReturnType<typeof openClient>;

/** One order, as the test table stores it. */
export interface Order {
  readonly id: string;
  readonly customer: string;
}

/** Written the way Ductape's docs and README do it: decorators on the methods of a service. */
@Injectable()
export class ShopService {
  /** Orders this service was told are paid. */
  readonly paid: string[] = [];
  readonly #database: DatabaseHandle;
  readonly #cache: CacheHandle;

  constructor(
    @Database(DATABASE) database: DatabaseHandle,
    @Cache(CACHE) cache: CacheHandle,
    @InjectContext() ductape: DuctapeContext,
  ) {
    this.#database = database;
    this.#cache = cache;
    const limit = { limit: 5, window: '30s', failurePolicy: 'fail_closed' } as const;
    (ductape.sdk as unknown as Client).rateLimit.define({ tag: CHECKOUT_LIMIT, key: ['customer'], ...limit });
  }

  /** "Interceptor calls ductape.api.run — return value is the action result", say the docs. */
  @Api(CHARGE)
  async charge(input: Record<string, unknown>): Promise<unknown> {
    return Promise.resolve(input);
  }

  @Events.Produce({ event: PAID })
  async announce(message: { order: string }): Promise<unknown> {
    return Promise.resolve(message);
  }

  @Events.Consumer({ event: PAID })
  async onPaid(message: { order?: string }): Promise<void> {
    this.paid.push(message.order ?? '');
    return Promise.resolve();
  }

  /** Saves an order and reads it back. */
  async save(order: Order): Promise<readonly Order[]> {
    await this.#database.insert({ table: ORDERS, data: { ...order } });
    return this.find(order.id);
  }

  async find(id: string): Promise<readonly Order[]> {
    const { data } = (await this.#database.query({ table: ORDERS, where: { id } })) as { data: Order[] };
    return data;
  }

  async remember(key: string, value: string): Promise<void> {
    const entry = { componentTag: 'catalogue', componentType: 'databases' };
    await this.#cache.set(key, value, { ...entry, expiry: new Date(Date.now() + 60_000) });
  }

  async recall(key: string): Promise<unknown> {
    return this.#cache.get(key);
  }
}
