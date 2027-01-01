import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ReasonFilter } from './reason.filter.js';
import { ShopModule } from './shop.module.js';
import { ShopService } from './shop.service.js';

/** What a route answered. */
export interface Reply {
  readonly status: number;
  readonly body: unknown;
  readonly headers: Headers;
}

/** The shop, running on a free port. */
export class ShopApp {
  readonly service: ShopService;
  readonly #app: INestApplication;
  readonly #url: string;

  private constructor(app: INestApplication, url: string) {
    this.#app = app;
    this.#url = url;
    this.service = app.get(ShopService);
  }

  static async start(): Promise<ShopApp> {
    // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment -- NestJS types its options as a class
    const app = await NestFactory.create(ShopModule, { logger: false, abortOnError: false });
    app.useGlobalFilters(new ReasonFilter(app.getHttpAdapter()));
    await app.listen(0, '127.0.0.1');
    return new ShopApp(app, await app.getUrl());
  }

  async post(path: string, body: object): Promise<Reply> {
    const headers = { 'content-type': 'application/json' };
    return read(await fetch(`${this.#url}/${path}`, { method: 'POST', headers, body: JSON.stringify(body) }));
  }

  async get(path: string): Promise<Reply> {
    return read(await fetch(`${this.#url}/${path}`));
  }

  async stop(): Promise<void> {
    await this.#app.close();
  }
}

async function read(response: Response): Promise<Reply> {
  const text = await response.text();
  const body: unknown = text === '' ? null : JSON.parse(text);
  return { status: response.status, body, headers: response.headers };
}
