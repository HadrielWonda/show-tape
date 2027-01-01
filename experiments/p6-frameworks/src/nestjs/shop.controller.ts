import { Api, DuctapeRateLimitGuard, Events, Quota, RateLimit, Session } from '@ductape/nestjs';
import { Body, Controller, Get, Inject, Param, Post, UseGuards } from '@nestjs/common';
import { CHARGE, CHECKOUT_LIMIT, EMAIL_QUOTA, PAID, SESSION } from './names.js';
import { ShopService, type Order } from './shop.service.js';

/** The routes of a small shop, with Ductape's decorators on the routes themselves. */
@Controller('shop')
export class ShopController {
  readonly #shop: ShopService;

  constructor(@Inject(ShopService) shop: ShopService) {
    this.#shop = shop;
  }

  @Post('charge')
  @Api(CHARGE)
  charge(@Body() input: object): object {
    return input;
  }

  @Post('charge-in-service')
  async chargeInService(@Body() input: Record<string, unknown>): Promise<unknown> {
    return this.#shop.charge(input);
  }

  @Post('announce')
  @Events.Produce({ event: PAID })
  announce(@Body() message: object): object {
    return message;
  }

  @Post('announce-in-service')
  async announceInService(@Body() message: { order: string }): Promise<unknown> {
    return this.#shop.announce(message);
  }

  @Post('orders')
  async save(@Body() order: Order): Promise<readonly Order[]> {
    return this.#shop.save(order);
  }

  @Get('orders/:id')
  async find(@Param('id') id: string): Promise<readonly Order[]> {
    return this.#shop.find(id);
  }

  @Post('remember')
  async remember(@Body() entry: { key: string; value: string }): Promise<void> {
    await this.#shop.remember(entry.key, entry.value);
  }

  @Get('recall/:key')
  async recall(@Param('key') key: string): Promise<unknown> {
    return { value: await this.#shop.recall(key) };
  }

  @Post('sign-in')
  @Session.Start({ tag: SESSION })
  signIn(@Body() customer: object): object {
    return customer;
  }

  @Post('who')
  @Session.Verify({ tag: SESSION })
  who(@Body() token: object): object {
    return token;
  }

  @Post('email-split')
  @Quota.Run({ tag: EMAIL_QUOTA })
  emailSplit(@Body() message: object): object {
    return message;
  }

  @Post('limited')
  @UseGuards(DuctapeRateLimitGuard)
  @RateLimit({ tag: CHECKOUT_LIMIT, keys: { customer: { source: 'body', path: 'customer' } } })
  limited(): object {
    return { ok: true };
  }
}
