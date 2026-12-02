import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
  Req,
  Query,
} from '@nestjs/common';
import { EnergyManagementService } from './energy-management.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';

@Controller('api/v1/private/energy-management')
@UseGuards(JwtAuthGuard, RolesGuard)
export class EnergyManagementController {
  constructor(private readonly service: EnergyManagementService) {}

  // ==================== METERS ====================

  @Roles(Role.ADMIN, Role.MANAGER)
  @Post('meters')
  createMeter(@Body() body: any, @Req() req: any) {
    return this.service.createMeter(req.user.organization_id, req.user.id, body);
  }

  @Roles(Role.ADMIN, Role.MANAGER, Role.USER)
  @Get('meters')
  listMeters(@Req() req: any) {
    return this.service.listMeters(req.user.organization_id);
  }

  @Roles(Role.ADMIN, Role.MANAGER, Role.USER)
  @Get('meters/:id')
  getMeter(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getMeter(req.user.organization_id, id);
  }

  // ==================== CONSUMPTION ====================

  @Roles(Role.ADMIN, Role.MANAGER, Role.USER)
  @Post('consumption')
  recordConsumption(@Body() body: any, @Req() req: any) {
    return this.service.recordConsumption(
      req.user.organization_id,
      req.user.id,
      body,
    );
  }

  @Roles(Role.ADMIN, Role.MANAGER, Role.USER)
  @Get('consumption')
  listConsumption(@Req() req: any, @Query('meterId') meterId?: string) {
    return this.service.listConsumption(req.user.organization_id, meterId);
  }

  // ==================== EMISSIONS ====================

  @Roles(Role.ADMIN, Role.MANAGER)
  @Post('emissions/calculate')
  calculateEmissions(@Body() body: any, @Req() req: any) {
    return this.service.calculateEmissions(
      req.user.organization_id,
      req.user.id,
      body,
    );
  }

  @Roles(Role.ADMIN, Role.MANAGER, Role.USER)
  @Get('emissions')
  listEmissions(@Req() req: any) {
    return this.service.listEmissions(req.user.organization_id);
  }

  // ==================== SUSTAINABILITY TARGETS ====================

  @Roles(Role.ADMIN, Role.MANAGER)
  @Post('targets')
  createTarget(@Body() body: any, @Req() req: any) {
    return this.service.createTarget(
      req.user.organization_id,
      req.user.id,
      body,
    );
  }

  @Roles(Role.ADMIN, Role.MANAGER, Role.USER)
  @Get('targets')
  listTargets(@Req() req: any) {
    return this.service.listTargets(req.user.organization_id);
  }

  // ==================== ANALYTICS ====================

  @Roles(Role.ADMIN, Role.MANAGER, Role.USER)
  @Get('analytics')
  getAnalytics(@Req() req: any) {
    return this.service.getAnalytics(req.user.organization_id);
  }
}
