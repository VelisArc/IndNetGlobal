import {
  Controller,
  Get,
  Post,
  Put,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';

import { CbamComplianceService } from './cbam-compliance.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../iam/entities/user.entity';

import {
  CreateCbamReportDto,
  UpdateCbamReportDto,
  AddMeasurementDto,
  SupplierDeclarationDto,
  CbamReportQueryDto,
} from './dto/cbam-report.dto';

@ApiTags('CBAM Compliance')
@ApiBearerAuth()
@Controller('api/v1/private/cbam')
@UseGuards(JwtAuthGuard, RolesGuard)
export class CbamComplianceController {
  constructor(private readonly service: CbamComplianceService) {}

  @Post('reports')
  @Roles('owner', 'admin', 'compliance_manager', 'sustainability_manager', 'procurement_manager')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a CBAM report' })
  async createReport(
    @CurrentUser() user: User,
    @Body() data: CreateCbamReportDto,
  ) {
    return this.service.createReport(user.organization_id, user.id, data);
  }

  @Get('reports')
  @Roles('owner', 'admin', 'compliance_manager', 'sustainability_manager', 'procurement_manager', 'analyst', 'viewer')
  @ApiOperation({ summary: 'List CBAM reports' })
  async listReports(@CurrentUser() user: User, @Query() query: CbamReportQueryDto) {
    return this.service.listReports(user.organization_id, query);
  }

  @Get('reports/:id')
  @Roles('owner', 'admin', 'compliance_manager', 'sustainability_manager', 'procurement_manager', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Get a CBAM report by ID' })
  async getReport(@CurrentUser() user: User, @Param('id') id: string) {
    return this.service.getReport(user.organization_id, id);
  }

  @Put('reports/:id')
  @Roles('owner', 'admin', 'compliance_manager', 'sustainability_manager', 'procurement_manager')
  @ApiOperation({ summary: 'Update a CBAM report' })
  async updateReport(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() data: UpdateCbamReportDto,
  ) {
    return this.service.updateReport(user.organization_id, id, user.id, data);
  }

  @Post('reports/:id/measurements')
  @Roles('owner', 'admin', 'compliance_manager', 'sustainability_manager', 'procurement_manager')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Add an emission measurement to a CBAM report' })
  async addMeasurement(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() data: AddMeasurementDto,
  ) {
    return this.service.addMeasurement(user.organization_id, id, user.id, data);
  }

  @Get('reports/:id/measurements')
  @Roles('owner', 'admin', 'compliance_manager', 'sustainability_manager', 'procurement_manager', 'analyst', 'viewer')
  @ApiOperation({ summary: 'List emission measurements for a CBAM report' })
  async listMeasurements(@CurrentUser() user: User, @Param('id') id: string) {
    return this.service.listMeasurements(user.organization_id, id);
  }

  @Post('supplier-declarations')
  @Roles('owner', 'admin', 'compliance_manager', 'sustainability_manager', 'procurement_manager')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a supplier CBAM declaration' })
  async createSupplierDeclaration(
    @CurrentUser() user: User,
    @Body() data: SupplierDeclarationDto,
  ) {
    return this.service.createSupplierDeclaration(user.organization_id, user.id, data);
  }

  @Get('supplier-declarations')
  @Roles('owner', 'admin', 'compliance_manager', 'sustainability_manager', 'procurement_manager', 'analyst', 'viewer')
  @ApiOperation({ summary: 'List active supplier CBAM declarations' })
  async listSupplierDeclarations(
    @CurrentUser() user: User,
    @Query('goods_category') goodsCategory?: string,
  ) {
    return this.service.listSupplierDeclarations(user.organization_id, goodsCategory);
  }

  @Post('reports/:id/submit')
  @Roles('owner', 'admin', 'compliance_manager', 'sustainability_manager')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Submit a CBAM report' })
  async submitReport(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ) {
    return this.service.submitReport(user.organization_id, id, user.id);
  }

  @Post('reports/:id/accept')
  @Roles('owner', 'admin', 'compliance_manager')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Accept a submitted CBAM report' })
  async acceptReport(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ) {
    return this.service.acceptReport(user.organization_id, id, user.id);
  }

  @Post('reports/:id/reject')
  @Roles('owner', 'admin', 'compliance_manager')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reject a submitted CBAM report' })
  async rejectReport(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body('reason') reason: string,
  ) {
    return this.service.rejectReport(user.organization_id, id, user.id, reason);
  }

  @Get('summary')
  @Roles('owner', 'admin', 'compliance_manager', 'sustainability_manager', 'procurement_manager', 'analyst')
  @ApiOperation({ summary: 'Get CBAM compliance summary' })
  async getSummary(@CurrentUser() user: User) {
    return this.service.getSummary(user.organization_id);
  }
}
