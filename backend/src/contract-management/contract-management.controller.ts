import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
  Req,
  UploadedFile,
  UseInterceptors,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { existsSync, mkdirSync } from 'fs';
import { extname, isAbsolute, join } from 'path';
import { v4 as uuidv4 } from 'uuid';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiParam, ApiQuery, ApiConsumes } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { appConfig } from '../config/app.config';
import { decodeUploadFilename } from '../utils/upload-validation.util';

import { ContractManagementService } from './contract-management.service';

const CONTRACT_UPLOAD_DIR = isAbsolute(appConfig.uploadDir)
  ? join(appConfig.uploadDir, 'documents')
  : join(process.cwd(), appConfig.uploadDir, 'documents');
import {
  CreateContractDto,
  UpdateContractDto,
  ContractQueryDto,
} from './dto/contract.dto';
import {
  CreateContractVersionDto,
  UpdateContractVersionDto,
  ContractVersionQueryDto,
  CompareVersionsDto,
} from './dto/contract-version.dto';
import {
  CreateContractApprovalDto,
  UpdateContractApprovalDto,
  ContractApprovalQueryDto,
  SubmitApprovalDto,
} from './dto/contract-approval.dto';
import {
  CreateContractObligationDto,
  UpdateContractObligationDto,
  ContractObligationQueryDto,
  TrackObligationDto,
} from './dto/contract-obligation.dto';
import {
  CreateContractDocumentDto,
  UpdateContractDocumentDto,
  ContractDocumentQueryDto,
} from './dto/contract-document.dto';
import {
  CreateContractSignatureDto,
  UpdateContractSignatureDto,
  ContractSignatureQueryDto,
  InitiateSignatureDto,
} from './dto/contract-signature.dto';
import {
  CreateContractAmendmentDto,
  UpdateContractAmendmentDto,
  ContractAmendmentQueryDto,
} from './dto/contract-amendment.dto';
import {
  CreateContractMilestoneDto,
  UpdateContractMilestoneDto,
  ContractMilestoneQueryDto,
} from './dto/contract-milestone.dto';
import {
  CreateContractLineDto,
  UpdateContractLineDto,
  ContractLineQueryDto,
} from './dto/contract-line.dto';

@ApiTags('Contract Management')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('api/v1/contract-management')
export class ContractManagementController {
  constructor(private readonly contractManagementService: ContractManagementService) {}

  // ==================== CONTRACT ENDPOINTS ====================

  @Post('contracts')
  @ApiOperation({ summary: 'Create a new contract' })
  @ApiResponse({ status: 201, description: 'Contract created successfully' })
  async createContract(
    @Req() req: any,
    @Body() dto: CreateContractDto,
  ) {
    return this.contractManagementService.createContract(req.user.organization_id, req.user.id, dto);
  }

  @Get('contracts')
  @ApiOperation({ summary: 'Get all contracts with filtering and pagination' })
  @ApiResponse({ status: 200, description: 'List of contracts' })
  async getContracts(
    @Req() req: any,
    @Query() query: ContractQueryDto,
  ) {
    return this.contractManagementService.getContracts(req.user.organization_id, query);
  }

  @Get('contracts/stats')
  @ApiOperation({ summary: 'Get contract statistics' })
  @ApiResponse({ status: 200, description: 'Contract statistics' })
  async getContractStats(@Req() req: any) {
    return this.contractManagementService.getContractStats(req.user.organization_id);
  }

  @Get('contracts/analytics')
  @ApiOperation({ summary: 'Get contract analytics' })
  @ApiResponse({ status: 200, description: 'Contract analytics' })
  @ApiQuery({ name: 'type', required: false, enum: ['purchase_agreement', 'supply_agreement', 'service_agreement', 'master_services_agreement', 'statement_of_work', 'non_disclosure_agreement', 'partnership_agreement', 'licensing_agreement', 'maintenance_agreement', 'consulting_agreement', 'distribution_agreement', 'franchise_agreement', 'joint_venture_agreement', 'custom'] })
  @ApiQuery({ name: 'dateFrom', required: false, type: String })
  @ApiQuery({ name: 'dateTo', required: false, type: String })
  async getContractAnalytics(
    @Req() req: any,
    @Query('type') type?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
  ) {
    return this.contractManagementService.getContractAnalytics(req.user.organization_id, {
      type: type as any,
      dateFrom: dateFrom ? new Date(dateFrom) : undefined,
      dateTo: dateTo ? new Date(dateTo) : undefined,
    });
  }

