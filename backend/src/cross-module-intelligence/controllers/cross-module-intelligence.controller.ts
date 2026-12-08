import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { OrganizationContext } from '../../iam/decorators/organization-context.decorator';

import { CrossModuleIntelligenceService } from '../services/cross-module-intelligence.service';

@ApiTags('Cross-Module Intelligence')
@Controller('cross-module-intelligence')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class CrossModuleIntelligenceController {
  constructor(private readonly intelligenceService: CrossModuleIntelligenceService) {}

  // ==================== MARKETPLACE-SWARM INTEGRATION ====================

  @Post('marketplace/:templateId/create-swarm')
  @Roles('admin', 'manager', 'developer')
  @ApiOperation({ summary: 'Create swarm from marketplace template' })
  async createSwarmFromTemplate(
    @Param('templateId') templateId: string,
    @Body() body: { customizations?: Record<string, any> },
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
  ) {
    return this.intelligenceService.createSwarmFromMarketplaceTemplate(
      templateId,
      organizationId,
      user.id,
      body.customizations,
    );
  }

  @Post('swarms/:swarmId/publish-to-marketplace')
  @Roles('admin', 'manager', 'developer')
  @ApiOperation({ summary: 'Publish swarm as marketplace template' })
  async publishSwarmToMarketplace(
    @Param('swarmId') swarmId: string,
    @Body() body: { name: string; description: string; price?: number; licenseType?: string },
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
  ) {
    return this.intelligenceService.publishSwarmToMarketplace(swarmId, organizationId, user.id, body);
  }

  // ==================== QUANTUM-SWARM INTEGRATION ====================

  @Post('swarms/:swarmId/quantum-optimize')
  @Roles('admin', 'manager', 'developer', 'researcher')
  @ApiOperation({ summary: 'Optimize swarm task allocation using quantum' })
  async optimizeSwarmAllocation(
    @Param('swarmId') swarmId: string,
    @Body() body: {
      tasks: Array<{ id: string; requirements: Record<string, number>; priority: number; duration: number }>;
      agents: Array<{ id: string; capabilities: Record<string, number>; capacity: number }>;
    },
    @OrganizationContext() organizationId: string,
  ) {
    return this.intelligenceService.optimizeSwarmTaskAllocation(swarmId, organizationId, body);
  }

  // ==================== ANALYTICS INTEGRATION ====================

  @Post('analytics/marketplace-dashboard')
  @Roles('admin', 'manager', 'developer', 'analyst')
  @ApiOperation({ summary: 'Create marketplace analytics dashboard' })
  async createMarketplaceDashboard(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
  ) {
    return this.intelligenceService.createMarketplaceAnalyticsDashboard(organizationId, user.id);
  }

  @Post('analytics/swarm-dashboard/:swarmId')
  @Roles('admin', 'manager', 'developer', 'analyst')
  @ApiOperation({ summary: 'Create swarm analytics dashboard' })
  async createSwarmDashboard(
    @Param('swarmId') swarmId: string,
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
  ) {
    return this.intelligenceService.createSwarmAnalyticsDashboard(swarmId, organizationId, user.id);
  }

  @Post('analytics/quantum-dashboard')
  @Roles('admin', 'manager', 'developer', 'researcher', 'analyst')
  @ApiOperation({ summary: 'Create quantum optimization analytics dashboard' })
  async createQuantumDashboard(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
  ) {
    return this.intelligenceService.createQuantumAnalyticsDashboard(organizationId, user.id);
  }

  // ==================== UNIFIED INTELLIGENCE ====================

  @Get('ecosystem-health')
  @Roles('admin', 'manager', 'developer', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Get unified ecosystem health' })
  async getEcosystemHealth(
    @OrganizationContext() organizationId: string,
  ) {
    return this.intelligenceService.getEcosystemHealth(organizationId);
  }

  @Get('recommendations')
  @Roles('admin', 'manager', 'developer', 'analyst', 'viewer')
  @ApiOperation({ summary: 'Get cross-module recommendations' })
  async getRecommendations(
    @OrganizationContext() organizationId: string,
  ) {
    return this.intelligenceService.generateRecommendations(organizationId);
  }
}