import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { WithholdingTaxService } from './withholding-tax.service';
import {
  ComputePreviewDto,
  CreateDeducteeDto,
  CreateSectionDto,
  CreateTransactionDto,
  DepositDeductionDto,
  IssueCertificateDto,
  ReconcileDto,
  SectionStatusDto,
  UpdateDeducteeDto,
  UpdateSectionDto,
} from './dto';

@ApiTags('withholding-tax')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/withholding-tax')
export class WithholdingTaxController {
  constructor(private readonly withholding: WithholdingTaxService) {}

  @Get('dashboard')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Withholding tax dashboard' })
  dashboard(@CurrentUser() user: any) {
    return this.withholding.getDashboard(user.organization_id);
  }

  @Get('sections')
  @Roles('admin', 'owner', 'member', 'viewer')
  listSections(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('kind') kind?: string,
  ) {
    return this.withholding.listSections(user.organization_id, { status, kind });
  }

  @Post('sections')
  @Roles('admin', 'owner', 'member')
  createSection(@CurrentUser() user: any, @Body() dto: CreateSectionDto) {
    return this.withholding.createSection(user.sub, user.organization_id, dto);
  }

  @Patch('sections/:id')
  @Roles('admin', 'owner', 'member')
  updateSection(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSectionDto,
  ) {
    return this.withholding.updateSection(user.sub, user.organization_id, id, dto);
  }

  @Patch('sections/:id/status')
  @Roles('admin', 'owner')
  setSectionStatus(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SectionStatusDto,
  ) {
    return this.withholding.setSectionStatus(user.sub, user.organization_id, id, dto.status);
  }

  @Get('deductees')
  @Roles('admin', 'owner', 'member', 'viewer')
  listDeductees(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('search') search?: string,
  ) {
    return this.withholding.listDeductees(user.organization_id, { status, search });
  }

  @Post('deductees')
  @Roles('admin', 'owner', 'member')
  createDeductee(@CurrentUser() user: any, @Body() dto: CreateDeducteeDto) {
    return this.withholding.createDeductee(user.sub, user.organization_id, dto);
  }

  @Patch('deductees/:id')
  @Roles('admin', 'owner', 'member')
  updateDeductee(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDeducteeDto,
  ) {
    return this.withholding.updateDeductee(user.sub, user.organization_id, id, dto);
  }

  @Post('compute-preview')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Preview the withholding on a hypothetical payment' })
  computePreview(@CurrentUser() user: any, @Body() dto: ComputePreviewDto) {
    return this.withholding.computePreview(user.organization_id, dto);
  }

  @Get('transactions')
  @Roles('admin', 'owner', 'member', 'viewer')
  listTransactions(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('deducteeId') deducteeId?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.withholding.listTransactions(user.organization_id, {
      status,
      deducteeId,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('transactions')
  @Roles('admin', 'owner', 'member')
  createTransaction(@CurrentUser() user: any, @Body() dto: CreateTransactionDto) {
    return this.withholding.createTransaction(user.sub, user.organization_id, dto);
  }

  @Get('transactions/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  getTransaction(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.withholding.getTransaction(user.organization_id, id);
  }

  @Get('deductions')
  @Roles('admin', 'owner', 'member', 'viewer')
  listDeductions(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('sectionId') sectionId?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.withholding.listDeductions(user.organization_id, {
      status,
      sectionId,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('deductions/:id/deposit')
  @Roles('admin', 'owner')
  depositDeduction(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DepositDeductionDto,
  ) {
    return this.withholding.depositDeduction(user.sub, user.organization_id, id, dto);
  }

  @Get('certificates')
  @Roles('admin', 'owner', 'member', 'viewer')
  listCertificates(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('deducteeId') deducteeId?: string,
  ) {
    return this.withholding.listCertificates(user.organization_id, { status, deducteeId });
  }

  @Get('certificates/preview')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Preview quarterly certificate aggregation' })
  certificatePreview(@CurrentUser() user: any) {
    return this.withholding.certificatePreview(user.organization_id);
  }

  @Post('certificates')
  @Roles('admin', 'owner')
  issueCertificate(@CurrentUser() user: any, @Body() dto: IssueCertificateDto) {
    return this.withholding.issueCertificate(user.sub, user.organization_id, dto);
  }

  @Post('reconcile')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Reconcile deducted tax against government challans' })
  reconcile(@CurrentUser() user: any, @Body() dto: ReconcileDto) {
    return this.withholding.reconcile(user.organization_id, dto);
  }

  @Get('events')
  @Roles('admin', 'owner', 'member', 'viewer')
  listEvents(
    @CurrentUser() user: any,
    @Query('entityType') entityType?: string,
    @Query('entityId') entityId?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '50',
  ) {
    return this.withholding.listEvents(user.organization_id, {
      entityType,
      entityId,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }
}