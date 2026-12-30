import { Module } from '@nestjs/common';
import { GeoModule } from '../geo/geo.module.js';
import { PlanController, PlansController } from './plans.controller.js';
import { PlansService } from './plans.service.js';

@Module({
  imports: [GeoModule],
  controllers: [PlanController, PlansController],
  providers: [PlansService],
  exports: [PlansService],
})
export class PlansModule {}
