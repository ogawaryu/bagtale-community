import { Module } from '@nestjs/common';
import { GeoController } from './geo.controller.js';
import { GeoLimits } from './geo.limits.js';
import { GeoService } from './geo.service.js';

@Module({
  controllers: [GeoController],
  providers: [GeoService, GeoLimits],
  exports: [GeoLimits, GeoService],
})
export class GeoModule {}
