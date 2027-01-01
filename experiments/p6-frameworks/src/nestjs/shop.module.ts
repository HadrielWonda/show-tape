import { DuctapeCacheModule, DuctapeDatabaseModule, DuctapeModule } from '@ductape/nestjs';
import { Module } from '@nestjs/common';
import { settings } from '@showtape/experiment-support';
import { CACHE, DATABASE } from './names.js';
import { ShopController } from './shop.controller.js';
import { ShopService } from './shop.service.js';
import { StagingController } from './staging.controller.js';

@Module({
  imports: [
    DuctapeModule.forRootAsync({
      useFactory: () => ({
        accessKey: settings.accessKey,
        product: settings.product,
        env: settings.env,
        redisUrl: process.env.REDIS_URL,
        runtimeSync: false,
      }),
    } as never),
    DuctapeDatabaseModule.register({ tags: [DATABASE] }),
    DuctapeCacheModule.register({ tags: [CACHE] }),
  ],
  controllers: [ShopController, StagingController],
  providers: [ShopService],
})
export class ShopModule {}
