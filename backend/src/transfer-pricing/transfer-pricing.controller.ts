import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { TransferPricingService } from './transfer-pricing.service';
import {
  CreatePolicyDto,
  CreateStudyDto,
  SetReconciliationDto,
  UpsertProvisionDto,
} from './dto';

@ApiTags('transfer-pricing')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/transfer-pricing')
export class TransferPricingController {
  constructor(private readonly tp: TransferPricingService) {}

  @Get('dashboard')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Transfer pricing & tax dashboard' })
  dashboard(@CurrentUser() user: any) {
    return this.tp.getDashboard(user.organization_id);
  }

  @Get('policies')
  @Roles('admin', 'owner', 'member', 'viewer')
  listPolicies(@CurrentUser() user: any) {
    return this.tp.listPolicies(user.organization_id);
  }

  @Post('policies')
  @Roles('admin', 'owner', 'member')
  createPolicy(@CurrentUser() user: any, @Body() dto: CreatePolicyDto) {
    return this.tp.createPolicy(user.sub, user.organization_id, dto);
  }

  @Get('studies')
  @Roles('admin', 'owner', 'member', 'viewer')
  listStudies(
    @CurrentUser() user: any,
    @Query('policyId') policyId?: string,
    @Query('period') period?: string,
  ) {
    return this.tp.listStudies(user.organization_id, { policyId, period });
  }

  @Post('studies')
  @Roles('admin', 'owner', 'member')
  createStudy(@CurrentUser() user: any, @Body() dto: CreateStudyDto) {
    return this.tp.createStudy(user.sub, user.organization_id, dto);
  }

  @Post('studies/:id/finalize')
  @Roles('admin', 'owner')
  finalizeStudy(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.tp.finalizeStudy(user.sub, user.organization_id, id);
  }

  @Get('provisions')
  @Roles('admin', 'owner', 'member', 'viewer')
  listProvisions(@CurrentUser() user: any, @Query('status') status?: string) {
    return this.tp.listProvisions(user.organization_id, status);
  }

  @Get('provisions/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  getProvision(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.tp.getProvision(user.organization_id, id);
  }

  @Post('provisions')
  @Roles('admin', 'owner', 'member')
  upsertProvision(@CurrentUser() user: any, @Body() dto: UpsertProvisionDto) {
    return this.tp.upsertProvision(user.sub, user.organization_id, dto);
  }

  @Post('provisions/:id/reconciliation')
  @Roles('admin', 'owner', 'member')
  setReconciliation(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetReconciliationDto,
  ) {
    return this.tp.setReconciliation(user.sub, user.organization_id, id, dto);
  }

  @Post('provisions/:id/finalize')
  @Roles('admin', 'owner')
  finalizeProvision(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.tp.finalizeProvision(user.sub, user.organization_id, id);
  }
}