  @Get('contracts/approval-metrics')
  @ApiOperation({ summary: 'Get approval metrics' })
  @ApiResponse({ status: 200, description: 'Approval metrics' })
  async getApprovalMetrics(@Req() req: any) {
    return this.contractManagementService.getApprovalMetrics(req.user.organization_id);
  }

  @Get('contracts/my-pending-approvals')
  @ApiOperation({ summary: 'Get my pending approvals' })
  @ApiResponse({ status: 200, description: 'List of pending approvals for current user' })
  async getMyPendingApprovals(@Req() req: any) {
    return this.contractManagementService.getMyPendingApprovals(req.user.organization_id, req.user.id);
  }

  @Get('contracts/export')
  @ApiOperation({ summary: 'Export contracts' })
  @ApiResponse({ status: 200, description: 'Exported contracts data' })
  async exportContracts(
    @Req() req: any,
    @Query() query: ContractQueryDto,
  ) {
    return this.contractManagementService.exportContracts(req.user.organization_id, req.user.id, query);
  }

  @Get('contracts/:id')
  @ApiOperation({ summary: 'Get a contract by ID' })
  @ApiParam({ name: 'id', description: 'Contract ID' })
  @ApiResponse({ status: 200, description: 'Contract details' })
  @ApiResponse({ status: 404, description: 'Contract not found' })
  async getContract(
    @Req() req: any,
    @Param('id') id: string,
  ) {
    return this.contractManagementService.getContract(req.user.organization_id, id);
  }

  @Put('contracts/:id')
  @ApiOperation({ summary: 'Update a contract' })
  @ApiParam({ name: 'id', description: 'Contract ID' })
  @ApiResponse({ status: 200, description: 'Contract updated successfully' })
  @ApiResponse({ status: 404, description: 'Contract not found' })
  async updateContract(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateContractDto,
  ) {
    return this.contractManagementService.updateContract(req.user.organization_id, req.user.id, id, dto);
  }

