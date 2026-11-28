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
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { CurrentOrganization } from '../../auth/decorators/current-organization.decorator';

import { TradeComplianceService } from '../services/trade-compliance.service';
import {
  HSCodeEntity,
  HSCodeVersion,
} from '../entities/trade-compliance.entity';
import {
  TradeRegulationEntity,
  RegulationType,
  RegulationStatus,
} from '../entities/trade-compliance.entity';
import {
  TradePartyEntity,
  ScreeningResult,
  RiskLevel,
} from '../entities/trade-compliance.entity';
import {
  ComplianceCheckEntity,
} from '../entities/trade-compliance.entity';
import {
  TradeLicenseEntity,
  LicenseStatus,
} from '../entities/trade-compliance.entity';
import {
  CustomsDeclarationEntity,
  DeclarationStatus,
} from '../entities/trade-compliance.entity';
import {
  TradeAgreementEntity,
} from '../entities/trade-compliance.entity';
import {
  SanctionsListEntity,
} from '../entities/trade-compliance.entity';
import {
  PreferentialOriginCalculationEntity,
} from '../entities/trade-compliance.entity';
import { User } from '../../iam/entities/user.entity';

@ApiTags('Trade Compliance')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('api/v1/trade-compliance')
export class TradeComplianceController {
  constructor(private readonly tradeComplianceService: TradeComplianceService) {}

  // ==================== HS CODE ENDPOINTS ====================

  @Post('hs-codes/import')
  @ApiOperation({ summary: 'Import HS codes' })
  @ApiResponse({ status: 201, description: 'HS codes imported' })
  async importHSCodes(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: {
      version: HSCodeVersion;
      codes: Array<{
        code: string;
        description: string;
        parentCode?: string;
        level: number;
        attributes?: any;
        dutyRates?: any[];
      }>;
    },
  ): Promise<HSCodeEntity[]> {
    return this.tradeComplianceService.importHSCodes(organizationId, user.id, body);
  }

  @Get('hs-codes')
  @ApiOperation({ summary: 'Search HS codes' })
  @ApiResponse({ status: 200, description: 'List of HS codes' })
  async searchHSCodes(
    @CurrentOrganization() organizationId: string,
    @Query('search') search?: string,
    @Query('version') version?: HSCodeVersion,
    @Query('level') level?: number,
    @Query('parentCode') parentCode?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 50,
  ): Promise<{ data: HSCodeEntity[]; total: number }> {
    return this.tradeComplianceService.searchHSCodes(organizationId, { search, version, level, parentCode, page, limit });
  }

  @Get('hs-codes/:code')
  @ApiOperation({ summary: 'Get HS code details' })
  @ApiResponse({ status: 200, description: 'HS code details' })
  async getHSCode(
    @CurrentOrganization() organizationId: string,
    @Param('code') code: string,
    @Query('version') version: HSCodeVersion = HSCodeVersion.HS2022,
  ): Promise<HSCodeEntity> {
    return this.tradeComplianceService.getHSCode(organizationId, code, version);
  }

  @Get('hs-codes/:code/hierarchy')
  @ApiOperation({ summary: 'Get HS code hierarchy' })
  @ApiResponse({ status: 200, description: 'HS code hierarchy' })
  async getHSHierarchy(
    @CurrentOrganization() organizationId: string,
    @Param('code') code: string,
    @Query('version') version: HSCodeVersion = HSCodeVersion.HS2022,
  ): Promise<HSCodeEntity> {
    return this.tradeComplianceService.getHSHierarchy(organizationId, code, version);
  }

  // ==================== REGULATION ENDPOINTS ====================

  @Post('regulations')
  @ApiOperation({ summary: 'Create a trade regulation' })
  @ApiResponse({ status: 201, description: 'Regulation created' })
  async createRegulation(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: {
      referenceNumber: string;
      title: string;
      description?: string;
      regulationType: RegulationType;
      country?: string;
      hsCode?: string;
      applicableHSCodes?: string[];
      requirements?: any[];
      restrictions?: any[];
      preferentialTreatment?: any;
      sanctions?: any;
      effectiveDate?: Date;
      expiryDate?: Date;
    },
  ): Promise<TradeRegulationEntity> {
    return this.tradeComplianceService.createRegulation(organizationId, user.id, body);
  }

  @Get('regulations/applicable')
  @ApiOperation({ summary: 'Get applicable regulations' })
  @ApiResponse({ status: 200, description: 'Applicable regulations' })
  async getApplicableRegulations(
    @CurrentOrganization() organizationId: string,
    @Query('hsCode') hsCode?: string,
    @Query('country') country?: string,
    @Query('regulationType') regulationType?: RegulationType,
    @Query('date') date?: Date,
  ): Promise<TradeRegulationEntity[]> {
    return this.tradeComplianceService.getApplicableRegulations(organizationId, { hsCode, country, regulationType, date });
  }

