import { Controller } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { DemandPlanningService } from './demand-planning.service';

@ApiTags('demand-planning')
@Controller('api/v1/demand-planning')
export class DemandPlanningController {
  constructor(private readonly demandPlanningService: DemandPlanningService) {}
}