  @Delete('contracts/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Archive a contract' })
  @ApiParam({ name: 'id', description: 'Contract ID' })
  @ApiResponse({ status: 204, description: 'Contract archived successfully' })
  @ApiResponse({ status: 404, description: 'Contract not found' })
  async deleteContract(
    @Req() req: any,
    @Param('id') id: string,
  ) {
    return this.contractManagementService.deleteContract(req.user.organization_id, req.user.id, id);
  }

  @Post('contracts/bulk-status')
  @ApiOperation({ summary: 'Bulk update contract status' })
  @ApiResponse({ status: 200, description: 'Contracts updated successfully' })
  async bulkUpdateStatus(
    @Req() req: any,
    @Body() dto: { contractIds: string[]; status: string },
  ) {
    return this.contractManagementService.bulkUpdateStatus(req.user.organization_id, req.user.id, dto.contractIds, dto.status as any);
  }

  @Post('contracts/:id/reanalyze')
  @ApiOperation({ summary: 'Re-analyze contract with AI' })
  @ApiParam({ name: 'id', description: 'Contract ID' })
  @ApiResponse({ status: 200, description: 'Contract re-analyzed' })
  async reanalyzeContract(
    @Req() req: any,
    @Param('id') id: string,
  ) {
    return this.contractManagementService.reanalyzeContract(req.user.organization_id, req.user.id, id);
  }

  @Post('contracts/:id/compliance-check')
  @ApiOperation({ summary: 'Check contract compliance' })
  @ApiParam({ name: 'id', description: 'Contract ID' })
  @ApiResponse({ status: 200, description: 'Compliance check results' })
  async checkCompliance(
    @Req() req: any,
    @Param('id') id: string,
  ) {
    return this.contractManagementService.checkContractCompliance(req.user.organization_id, id);
  }

  @Post('contracts/:id/renew')
  @ApiOperation({ summary: 'Initiate contract renewal' })
  @ApiParam({ name: 'id', description: 'Contract ID' })
  @ApiResponse({ status: 200, description: 'Renewal initiated' })
  async initiateRenewal(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: { renewalType?: string; newExpirationDate?: string; termsChanges?: string },
  ) {
    return this.contractManagementService.initiateRenewal(req.user.organization_id, req.user.id, id, {
      renewalType: dto.renewalType as any,
      newExpirationDate: dto.newExpirationDate ? new Date(dto.newExpirationDate) : undefined,
      termsChanges: dto.termsChanges,
    });
  }

  // ==================== CONTRACT VERSION ENDPOINTS ====================

  @Post('contracts/:id/versions')
  @ApiOperation({ summary: 'Create a new contract version' })
  @ApiParam({ name: 'id', description: 'Contract ID' })
  @ApiResponse({ status: 201, description: 'Contract version created successfully' })
  async createContractVersion(
    @Req() req: any,
    @Param('id') contractId: string,
    @Body() dto: CreateContractVersionDto,
  ) {
    return this.contractManagementService.createContractVersion(req.user.organization_id, req.user.id, contractId, dto);
  }

  @Get('contracts/:id/versions')
  @ApiOperation({ summary: 'Get all contract versions' })
  @ApiParam({ name: 'id', description: 'Contract ID' })
  @ApiResponse({ status: 200, description: 'List of contract versions' })
  async getContractVersions(
    @Req() req: any,
    @Param('id') contractId: string,
    @Query() query: ContractVersionQueryDto,
  ) {
    return this.contractManagementService.getContractVersions(req.user.organization_id, contractId, query);
  }

  @Get('contracts/:id/versions/:versionId')
  @ApiOperation({ summary: 'Get a contract version by ID' })
  @ApiParam({ name: 'id', description: 'Contract ID' })
  @ApiParam({ name: 'versionId', description: 'Version ID' })
  @ApiResponse({ status: 200, description: 'Contract version details' })
  @ApiResponse({ status: 404, description: 'Contract version not found' })
  async getContractVersion(
    @Req() req: any,
    @Param('id') contractId: string,
    @Param('versionId') versionId: string,
  ) {
    return this.contractManagementService.getContractVersion(req.user.organization_id, contractId, versionId);
  }

  @Post('contracts/:id/versions/compare')
  @ApiOperation({ summary: 'Compare two contract versions' })
  @ApiParam({ name: 'id', description: 'Contract ID' })
  @ApiResponse({ status: 200, description: 'Comparison report' })
  async compareVersions(
    @Req() req: any,
    @Param('id') contractId: string,
    @Body() dto: CompareVersionsDto,
  ) {
    return this.contractManagementService.compareVersions(req.user.organization_id, contractId, dto);
  }

  // ==================== CONTRACT APPROVAL ENDPOINTS ====================

  @Post('contracts/:id/approvals')
  @ApiOperation({ summary: 'Create a contract approval workflow' })
  @ApiParam({ name: 'id', description: 'Contract ID' })
  @ApiResponse({ status: 201, description: 'Approval workflow created successfully' })
  async createContractApproval(
    @Req() req: any,
    @Param('id') contractId: string,
    @Body() dto: CreateContractApprovalDto,
  ) {
    return this.contractManagementService.createContractApproval(req.user.organization_id, req.user.id, contractId, dto);
  }

  @Get('contracts/:id/approvals')
  @ApiOperation({ summary: 'Get all approvals for a contract' })
  @ApiParam({ name: 'id', description: 'Contract ID' })
  @ApiResponse({ status: 200, description: 'List of approvals' })
  async getContractApprovals(
    @Req() req: any,
    @Param('id') contractId: string,
    @Query() query: ContractApprovalQueryDto,
  ) {
    return this.contractManagementService.getContractApprovals(req.user.organization_id, contractId, query);
  }

  @Post('approvals/:approvalId/submit')
  @ApiOperation({ summary: 'Submit approval decision' })
  @ApiParam({ name: 'approvalId', description: 'Approval ID' })
  @ApiResponse({ status: 200, description: 'Approval submitted successfully' })
  async submitApproval(
    @Req() req: any,
    @Param('approvalId') approvalId: string,
    @Body() dto: SubmitApprovalDto,
  ) {
    return this.contractManagementService.submitApproval(req.user.organization_id, req.user.id, approvalId, dto);
  }

  // ==================== CONTRACT OBLIGATION ENDPOINTS ====================

  @Post('contracts/:id/obligations')
  @ApiOperation({ summary: 'Create a contract obligation' })
  @ApiParam({ name: 'id', description: 'Contract ID' })
  @ApiResponse({ status: 201, description: 'Obligation created successfully' })
  async createContractObligation(
    @Req() req: any,
    @Param('id') contractId: string,
    @Body() dto: CreateContractObligationDto,
  ) {
    return this.contractManagementService.createContractObligation(req.user.organization_id, req.user.id, contractId, dto);
  }

  @Get('contracts/:id/obligations')
  @ApiOperation({ summary: 'Get all obligations for a contract' })
  @ApiParam({ name: 'id', description: 'Contract ID' })
  @ApiResponse({ status: 200, description: 'List of obligations' })
  async getContractObligations(
    @Req() req: any,
    @Param('id') contractId: string,
    @Query() query: ContractObligationQueryDto,
  ) {
    return this.contractManagementService.getContractObligations(req.user.organization_id, contractId, query);
  }

  @Get('contracts/:id/obligations/metrics')
  @ApiOperation({ summary: 'Get obligation metrics for a contract' })
  @ApiParam({ name: 'id', description: 'Contract ID' })
  @ApiResponse({ status: 200, description: 'Obligation metrics' })
  async getObligationMetrics(
    @Req() req: any,
    @Param('id') contractId: string,
  ) {
    return this.contractManagementService.getObligationMetrics(req.user.organization_id, contractId);
  }

  @Put('obligations/:obligationId/track')
  @ApiOperation({ summary: 'Track obligation progress' })
  @ApiParam({ name: 'obligationId', description: 'Obligation ID' })
  @ApiResponse({ status: 200, description: 'Obligation tracked successfully' })
  async trackObligation(
    @Req() req: any,
    @Param('obligationId') obligationId: string,
    @Body() dto: TrackObligationDto,
  ) {
    return this.contractManagementService.trackObligation(req.user.organization_id, req.user.id, obligationId, dto);
  }

  // ==================== CONTRACT DOCUMENT ENDPOINTS ====================

  @Post('contracts/:id/documents')
  @ApiOperation({ summary: 'Create a contract document' })
  @ApiParam({ name: 'id', description: 'Contract ID' })
  @ApiConsumes('multipart/form-data')
  @ApiResponse({ status: 201, description: 'Document created successfully' })
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: (_req: any, _file: any, callback: any) => {
          if (!existsSync(CONTRACT_UPLOAD_DIR)) {
            mkdirSync(CONTRACT_UPLOAD_DIR, { recursive: true });
          }
          callback(null, CONTRACT_UPLOAD_DIR);
        },
        filename: (_req: any, file: any, callback: any) => {
          const extension = extname(decodeUploadFilename(file.originalname)).toLowerCase();
          callback(null, `${uuidv4()}${extension}`);
        },
      }),
      limits: {
        fileSize: Number.parseInt(appConfig.uploadMaxSize || '10485760', 10),
      },
      fileFilter: (_req: any, file: any, callback: any) => {
        const allowedMimeTypes = appConfig.uploadAllowedMimeTypes.map((mime) => mime.trim().toLowerCase());
        if (!allowedMimeTypes.includes(String(file.mimetype || '').toLowerCase())) {
          return callback(new BadRequestException(`Unsupported file type: ${file.mimetype}`), false);
        }
        callback(null, true);
      },
    }),
  )
  async createContractDocument(
    @Req() req: any,
    @Param('id') contractId: string,
    @Body() dto: CreateContractDocumentDto,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    if (file) {
      dto.file = file;
    }
    return this.contractManagementService.createContractDocument(req.user.organization_id, req.user.id, contractId, dto);
  }

  @Get('contracts/:id/documents')
  @ApiOperation({ summary: 'Get all documents for a contract' })
  @ApiParam({ name: 'id', description: 'Contract ID' })
  @ApiResponse({ status: 200, description: 'List of documents' })
  async getContractDocuments(
    @Req() req: any,
    @Param('id') contractId: string,
    @Query() query: ContractDocumentQueryDto,
  ) {
    return this.contractManagementService.getContractDocuments(req.user.organization_id, contractId, query);
  }

  // ==================== E-SIGNATURE ENDPOINTS ====================

  @Post('contracts/:id/signatures/initiate')
  @ApiOperation({ summary: 'Initiate signature process for a contract' })
  @ApiParam({ name: 'id', description: 'Contract ID' })
  @ApiResponse({ status: 201, description: 'Signature process initiated' })
  async initiateSignature(
    @Req() req: any,
    @Param('id') contractId: string,
    @Body() dto: InitiateSignatureDto,
  ) {
    return this.contractManagementService.initiateSignature(req.user.organization_id, req.user.id, contractId, dto);
  }

  @Get('contracts/:id/signatures')
  @ApiOperation({ summary: 'Get all signatures for a contract' })
  @ApiParam({ name: 'id', description: 'Contract ID' })
  @ApiResponse({ status: 200, description: 'List of signatures' })
  async getContractSignatures(
    @Req() req: any,
    @Param('id') contractId: string,
    @Query() query: ContractSignatureQueryDto,
  ) {
    return this.contractManagementService.getContractSignatures(req.user.organization_id, contractId, query);
  }

  @Put('signatures/:signatureId/sign')
  @ApiOperation({ summary: 'Sign a contract document' })
  @ApiParam({ name: 'signatureId', description: 'Signature ID' })
  @ApiResponse({ status: 200, description: 'Contract signed successfully' })
  async signContract(
    @Req() req: any,
    @Param('signatureId') signatureId: string,
    @Body() dto: UpdateContractSignatureDto,
  ) {
    return this.contractManagementService.signContract(req.user.organization_id, req.user.id, signatureId, dto);
  }

  // ==================== CONTRACT AMENDMENT ENDPOINTS ====================

  @Get('contracts/:id/amendments')
  @ApiOperation({ summary: 'Get contract amendments' })
  @ApiParam({ name: 'id', description: 'Contract ID' })
  @ApiResponse({ status: 200, description: 'Contract amendments with pagination' })
  async getContractAmendments(
    @Req() req: any,
    @Param('id') contractId: string,
    @Query() query: ContractAmendmentQueryDto,
  ) {
    return this.contractManagementService.getContractAmendments(req.user.organization_id, contractId, query);
  }

  @Post('contracts/:id/amendments')
  @ApiOperation({ summary: 'Create a contract amendment' })
  @ApiParam({ name: 'id', description: 'Contract ID' })
  @ApiResponse({ status: 201, description: 'Amendment created successfully' })
  async createContractAmendment(
    @Req() req: any,
    @Param('id') contractId: string,
    @Body() dto: CreateContractAmendmentDto,
  ) {
    return this.contractManagementService.createContractAmendment(req.user.organization_id, req.user.id, contractId, dto);
  }

  @Post('amendments/:amendmentId/execute')
  @ApiOperation({ summary: 'Execute an approved amendment' })
  @ApiParam({ name: 'amendmentId', description: 'Amendment ID' })
  @ApiResponse({ status: 200, description: 'Amendment executed successfully' })
  async executeAmendment(
    @Req() req: any,
    @Param('amendmentId') amendmentId: string,
  ) {
    return this.contractManagementService.executeAmendment(req.user.organization_id, req.user.id, amendmentId);
  }

  // ==================== CONTRACT MILESTONE ENDPOINTS ====================

  @Post('contracts/:id/milestones')
  @ApiOperation({ summary: 'Create a contract milestone' })
  @ApiParam({ name: 'id', description: 'Contract ID' })
  @ApiResponse({ status: 201, description: 'Milestone created successfully' })
  async createContractMilestone(
    @Req() req: any,
    @Param('id') contractId: string,
    @Body() dto: CreateContractMilestoneDto,
  ) {
    return this.contractManagementService.createContractMilestone(req.user.organization_id, req.user.id, contractId, dto);
  }

  // ==================== CONTRACT LINE ENDPOINTS ====================

  @Post('contracts/:id/lines')
  @ApiOperation({ summary: 'Create a contract line item' })
  @ApiParam({ name: 'id', description: 'Contract ID' })
  @ApiResponse({ status: 201, description: 'Line item created successfully' })
  async createContractLine(
    @Req() req: any,
    @Param('id') contractId: string,
    @Body() dto: CreateContractLineDto,
  ) {
    return this.contractManagementService.createContractLine(req.user.organization_id, req.user.id, contractId, dto);
  }
}
