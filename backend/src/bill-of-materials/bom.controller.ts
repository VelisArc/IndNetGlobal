import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { BomService } from './services/bom.service';
import {
  CreateBomDto,
  BomStatusDto,
  BomLineDto,
  CreateKitDto,
  KitStatusDto,
  CreateAssemblyOrderDto,
  IssueComponentsDto,
  CompleteAssemblyDto,
  AssemblyStatusDto,
  ReplenishmentDto,
} from './dto';

@ApiTags('bill-of-materials')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/bom')
export class BomController {
  constructor(private readonly bom: BomService) {}

  @Post('boms')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Create a multi-level BOM with component lines' })
  createBom(@CurrentUser() user: any, @Body() dto: CreateBomDto) {
    return this.bom.createBom(user.sub, user.organization_id, dto);
  }

  @Get('boms')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List BOMs' })
  listBoms(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('sku') sku?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.bom.listBoms(user.organization_id, {
      status,
      sku,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Get('boms/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a BOM with its lines' })
  getBom(@CurrentUser() user: any, @Param('id') id: string) {
    return this.bom.getBom(user.organization_id, id);
  }

  @Patch('boms/:id/status')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Activate, obsolete or revert a BOM (cycle-checked)' })
  setBomStatus(@CurrentUser() user: any, @Param('id') id: string, @Body() dto: BomStatusDto) {
    return this.bom.setBomStatus(user.sub, user.organization_id, id, dto.status);
  }

  @Post('boms/:id/lines')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Append a component line to a draft BOM' })
  addBomLine(@CurrentUser() user: any, @Param('id') id: string, @Body() dto: BomLineDto) {
    return this.bom.addBomLine(user.sub, user.organization_id, id, dto);
  }

  @Get('boms/:id/explosion')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Explode a BOM into multi-level component requirements' })
  getExplosion(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Query('quantity') quantity = '1',
  ) {
    return this.bom.getExplosion(user.organization_id, id, parseFloat(quantity) || 1);
  }

  @Get('where-used')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Find every BOM that consumes a component' })
  whereUsed(@CurrentUser() user: any, @Query('sku') sku: string) {
    return this.bom.getWhereUsed(user.organization_id, sku || '');
  }

  @Post('kits')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Define a sellable/assemblable kit' })
  createKit(@CurrentUser() user: any, @Body() dto: CreateKitDto) {
    return this.bom.createKit(user.sub, user.organization_id, dto);
  }

  @Get('kits')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List kits' })
  listKits(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.bom.listKits(user.organization_id, {
      status,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Patch('kits/:id/status')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Activate or retire a kit' })
  setKitStatus(@CurrentUser() user: any, @Param('id') id: string, @Body() dto: KitStatusDto) {
    return this.bom.setKitStatus(user.sub, user.organization_id, id, dto.status);
  }

  @Post('assembly-orders')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Create an assembly order with a feasibility snapshot' })
  createOrder(@CurrentUser() user: any, @Body() dto: CreateAssemblyOrderDto) {
    return this.bom.createAssemblyOrder(user.sub, user.organization_id, dto);
  }

  @Get('assembly-orders')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List assembly orders' })
  listOrders(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('bomId') bomId?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.bom.listOrders(user.organization_id, {
      status,
      bomId,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Get('assembly-orders/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get an assembly order with component consumptions' })
  getOrder(@CurrentUser() user: any, @Param('id') id: string) {
    return this.bom.getOrder(user.organization_id, id);
  }

  @Post('assembly-orders/:id/release')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Release an order when no component is short' })
  releaseOrder(@CurrentUser() user: any, @Param('id') id: string) {
    return this.bom.releaseOrder(user.sub, user.organization_id, id);
  }

  @Post('assembly-orders/:id/start')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Start a released assembly order' })
  startOrder(@CurrentUser() user: any, @Param('id') id: string) {
    return this.bom.startOrder(user.sub, user.organization_id, id);
  }

  @Post('assembly-orders/:id/issue')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Issue components to an in-progress assembly' })
  issueComponents(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: IssueComponentsDto,
  ) {
    return this.bom.issueComponents(user.sub, user.organization_id, id, dto.lines);
  }

  @Post('assembly-orders/:id/complete')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Complete an assembly and score its yield' })
  completeOrder(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: CompleteAssemblyDto,
  ) {
    return this.bom.completeOrder(user.sub, user.organization_id, id, dto);
  }

  @Patch('assembly-orders/:id/status')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Scrap or cancel an open assembly order' })
  setOrderStatus(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: AssemblyStatusDto,
  ) {
    return this.bom.setOrderStatus(user.sub, user.organization_id, id, dto.status);
  }

  @Post('assembly-orders/:id/replenishment')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Suggest component replenishment for an assembly order' })
  replenishment(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: ReplenishmentDto,
  ) {
    return this.bom.suggestReplenishment(user.organization_id, id, dto);
  }

  @Get('dashboard')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'BOM and assembly dashboard' })
  dashboard(@CurrentUser() user: any) {
    return this.bom.getDashboardStats(user.organization_id);
  }
}