  // ==================== PARTY SCREENING ENDPOINTS ====================

  @Post('screening')
  @ApiOperation({ summary: 'Screen a party' })
  @ApiResponse({ status: 200, description: 'Screening result' })
  async screenParty(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: {
      partyName: string;
      partyType: string;
      identifiers?: Record<string, string>;
      address?: any;
      checkSanctions?: boolean;
      checkRestrictions?: boolean;
      checkLicenses?: boolean;
    },
  ): Promise<{ party: TradePartyEntity; check: ComplianceCheckEntity }> {
    return this.tradeComplianceService.screenParty(organizationId, user.id, body);
  }

  @Post('parties/:id/screening/review')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Review a screening match' })
  @ApiResponse({ status: 200, description: 'Match reviewed' })
  async reviewScreeningMatch(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Param('id') partyId: string,
    @Body() body: {
      matchIndex: number;
      reviewStatus: 'cleared' | 'confirmed' | 'false_positive';
      notes?: string;
    },
  ): Promise<TradePartyEntity> {
    return this.tradeComplianceService.reviewScreeningMatch(organizationId, user.id, partyId, body.matchIndex, body.reviewStatus, body.notes);
  }

  // ==================== LICENSE ENDPOINTS ====================

  @Post('licenses')
  @ApiOperation({ summary: 'Create a trade license' })
  @ApiResponse({ status: 201, description: 'License created' })
  async createLicense(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: {
      licenseNumber: string;
      licenseType: string;
      partyId?: string;
      commodity: any;
      countries: any;
      conditions?: any[];
      documents?: any[];
      fees?: any;
      applicationDate?: Date;
      issueDate?: Date;
      expiryDate?: Date;
    },
  ): Promise<TradeLicenseEntity> {
    return this.tradeComplianceService.createLicense(organizationId, user.id, body);
  }

  @Post('licenses/:id/submit')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Submit a license application' })
  @ApiResponse({ status: 200, description: 'License submitted' })
  async submitLicense(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Param('id') licenseId: string,
  ): Promise<TradeLicenseEntity> {
    return this.tradeComplianceService.submitLicense(organizationId, user.id, licenseId);
  }

  // ==================== CUSTOMS DECLARATION ENDPOINTS ====================

  @Post('declarations')
  @ApiOperation({ summary: 'Create a customs declaration' })
  @ApiResponse({ status: 201, description: 'Declaration created' })
  async createDeclaration(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: {
      declarationNumber: string;
      declarationType: string;
      partyId?: string;
      declarationDate: Date;
      transport: any;
      items: any[];
      totals: any;
      documents?: any[];
    },
  ): Promise<CustomsDeclarationEntity> {
    return this.tradeComplianceService.createDeclaration(organizationId, user.id, body);
  }

  @Post('declarations/:id/validate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Validate a customs declaration' })
  @ApiResponse({ status: 200, description: 'Validation result' })
  async validateDeclaration(
    @CurrentOrganization() organizationId: string,
    @Param('id') declarationId: string,
  ): Promise<ComplianceCheckEntity> {
    return this.tradeComplianceService.validateDeclaration(organizationId, declarationId);
  }

  // ==================== PREFERENTIAL ORIGIN ENDPOINTS ====================

  @Post('preferential-origin')
  @ApiOperation({ summary: 'Calculate preferential origin' })
  @ApiResponse({ status: 201, description: 'Origin calculation completed' })
  async calculatePreferentialOrigin(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: {
      productId?: string;
      hsCode: string;
      productDescription: string;
      agreement: { code: string; name: string; partnerCountry: string };
      billOfMaterials: any[];
      supportingDocuments?: any[];
    },
  ): Promise<PreferentialOriginCalculationEntity> {
    return this.tradeComplianceService.calculatePreferentialOrigin(organizationId, user.id, body);
  }

  // ==================== SANCTIONS LIST ENDPOINTS ====================

  @Post('sanctions-lists')
  @ApiOperation({ summary: 'Update sanctions list' })
  @ApiResponse({ status: 201, description: 'Sanctions list updated' })
  async updateSanctionsList(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() user: User,
    @Body() body: {
      listName: string;
      version: string;
      source: string;
      description?: string;
      effectiveDate: Date;
      expiryDate?: Date;
      entries: any[];
    },
  ): Promise<SanctionsListEntity> {
    return this.tradeComplianceService.updateSanctionsList(organizationId, user.id, body);
  }
}
