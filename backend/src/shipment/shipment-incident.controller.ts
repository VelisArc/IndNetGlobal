import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { ShipmentIncidentService } from './shipment-incident.service';

const MANAGE = [
  Role.OWNER,
  Role.SUPER_ADMIN,
  Role.WORKSPACE_OWNER,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
];
const READ = [
  ...MANAGE,
  Role.APPROVER,
  Role.PRODUCT_DESIGNER,
  Role.FINANCE_VIEWER,
  Role.VIEWER,
];

@Controller('api/v1/private')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(...READ)
export class ShipmentIncidentController {
  constructor(private readonly incidents: ShipmentIncidentService) {}

  @Get('shipment-incidents')
  list(
    @Req() req: any,
    @Query() query: { shipment_id?: string; status?: string; page?: string },
  ) {
    return this.incidents.list(req.user.organization_id, query);
  }

  @Get('shipment-incidents/:id')
  detail(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.incidents.detail(req.user.organization_id, id);
  }

  @Get('shipments/:id/receiving')
  receiving(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('page') page?: string,
  ) {
    return this.incidents.receiving(req.user.organization_id, id, page);
  }

  @Post('shipments/:id/incidents')
  @Roles(...MANAGE)
  create(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body()
    body: {
      type?: string;
      description?: string;
      assignee_id?: string | null;
      due_at?: string | null;
    },
  ) {
    return this.incidents.create(
      req.user.organization_id,
      req.user.id,
      id,
      body,
    );
  }

  @Patch('shipment-incidents/:id')
  @Roles(...MANAGE)
  update(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body()
    body: {
      version?: number;
      status?: string;
      assignee_id?: string | null;
      due_at?: string | null;
      note?: string;
    },
  ) {
    return this.incidents.update(
      req.user.organization_id,
      req.user.id,
      id,
      body,
    );
  }

  @Post('shipments/:id/reforecast')
  @Roles(...MANAGE)
  reforecast(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body()
    body: {
      estimated_delivery?: string;
      previous_estimated_delivery?: string | null;
      reason?: string;
    },
  ) {
    return this.incidents.reforecast(
      req.user.organization_id,
      req.user.id,
      id,
      body,
    );
  }
}
