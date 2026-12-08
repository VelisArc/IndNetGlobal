import {
  Body,
  Controller,
  Delete,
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
import { PrmService } from './prm.service';
import type {
  CertificationStatus,
  LeadStatus,
  MdfClaimStatus,
  MdfProgramStatus,
} from './entities';

@ApiTags('partner-relationship-management')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/prm')
export class PrmController {
  constructor(private readonly prm: PrmService) {}

  // ------------------------------------------------------------ Partners

  @Get('partners')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List channel partners' })
  listPartners(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('tier') tier?: string,
    @Query('classification') classification?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
    @Query('search') search?: string,
  ) {
    return this.prm.listPartners(user.organization_id, {
      status,
      tier,
      classification,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
      search,
    });
  }

  @Post('partners')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Register a channel partner' })
  createPartner(@CurrentUser() user: any, @Body() input: any) {
    return this.prm.createPartner(user.sub, user.organization_id, input);
  }

  @Get('partners/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a channel partner' })
  getPartner(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.prm.getPartner(user.organization_id, id);
  }

  @Patch('partners/:id')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Update a channel partner' })
  updatePartner(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: any,
  ) {
    return this.prm.updatePartner(user.sub, user.organization_id, id, input);
  }

  @Patch('partners/:id/status')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Change partner status' })
  setPartnerStatus(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: { status: string },
  ) {
    return this.prm.setPartnerStatus(user.sub, user.organization_id, id, input.status);
  }

  @Get('partners/:id/score')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Score a partner' })
  scorePartner(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.prm.scorePartner(user.organization_id, id);
  }

  @Get('partners/:id/rollup')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Partner roll-up dashboard' })
  partnerRollup(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.prm.partnerRollup(user.organization_id, id);
  }

  @Delete('partners/:id')
  @Roles('admin', 'owner')
  deletePartner(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.prm.deletePartner(user.sub, user.organization_id, id);
  }

  // ------------------------------------------------------------ Deal registrations

  @Get('deals')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List deal registrations' })
  listDeals(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('partnerId') partnerId?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
    @Query('search') search?: string,
  ) {
    return this.prm.listDeals(user.organization_id, {
      status,
      partnerId,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
      search,
    });
  }

  @Post('deals')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Register a deal' })
  createDeal(@CurrentUser() user: any, @Body() input: any) {
    return this.prm.createDeal(user.sub, user.organization_id, input);
  }

  @Patch('deals/:id')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Update a deal registration' })
  updateDeal(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: any,
  ) {
    return this.prm.updateDeal(user.sub, user.organization_id, id, input);
  }

  @Patch('deals/:id/status')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Change deal status' })
  setDealStatus(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: { status: string; actualValue?: number },
  ) {
    return this.prm.setDealStatus(user.sub, user.organization_id, id, input.status, input.actualValue);
  }

  @Post('deals/expire-protections')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Expire lapsed deal protection windows' })
  expireProtections(
    @CurrentUser() user: any,
    @Query('asOf') asOf?: string,
  ) {
    return this.prm.expireProtections(user.sub, user.organization_id, asOf ? new Date(asOf) : new Date());
  }

  // ------------------------------------------------------------ MDF Programs

  @Get('mdf-programs')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List MDF programs' })
  listMdfPrograms(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
    @Query('search') search?: string,
  ) {
    return this.prm.listMdfPrograms(user.organization_id, {
      status,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
      search,
    });
  }

  @Post('mdf-programs')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Create an MDF program' })
  createMdfProgram(@CurrentUser() user: any, @Body() input: any) {
    return this.prm.createMdfProgram(user.sub, user.organization_id, input);
  }

  @Patch('mdf-programs/:id')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Update an MDF program' })
  updateMdfProgram(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: any,
  ) {
    return this.prm.updateMdfProgram(user.sub, user.organization_id, id, input);
  }

  @Patch('mdf-programs/:id/status')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Change MDF program status' })
  setMdfProgramStatus(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: { status: MdfProgramStatus },
  ) {
    return this.prm.setMdfProgramStatus(user.sub, user.organization_id, id, input.status);
  }

  @Delete('mdf-programs/:id')
  @Roles('admin', 'owner')
  deleteMdfProgram(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.prm.deleteMdfProgram(user.sub, user.organization_id, id);
  }

  // ------------------------------------------------------------ MDF Claims

  @Get('mdf-claims')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List MDF claims' })
  listMdfClaims(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('partnerId') partnerId?: string,
    @Query('programId') programId?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
    @Query('search') search?: string,
  ) {
    return this.prm.listMdfClaims(user.organization_id, {
      status,
      partnerId,
      programId,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
      search,
    });
  }

  @Post('mdf-claims')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Submit an MDF claim' })
  createMdfClaim(@CurrentUser() user: any, @Body() input: any) {
    return this.prm.createMdfClaim(user.sub, user.organization_id, input);
  }

  @Patch('mdf-claims/:id/status')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Change MDF claim status' })
  setMdfClaimStatus(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: { status: MdfClaimStatus; reviewNotes?: string },
  ) {
    return this.prm.setMdfClaimStatus(user.sub, user.organization_id, id, input.status, input.reviewNotes);
  }

  @Delete('mdf-claims/:id')
  @Roles('admin', 'owner')
  deleteMdfClaim(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.prm.deleteMdfClaim(user.sub, user.organization_id, id);
  }

  // ------------------------------------------------------------ Partner Certifications

  @Get('certifications')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List partner certifications' })
  listCertifications(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('partnerId') partnerId?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
    @Query('search') search?: string,
  ) {
    return this.prm.listCertifications(user.organization_id, {
      status,
      partnerId,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
      search,
    });
  }

  @Post('certifications')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Create a partner certification' })
  createCertification(@CurrentUser() user: any, @Body() input: any) {
    return this.prm.createCertification(user.sub, user.organization_id, input);
  }

  @Patch('certifications/:id')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Update a partner certification' })
  updateCertification(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: any,
  ) {
    return this.prm.updateCertification(user.sub, user.organization_id, id, input);
  }

  @Patch('certifications/:id/status')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Change certification status' })
  setCertificationStatus(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: { status: CertificationStatus },
  ) {
    return this.prm.setCertificationStatus(user.sub, user.organization_id, id, input.status);
  }

  @Delete('certifications/:id')
  @Roles('admin', 'owner')
  deleteCertification(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.prm.deleteCertification(user.sub, user.organization_id, id);
  }

  // ------------------------------------------------------------ Lead Distributions

  @Get('leads')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'List lead distributions' })
  listLeads(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('partnerId') partnerId?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
    @Query('search') search?: string,
  ) {
    return this.prm.listLeads(user.organization_id, {
      status,
      partnerId,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
      search,
    });
  }

  @Post('leads')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Create a lead distribution' })
  createLead(@CurrentUser() user: any, @Body() input: any) {
    return this.prm.createLead(user.sub, user.organization_id, input);
  }

  @Post('leads/:id/assign')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Assign a lead to a partner (round-robin)' })
  assignLeadToPartner(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: { partnerId: string },
  ) {
    return this.prm.assignLeadToPartner(user.sub, user.organization_id, id, input.partnerId);
  }

  @Patch('leads/:id/status')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Change lead status' })
  setLeadStatus(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: { status: LeadStatus },
  ) {
    return this.prm.setLeadStatus(user.sub, user.organization_id, id, input.status);
  }

  @Delete('leads/:id')
  @Roles('admin', 'owner')
  deleteLead(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.prm.deleteLead(user.sub, user.organization_id, id);
  }
}
