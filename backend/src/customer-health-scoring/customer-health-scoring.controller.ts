import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Body,
  Query,
  Param,
  UseGuards,
  ParseUUIDPipe,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { CustomerHealthScoringService } from './customer-health-scoring.service';

@ApiTags('customer-health-scoring')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/customer-health-scoring')
export class CustomerHealthScoringController {
  constructor(private readonly chs: CustomerHealthScoringService) {}

  // ------------------------------------------------------------ Health Scores

  @Post('health-scores')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OWNER, Role.WORKSPACE_OWNER, Role.CUSTOMER_SUCCESS_MANAGER)
  @ApiOperation({ summary: 'Create or update a customer health score' })
  upsertHealthScore(@Req() req: any, @Body() dto: any) {
    return this.chs.upsertHealthScore(req.user.organization_id, dto, req.user.id);
  }

  @Get('health-scores')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OWNER, Role.WORKSPACE_OWNER, Role.CUSTOMER_SUCCESS_MANAGER, Role.VIEWER, Role.FINANCE_VIEWER)
  @ApiOperation({ summary: 'List customer health scores' })
  listHealthScores(@Req() req: any, @Query() query: any) {
    return this.chs.listHealthScores(req.user.organization_id, query);
  }

  @Get('health-scores/:customerId')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OWNER, Role.WORKSPACE_OWNER, Role.CUSTOMER_SUCCESS_MANAGER, Role.VIEWER, Role.FINANCE_VIEWER)
  @ApiOperation({ summary: 'Get a customer health score' })
  getHealthScore(@Req() req: any, @Param('customerId', ParseUUIDPipe) customerId: string) {
    return this.chs.getHealthScore(req.user.organization_id, customerId);
  }

  @Get('health-scores/summary')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OWNER, Role.WORKSPACE_OWNER, Role.CUSTOMER_SUCCESS_MANAGER, Role.VIEWER, Role.FINANCE_VIEWER)
  @ApiOperation({ summary: 'Get customer health summary' })
  getHealthSummary(@Req() req: any) {
    return this.chs.getHealthSummary(req.user.organization_id);
  }

  // ------------------------------------------------------------ Churn Predictions

  @Post('churn-predictions')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OWNER, Role.WORKSPACE_OWNER, Role.CUSTOMER_SUCCESS_MANAGER)
  @ApiOperation({ summary: 'Create a churn prediction' })
  createChurnPrediction(@Req() req: any, @Body() dto: any) {
    return this.chs.createChurnPrediction(req.user.organization_id, dto, req.user.id);
  }

  @Get('churn-predictions')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OWNER, Role.WORKSPACE_OWNER, Role.CUSTOMER_SUCCESS_MANAGER, Role.VIEWER, Role.FINANCE_VIEWER)
  @ApiOperation({ summary: 'List churn predictions' })
  listChurnPredictions(@Req() req: any, @Query() query: any) {
    return this.chs.listChurnPredictions(req.user.organization_id, query);
  }

  @Get('churn-predictions/summary')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OWNER, Role.WORKSPACE_OWNER, Role.CUSTOMER_SUCCESS_MANAGER, Role.VIEWER, Role.FINANCE_VIEWER)
  @ApiOperation({ summary: 'Get churn prediction summary' })
  getChurnSummary(@Req() req: any) {
    return this.chs.getChurnSummary(req.user.organization_id);
  }

  // ------------------------------------------------------------ Success Playbooks

  @Post('playbooks')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OWNER, Role.WORKSPACE_OWNER, Role.CUSTOMER_SUCCESS_MANAGER)
  @ApiOperation({ summary: 'Create a success playbook' })
  createPlaybook(@Req() req: any, @Body() dto: any) {
    return this.chs.createPlaybook(req.user.organization_id, dto, req.user.id);
  }

  @Get('playbooks')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OWNER, Role.WORKSPACE_OWNER, Role.CUSTOMER_SUCCESS_MANAGER, Role.VIEWER)
  @ApiOperation({ summary: 'List success playbooks' })
  listPlaybooks(@Req() req: any, @Query() query: any) {
    return this.chs.listPlaybooks(req.user.organization_id, query);
  }

  @Patch('playbooks/:id/activate')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.CUSTOMER_SUCCESS_MANAGER)
  @ApiOperation({ summary: 'Activate a success playbook' })
  activatePlaybook(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.chs.activatePlaybook(req.user.organization_id, id, req.user.id);
  }

  // ------------------------------------------------------------ Health Interventions

  @Post('interventions')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OWNER, Role.WORKSPACE_OWNER, Role.CUSTOMER_SUCCESS_MANAGER)
  @ApiOperation({ summary: 'Create a health intervention' })
  createIntervention(@Req() req: any, @Body() dto: any) {
    return this.chs.createIntervention(req.user.organization_id, dto, req.user.id);
  }

  @Get('interventions')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OWNER, Role.WORKSPACE_OWNER, Role.CUSTOMER_SUCCESS_MANAGER, Role.VIEWER)
  @ApiOperation({ summary: 'List health interventions' })
  listInterventions(@Req() req: any, @Query() query: any) {
    return this.chs.listInterventions(req.user.organization_id, query);
  }

  @Patch('interventions/:id/complete')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OWNER, Role.WORKSPACE_OWNER, Role.CUSTOMER_SUCCESS_MANAGER)
  @ApiOperation({ summary: 'Complete a health intervention' })
  completeIntervention(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { outcome: string; notes?: string },
  ) {
    return this.chs.completeIntervention(req.user.organization_id, id, body.outcome as any, body.notes, req.user.id);
  }

  // ------------------------------------------------------------ Customer Segmentation

  @Post('segmentations')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OWNER, Role.WORKSPACE_OWNER, Role.CUSTOMER_SUCCESS_MANAGER)
  @ApiOperation({ summary: 'Create a customer segmentation' })
  createSegmentation(@Req() req: any, @Body() dto: any) {
    return this.chs.createSegmentation(req.user.organization_id, dto, req.user.id);
  }

  @Get('segmentations')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OWNER, Role.WORKSPACE_OWNER, Role.CUSTOMER_SUCCESS_MANAGER, Role.VIEWER)
  @ApiOperation({ summary: 'List customer segmentations' })
  listSegmentations(@Req() req: any, @Query() query: any) {
    return this.chs.listSegmentations(req.user.organization_id, query);
  }

  // ------------------------------------------------------------ Health Metrics

  @Post('metrics')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OWNER, Role.WORKSPACE_OWNER, Role.CUSTOMER_SUCCESS_MANAGER)
  @ApiOperation({ summary: 'Record a health metric' })
  recordHealthMetric(@Req() req: any, @Body() dto: any) {
    return this.chs.recordHealthMetric(req.user.organization_id, dto, req.user.id);
  }

  @Get('metrics')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OWNER, Role.WORKSPACE_OWNER, Role.CUSTOMER_SUCCESS_MANAGER, Role.VIEWER)
  @ApiOperation({ summary: 'List health metrics' })
  listHealthMetrics(@Req() req: any, @Query() query: any) {
    return this.chs.listHealthMetrics(req.user.organization_id, query);
  }
}
