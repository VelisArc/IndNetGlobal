import {
  Controller,
  BadRequestException,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import { Roles } from '../decorators/roles.decorator';
import { CurrentUser } from '../decorators/current-user.decorator';
import { OrganizationScope } from '../decorators/organization-scope.decorator';
import { Role } from '../iam/enums/role.enum';
import { ZeroTrustService } from './services/zero-trust.service';
import {
  EnrollDeviceDto,
  UpdateDeviceDto,
  CreateNetworkPolicyDto,
  CreateAccessPolicyDto,
  EvaluateAccessDto,
  CreateAuthSessionDto,
  CreateDetectionRuleDto,
} from './services/zero-trust.service';
import * as __decoratedTypes0 from './services/zero-trust.service';
import { DeviceStatus, TrustLevel, NetworkZone, PolicyAction, ThreatLevel, AuthenticationMethod } from './entities/zero-trust.entity';

@ApiTags('Zero Trust Security')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/zero-trust')
export class ZeroTrustSecurityController {
  constructor(private ztsService: ZeroTrustService) {}

  @Get('dashboard')
  @Roles(Role.ORG_ADMIN, Role.PLATFORM_ADMIN)
  @ApiOperation({ summary: 'Get Zero Trust security dashboard' })
  async getDashboard(@OrganizationScope() organizationId: string) {
    return this.ztsService.getSecurityDashboard(organizationId);
  }

  // ==================== DEVICE MANAGEMENT ====================

  @Post('devices')
  @Roles(Role.ORG_ADMIN)
  @ApiOperation({ summary: 'Enroll a new device' })
  async enrollDevice(
    @OrganizationScope() organizationId: string,
    @Body() dto: __decoratedTypes0.EnrollDeviceDto,
  ) {
    return this.ztsService.enrollDevice(organizationId, dto);
  }

  @Get('devices')
  @Roles(Role.ORG_ADMIN, Role.PLATFORM_ADMIN, Role.VIEWER)
  @ApiOperation({ summary: 'List enrolled devices' })
  async findDevices(
    @OrganizationScope() organizationId: string,
    @Query('userId') userId?: string,
    @Query('status') status?: DeviceStatus,
    @Query('trustLevel') trustLevel?: TrustLevel,
    @Query('deviceType') deviceType?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    return this.ztsService.findDevices(organizationId, {
      userId,
      status: status as any,
      trustLevel: trustLevel as any,
      deviceType,
      page: Number(page),
      limit: Number(limit),
    });
  }

  @Get('devices/:id')
  @Roles(Role.ORG_ADMIN, Role.PLATFORM_ADMIN, Role.VIEWER)
  @ApiOperation({ summary: 'Get device details' })
  async getDevice(
    @OrganizationScope() organizationId: string,
    @Param('id') id: string,
  ) {
    return this.ztsService.getDevice(organizationId, id);
  }

  @Patch('devices/:id')
  @Roles(Role.ORG_ADMIN)
  @ApiOperation({ summary: 'Update device' })
  async updateDevice(
    @OrganizationScope() organizationId: string,
    @Param('id') id: string,
    @Body() dto: __decoratedTypes0.UpdateDeviceDto,
  ) {
    return this.ztsService.updateDevice(organizationId, id, dto);
  }

  @Post('devices/:id/assess-trust')
  @Roles(Role.ORG_ADMIN)
  @ApiOperation({ summary: 'Assess device trust level' })
  async assessDeviceTrust(
    @OrganizationScope() organizationId: string,
    @Param('id') id: string,
  ) {
    return this.ztsService.assessDeviceTrust(organizationId, id);
  }

  @Post('devices/:id/quarantine')
  @Roles(Role.ORG_ADMIN)
  @ApiOperation({ summary: 'Quarantine device' })
  async quarantineDevice(
    @OrganizationScope() organizationId: string,
    @Param('id') id: string,
    @CurrentUser() user: any,
    @Body() body: { reason: string },
  ) {
    return this.ztsService.quarantineDevice(organizationId, id, body.reason, user.id);
  }

  @Post('devices/:id/block')
  @Roles(Role.ORG_ADMIN)
  @ApiOperation({ summary: 'Block device' })
  async blockDevice(
    @OrganizationScope() organizationId: string,
    @Param('id') id: string,
    @CurrentUser() user: any,
    @Body() body: { reason: string },
  ) {
    return this.ztsService.blockDevice(organizationId, id, body.reason, user.id);
  }

  @Post('devices/:id/retire')
  @Roles(Role.ORG_ADMIN)
  @ApiOperation({ summary: 'Retire device' })
  async retireDevice(
    @OrganizationScope() organizationId: string,
    @Param('id') id: string,
    @CurrentUser() user: any,
  ) {
    return this.ztsService.retireDevice(organizationId, id, user.id);
  }

  // ==================== NETWORK POLICIES ====================

  @Post('network-policies')
  @Roles(Role.ORG_ADMIN)
  @ApiOperation({ summary: 'Create network policy' })
  async createNetworkPolicy(
    @OrganizationScope() organizationId: string,
    @Body() dto: __decoratedTypes0.CreateNetworkPolicyDto,
  ) {
    return this.ztsService.createNetworkPolicy(organizationId, dto);
  }

  @Get('network-policies')
  @Roles(Role.ORG_ADMIN, Role.PLATFORM_ADMIN, Role.VIEWER)
  @ApiOperation({ summary: 'List network policies' })
  async findNetworkPolicies(
    @OrganizationScope() organizationId: string,
    @Query('sourceZone') sourceZone?: NetworkZone,
    @Query('destinationZone') destinationZone?: NetworkZone,
    @Query('enabled') enabled?: string,
  ) {
    if (enabled !== undefined && enabled !== 'true' && enabled !== 'false') {
      throw new BadRequestException('enabled must be true or false');
    }
    return this.ztsService.findNetworkPolicies(organizationId, {
      sourceZone: sourceZone as any,
      destinationZone: destinationZone as any,
      enabled: enabled === undefined ? undefined : enabled === 'true',
    });
  }

  @Post('network-policies/evaluate')
  @Roles(Role.ORG_ADMIN, Role.PLATFORM_ADMIN)
  @ApiOperation({ summary: 'Evaluate network access' })
  async evaluateNetworkAccess(
    @OrganizationScope() organizationId: string,
    @Body() body: {
      sourceZone: NetworkZone;
      sourceIp: string;
      destinationZone: NetworkZone;
      destinationIp: string;
      protocol: string;
      port: number;
    },
  ) {
    const action = await this.ztsService.evaluateNetworkAccess(
      organizationId,
      body.sourceZone,
      body.sourceIp,
      body.destinationZone,
      body.destinationIp,
      body.protocol,
      body.port,
    );
    return { action };
  }

  // ==================== ACCESS POLICIES ====================

  @Post('access-policies')
  @Roles(Role.ORG_ADMIN)
  @ApiOperation({ summary: 'Create access policy' })
  async createAccessPolicy(
    @OrganizationScope() organizationId: string,
    @Body() dto: __decoratedTypes0.CreateAccessPolicyDto,
  ) {
    return this.ztsService.createAccessPolicy(organizationId, dto);
  }

  @Post('access-policies/evaluate')
  @Roles(Role.ORG_ADMIN, Role.PLATFORM_ADMIN)
  @ApiOperation({ summary: 'Evaluate access request' })
  async evaluateAccess(
    @OrganizationScope() organizationId: string,
    @Body() dto: __decoratedTypes0.EvaluateAccessDto,
  ) {
    return this.ztsService.evaluateAccess(organizationId, dto);
  }

  // ==================== AUTHENTICATION SESSIONS ====================

  @Post('auth/sessions')
  @Roles(Role.ORG_ADMIN)
  @ApiOperation({ summary: 'Create authentication session' })
  async createAuthSession(
    @OrganizationScope() organizationId: string,
    @Body() dto: __decoratedTypes0.CreateAuthSessionDto,
  ) {
    return this.ztsService.createAuthSession(organizationId, dto);
  }

  @Get('auth/sessions/validate')
  @Roles(Role.ORG_ADMIN)
  @ApiOperation({ summary: 'Validate session token' })
  async validateSession(
    @OrganizationScope() organizationId: string,
    @Query('token') token: string,
  ) {
    const session = await this.ztsService.validateSession(organizationId, token);
    return { valid: !!session, session };
  }

  @Delete('auth/sessions')
  @Roles(Role.ORG_ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Revoke session' })
  async revokeSession(
    @OrganizationScope() organizationId: string,
    @Body() body: { token: string; reason: string },
  ) {
    await this.ztsService.revokeSession(organizationId, body.token, body.reason);
  }

  // ==================== THREAT DETECTION ====================

  @Post('detection-rules')
  @Roles(Role.ORG_ADMIN)
  @ApiOperation({ summary: 'Create detection rule' })
  async createDetectionRule(
    @OrganizationScope() organizationId: string,
    @CurrentUser() user: any,
    @Body() dto: __decoratedTypes0.CreateDetectionRuleDto,
  ) {
    return this.ztsService.createDetectionRule(organizationId, user.id, dto);
  }

  @Post('detection-rules/evaluate')
  @Roles(Role.ORG_ADMIN)
  @ApiOperation({ summary: 'Evaluate detection rules' })
  async evaluateDetectionRules(
    @OrganizationScope() organizationId: string,
    @Body() body: {
      entityType: string;
      entityId: string;
      context: Record<string, any>;
    },
  ) {
    return this.ztsService.evaluateDetectionRules(
      organizationId,
      body.entityType,
      body.entityId,
      body.context,
    );
  }

  @Get('threats')
  @Roles(Role.ORG_ADMIN, Role.PLATFORM_ADMIN, Role.VIEWER)
  @ApiOperation({ summary: 'List detected threats' })
  async findThreats(
    @OrganizationScope() organizationId: string,
    @Query('status') status?: string,
    @Query('threatLevel') threatLevel?: ThreatLevel,
    @Query('sourceEntityType') sourceEntityType?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    return this.ztsService.findThreats(organizationId, {
      status,
      threatLevel: threatLevel as any,
      sourceEntityType,
      startDate: startDate ? new Date(startDate) : undefined,
      endDate: endDate ? new Date(endDate) : undefined,
      page: Number(page),
      limit: Number(limit),
    });
  }

  @Post('threats/:id/acknowledge')
  @Roles(Role.ORG_ADMIN)
  @ApiOperation({ summary: 'Acknowledge threat' })
  async acknowledgeThreat(
    @OrganizationScope() organizationId: string,
    @Param('id') id: string,
    @CurrentUser() user: any,
  ) {
    return this.ztsService.acknowledgeThreat(organizationId, id, user.id);
  }

  @Post('threats/:id/resolve')
  @Roles(Role.ORG_ADMIN)
  @ApiOperation({ summary: 'Resolve threat' })
  async resolveThreat(
    @OrganizationScope() organizationId: string,
    @Param('id') id: string,
    @CurrentUser() user: any,
    @Body() body: { resolutionNotes: string; remediationActions?: Record<string, any> },
  ) {
    return this.ztsService.resolveThreat(organizationId, id, user.id, body.resolutionNotes, body.remediationActions);
  }

  // ==================== DATA CLASSIFICATION & DLP ====================

  @Post('data-classifications')
  @Roles(Role.ORG_ADMIN)
  @ApiOperation({ summary: 'Create data classification' })
  async createDataClassification(
    @OrganizationScope() organizationId: string,
    @Body() dto: {
      name: string;
      description?: string;
      classificationLevel: string;
      handlingRequirements?: Record<string, any>;
      retentionPolicy?: Record<string, any>;
      accessControls?: Record<string, any>;
      encryptionRequirements?: Record<string, any>;
      dlpPatterns?: Record<string, any>;
    },
  ) {
    return this.ztsService.createDataClassification(organizationId, dto);
  }

  @Get('data-classifications')
  @Roles(Role.ORG_ADMIN, Role.PLATFORM_ADMIN, Role.VIEWER)
  @ApiOperation({ summary: 'List data classifications' })
  async findDataClassifications(@OrganizationScope() organizationId: string) {
    return this.ztsService.findDataClassifications(organizationId);
  }

  @Post('dlp/incidents')
  @Roles(Role.ORG_ADMIN)
  @ApiOperation({ summary: 'Create DLP incident' })
  async createDLPIncident(
    @OrganizationScope() organizationId: string,
    @Body() dto: {
      classificationId?: string;
      incidentType: string;
      title: string;
      description?: string;
      matchedPatterns?: Record<string, any>;
      dataSample?: Record<string, any>;
      sourceContext?: Record<string, any>;
      destinationContext?: Record<string, any>;
      userContext?: Record<string, any>;
    },
  ) {
    return this.ztsService.createDLPIncident(organizationId, dto);
  }

  // ==================== SECURITY POSTURE ====================

  @Post('posture/assess')
  @Roles(Role.ORG_ADMIN)
  @ApiOperation({ summary: 'Assess security posture' })
  async assessSecurityPosture(
    @OrganizationScope() organizationId: string,
    @CurrentUser() user: any,
  ) {
    return this.ztsService.assessSecurityPosture(organizationId, user.id);
  }

  @Get('zta')
  @Roles(Role.ORG_ADMIN, Role.PLATFORM_ADMIN, Role.VIEWER)
  @ApiOperation({ summary: 'Get Zero Trust Architecture' })
  async getZTA(@OrganizationScope() organizationId: string) {
    return this.ztsService.getOrCreateZTA(organizationId);
  }

  @Patch('zta')
  @Roles(Role.ORG_ADMIN)
  @ApiOperation({ summary: 'Update Zero Trust Architecture' })
  async updateZTA(
    @OrganizationScope() organizationId: string,
    @Body() dto: {
      principles?: Record<string, any>;
      implementationStatus?: Record<string, any>;
      components?: Record<string, any>;
      maturityModel?: Record<string, any>;
      roadmap?: Record<string, any>;
      gaps?: Record<string, any>;
      investments?: Record<string, any>;
    },
  ) {
    return this.ztsService.updateZTA(organizationId, dto);
  }
}
