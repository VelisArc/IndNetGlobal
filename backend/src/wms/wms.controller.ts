import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../decorators/current-user.decorator';
import { OrganizationScope } from '../decorators/organization-scope.decorator';
import { Roles } from '../decorators/roles.decorator';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../guards/roles.guard';
import { Role } from '../iam/enums/role.enum';
import { Location, LocationStatus, LocationType } from './entities/location.entity';
import { InventoryStatus } from './entities/inventory.entity';
import { Warehouse, WarehouseStatus, WarehouseType } from './entities/warehouse.entity';
import { WarehouseZone } from './entities/warehouse-zone.entity';
import { WaveStatus, WaveType } from './entities/wave.entity';
import { WaveTaskStatus, WaveTaskType } from './entities/wave-task.entity';
import { WmsService } from './wms.service';

const READ_ROLES = [
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.VIEWER,
];
const WRITE_ROLES = [Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER];

@ApiTags('wms')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/wms')
export class WmsController {
  constructor(private readonly wmsService: WmsService) {}

  @Get('warehouses')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List organization warehouses' })
  listWarehouses(
    @OrganizationScope() organizationId: string,
    @Query('search') search?: string,
    @Query('type') type?: WarehouseType,
    @Query('status') status?: WarehouseStatus,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.wmsService.listWarehouses(organizationId, { search, type, status, page, limit });
  }

  @Post('warehouses')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Create a warehouse' })
  createWarehouse(
    @OrganizationScope() organizationId: string,
    @CurrentUser() user: { id: string },
    @Body() body: Partial<Warehouse>,
  ) {
    return this.wmsService.createWarehouse(organizationId, user.id, body);
  }

  @Get('warehouses/:id')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Get a warehouse' })
  getWarehouse(
    @OrganizationScope() organizationId: string,
    @Param('id') id: string,
  ) {
    return this.wmsService.getWarehouse(organizationId, id);
  }

  @Patch('warehouses/:id')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Update a warehouse' })
  updateWarehouse(
    @OrganizationScope() organizationId: string,
    @Param('id') id: string,
    @Body() body: Partial<Warehouse>,
  ) {
    return this.wmsService.updateWarehouse(organizationId, id, body);
  }

  @Get('warehouses/:id/zones')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List warehouse zones' })
  listZones(
    @OrganizationScope() organizationId: string,
    @Param('id') warehouseId: string,
  ) {
    return this.wmsService.listZones(organizationId, warehouseId);
  }

  @Post('warehouses/:id/zones')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Create a warehouse zone' })
  createZone(
    @OrganizationScope() organizationId: string,
    @Param('id') warehouseId: string,
    @Body() body: Partial<WarehouseZone>,
  ) {
    return this.wmsService.createZone(organizationId, warehouseId, body);
  }

  @Patch('zones/:id')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Update a warehouse zone' })
  updateZone(
    @OrganizationScope() organizationId: string,
    @Param('id') id: string,
    @Body() body: Partial<WarehouseZone>,
  ) {
    return this.wmsService.updateZone(organizationId, id, body);
  }

  @Get('warehouses/:id/locations')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List warehouse locations' })
  listLocations(
    @OrganizationScope() organizationId: string,
    @Param('id') warehouseId: string,
    @Query('zoneId') zoneId?: string,
    @Query('status') status?: LocationStatus,
    @Query('type') type?: LocationType,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.wmsService.listLocations(organizationId, warehouseId, {
      zoneId, status, type, page, limit,
    });
  }

  @Post('warehouses/:id/locations')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Create a warehouse location' })
  createLocation(
    @OrganizationScope() organizationId: string,
    @Param('id') warehouseId: string,
    @Body() body: Partial<Location>,
  ) {
    return this.wmsService.createLocation(organizationId, warehouseId, body);
  }

  @Patch('locations/:id')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Update a warehouse location' })
  updateLocation(
    @OrganizationScope() organizationId: string,
    @Param('id') id: string,
    @Body() body: Partial<Location>,
  ) {
    return this.wmsService.updateLocation(organizationId, id, body);
  }

  @Get('inventory')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List warehouse inventory without changing stock' })
  listInventory(
    @OrganizationScope() organizationId: string,
    @Query('warehouseId') warehouseId?: string,
    @Query('locationId') locationId?: string,
    @Query('productId') productId?: string,
    @Query('status') status?: InventoryStatus,
    @Query('lotNumber') lotNumber?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.wmsService.listInventory(organizationId, {
      warehouseId, locationId, productId, status, lotNumber, page, limit,
    });
  }

  @Get('waves')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List warehouse execution waves' })
  listWaves(
    @OrganizationScope() organizationId: string,
    @Query('warehouseId') warehouseId?: string,
    @Query('status') status?: WaveStatus,
    @Query('type') type?: WaveType,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.wmsService.listWaves(organizationId, { warehouseId, status, type, page, limit });
  }

  @Get('wave-tasks')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List warehouse execution tasks' })
  listWaveTasks(
    @OrganizationScope() organizationId: string,
    @Query('waveId') waveId?: string,
    @Query('status') status?: WaveTaskStatus,
    @Query('type') type?: WaveTaskType,
    @Query('assignedToId') assignedToId?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.wmsService.listWaveTasks(organizationId, {
      waveId, status, type, assignedToId, page, limit,
    });
  }
}
