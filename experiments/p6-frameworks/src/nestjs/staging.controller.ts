import { Env } from '@ductape/nestjs';
import { Controller, Get, Inject, Param } from '@nestjs/common';
import { ShopService, type Order } from './shop.service.js';

/** The same order lookup, for the staging environment. */
@Controller('staging')
@Env('stg')
export class StagingController {
  readonly #shop: ShopService;

  constructor(@Inject(ShopService) shop: ShopService) {
    this.#shop = shop;
  }

  @Get('orders/:id')
  async find(@Param('id') id: string): Promise<readonly Order[]> {
    return this.#shop.find(id);
  }
}
