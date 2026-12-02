import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
  DefaultValuePipe,
  ParseIntPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery, ApiParam } from '@nestjs/swagger';
import { EinvoicingComplianceService } from '../services/einvoicing-compliance.service';
import {
  CreateEinvoiceDocumentDto,
  UpdateEinvoiceDocumentDto,
  EinvoiceDocumentResponseDto,
  ListEinvoiceDocumentsDto,
  ValidateEinvoiceDto,
  ValidationResultDto,
  TransmitEinvoiceDto,
  CreateComplianceRuleDto,
  EinvoiceComplianceStatsDto,
} from '../dto';
import { AuthGuard } from '../../guards/auth.guard';
import { PermissionsGuard } from '../../guards/permissions.guard';
import { RequirePermissions } from '../../guards/permissions.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';
import {
  EinvoiceDocument,
  EinvoiceValidationResult,
  EinvoiceTransmission,
  EinvoiceComplianceRule,
  InvoiceType,
  InvoiceFormat,
  ComplianceStatus,
} from '../entities';

@ApiTags('E-Invoicing Compliance Engine')
@ApiBearerAuth()
@Controller('api/v1/private/einvoicing-compliance')
@UseGuards(AuthGuard, PermissionsGuard)
export class EinvoicingComplianceController {
  constructor(
    private readonly complianceService: EinvoicingComplianceService,
  ) {}

  @Post('documents')
  @RequirePermissions('einvoice:write')
  @ApiOperation({ summary: 'Create an e-invoice document' })
  @ApiResponse({ status: 201, description: 'Document created', type: EinvoiceDocument })
  async createDocument(
    @CurrentUser() user: User,
    @Body() createDto: CreateEinvoiceDocumentDto,
  ): Promise<EinvoiceDocument> {
    return this.complianceService.createDocument(
      user.organization_id,
      createDto,
      user.id,
    );
  }

  @Get('documents')
  @RequirePermissions('einvoice:read')
  @ApiOperation({ summary: 'List e-invoice documents' })
  @ApiQuery({ name: 'complianceStatus', required: false, enum: Object.values(ComplianceStatus) })
  @ApiQuery({ name: 'invoiceType', required: false, enum: Object.values(InvoiceType) })
  @ApiQuery({ name: 'invoiceFormat', required: false, enum: Object.values(InvoiceFormat) })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 20 })
  async listDocuments(
    @CurrentUser() user: User,
    @Query() filters: ListEinvoiceDocumentsDto,
  ): Promise<{ data: EinvoiceDocument[]; total: number }> {
    return this.complianceService.findDocuments(user.organization_id, filters);
  }

  @Get('documents/:documentId')
  @RequirePermissions('einvoice:read')
  @ApiOperation({ summary: 'Get an e-invoice document by ID' })
  @ApiResponse({ status: 200, description: 'Document found', type: EinvoiceDocument })
  @ApiParam({ name: 'documentId', description: 'Document UUID' })
  async getDocument(
    @CurrentUser() user: User,
    @Param('documentId', ParseUUIDPipe) documentId: string,
  ): Promise<EinvoiceDocument> {
    return this.complianceService.findDocumentById(user.organization_id, documentId);
  }

  @Patch('documents/:documentId')
  @RequirePermissions('einvoice:write')
  @ApiOperation({ summary: 'Update an e-invoice document' })
  @ApiResponse({ status: 200, description: 'Document updated', type: EinvoiceDocument })
  @ApiParam({ name: 'documentId', description: 'Document UUID' })
  async updateDocument(
    @CurrentUser() user: User,
    @Param('documentId', ParseUUIDPipe) documentId: string,
    @Body() updateDto: UpdateEinvoiceDocumentDto,
  ): Promise<EinvoiceDocument> {
    return this.complianceService.updateDocument(
      user.organization_id,
      documentId,
      updateDto,
      user.id,
    );
  }

  @Delete('documents/:documentId')
  @RequirePermissions('einvoice:delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an e-invoice document' })
  @ApiParam({ name: 'documentId', description: 'Document UUID' })
  async deleteDocument(
    @CurrentUser() user: User,
    @Param('documentId', ParseUUIDPipe) documentId: string,
  ): Promise<void> {
    return this.complianceService.deleteDocument(user.organization_id, documentId);
  }

  @Post('documents/:documentId/validate')
  @RequirePermissions('einvoice:write')
  @ApiOperation({ summary: 'Validate an e-invoice document for compliance' })
  @ApiResponse({ status: 200, description: 'Validation results' })
  @ApiParam({ name: 'documentId', description: 'Document UUID' })
  async validateDocument(
    @CurrentUser() user: User,
    @Param('documentId', ParseUUIDPipe) documentId: string,
    @Body() validateDto: ValidateEinvoiceDto,
  ): Promise<{ document: EinvoiceDocument; results: ValidationResultDto[] }> {
    return this.complianceService.validateDocument(
      user.organization_id,
      documentId,
      validateDto,
    );
  }

  @Post('documents/:documentId/transmit')
  @RequirePermissions('einvoice:write')
  @ApiOperation({ summary: 'Transmit an e-invoice document' })
  @ApiResponse({ status: 201, description: 'Transmission created', type: EinvoiceTransmission })
  @ApiParam({ name: 'documentId', description: 'Document UUID' })
  async transmitDocument(
    @CurrentUser() user: User,
    @Param('documentId', ParseUUIDPipe) documentId: string,
    @Body() transmitDto: TransmitEinvoiceDto,
  ): Promise<EinvoiceTransmission> {
    return this.complianceService.transmitDocument(
      user.organization_id,
      documentId,
      transmitDto,
    );
  }

  @Get('documents/:documentId/transmissions')
  @RequirePermissions('einvoice:read')
  @ApiOperation({ summary: 'List transmissions for a document' })
  @ApiParam({ name: 'documentId', description: 'Document UUID' })
  async listTransmissions(
    @CurrentUser() user: User,
    @Param('documentId', ParseUUIDPipe) documentId: string,
  ): Promise<EinvoiceTransmission[]> {
    return this.complianceService.findTransmissions(user.organization_id, documentId);
  }

  @Post('compliance-rules')
  @RequirePermissions('einvoice:write')
  @ApiOperation({ summary: 'Create a compliance rule' })
  @ApiResponse({ status: 201, description: 'Rule created', type: EinvoiceComplianceRule })
  async createComplianceRule(
    @CurrentUser() user: User,
    @Body() createDto: CreateComplianceRuleDto,
  ): Promise<EinvoiceComplianceRule> {
    return this.complianceService.createComplianceRule(
      user.organization_id,
      createDto,
      user.id,
    );
  }

  @Get('compliance-rules')
  @RequirePermissions('einvoice:read')
  @ApiOperation({ summary: 'List compliance rules' })
  async listComplianceRules(
    @CurrentUser() user: User,
  ): Promise<EinvoiceComplianceRule[]> {
    return this.complianceService.findComplianceRules(user.organization_id);
  }

  @Get('stats')
  @RequirePermissions('einvoice:read')
  @ApiOperation({ summary: 'Get e-invoicing compliance statistics' })
  @ApiResponse({ status: 200, description: 'Compliance stats', type: EinvoiceComplianceStatsDto })
  async getStats(
    @CurrentUser() user: User,
  ): Promise<EinvoiceComplianceStatsDto> {
    return this.complianceService.getStats(user.organization_id);
  }
}
