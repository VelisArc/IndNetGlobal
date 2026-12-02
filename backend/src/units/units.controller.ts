import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';

import { Role } from '../auth/dto/login.dto';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';

import { UnitsService } from './units.service';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.PRODUCT_DESIGNER,
  Role.VIEWER,
];

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
];

/**
 * Unit-of-measure management and conversion.
 *
 * Exposes the standard catalogue, tenant-defined units, explicit conversion
 * rules, the conversion entry point and the normalisation ledger.
 */
@Controller('api/v1/private/units')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class UnitsController {
  constructor(private readonly units: UnitsService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.units.summary(req.user.organization_id);
  }

  // ---- catalogue ---------------------------------------------------------

  @Get('catalog')
  @Roles(...READ_ROLES)
  listCatalog(@Query() query: any) {
    return this.units.listCatalog(query);
  }

  @Get('catalog/:code')
  @Roles(...READ_ROLES)
  resolveCatalogUnit(@Param('code') code: string) {
    return this.units.resolveCatalogUnit(code);
  }

  // ---- conversion --------------------------------------------------------

  @Post('convert')
  @Roles(...READ_ROLES)
  convert(@Req() req: any, @Body() body: any) {
    return this.units.convert(req.user, body);
  }

  @Get('compatibility')
  @Roles(...READ_ROLES)
  compatibility(
    @Req() req: any,
    @Query('from_unit') fromUnit: string,
    @Query('to_unit') toUnit: string,
  ) {
    return this.units.checkCompatibility(
      req.user.organization_id,
      fromUnit,
      toUnit,
    );
  }

  @Post('suggest')
  @Roles(...WRITE_ROLES)
  suggest(@Req() req: any, @Body() body: any) {
    return this.units.suggestConversion(req.user, body);
  }

  @Get('normalisations')
  @Roles(...READ_ROLES)
  listNormalisations(@Req() req: any, @Query() query: any) {
    return this.units.listNormalisations(req.user.organization_id, query);
  }

  // ---- tenant units ------------------------------------------------------

  @Get('units')
  @Roles(...READ_ROLES)
  listUnits(@Req() req: any, @Query() query: any) {
    return this.units.listUnits(req.user.organization_id, query);
  }

  @Post('units')
  @Roles(...WRITE_ROLES)
  createUnit(@Req() req: any, @Body() body: any) {
    return this.units.createUnit(req.user, body);
  }

  @Get('units/:id')
  @Roles(...READ_ROLES)
  getUnit(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.units.getUnit(req.user.organization_id, id);
  }

  @Patch('units/:id')
  @Roles(...WRITE_ROLES)
  updateUnit(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.units.updateUnit(req.user, id, body);
  }

  @Delete('units/:id')
  @Roles(...WRITE_ROLES)
  deleteUnit(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.units.deleteUnit(req.user, id);
  }

  // ---- conversion rules --------------------------------------------------

  @Get('conversions')
  @Roles(...READ_ROLES)
  listConversions(@Req() req: any, @Query() query: any) {
    return this.units.listConversions(req.user.organization_id, query);
  }

  @Post('conversions')
  @Roles(...WRITE_ROLES)
  createConversion(@Req() req: any, @Body() body: any) {
    return this.units.createConversion(req.user, body);
  }

  @Delete('conversions/:id')
  @Roles(...WRITE_ROLES)
  deleteConversion(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.units.deleteConversion(req.user, id);
  }
}
