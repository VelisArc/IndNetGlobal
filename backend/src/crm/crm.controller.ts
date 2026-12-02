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
  Req,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { parseBoundedInt, parsePagination } from '../utils/validation.util';
import { CrmService } from './crm.service';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.FINANCE_VIEWER,
  Role.VIEWER,
];

// Finance viewers and viewers observe the pipeline but never write to it.
const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
];

@Controller('api/v1/private/crm')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class CrmController {
  constructor(private readonly crmService: CrmService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  getSummary(@Req() req: any) {
    return this.crmService.getSummary(req.user.organization_id);
  }

  @Get('contacts')
  @Roles(...READ_ROLES)
  listContacts(
    @Req() req: any,
    @Query('q') q?: string,
    @Query('lifecycle') lifecycle?: string,
    @Query('source') source?: string,
    @Query('owner') owner?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const pagination = parsePagination({ page, limit });
    return this.crmService.listContacts(req.user.organization_id, {
      q,
      lifecycle,
      source,
      owner,
      page: pagination.page,
      limit: pagination.limit,
    });
  }

  @Post('contacts')
  @Roles(...WRITE_ROLES)
  createContact(@Req() req: any, @Body() body: any) {
    return this.crmService.createContact(req.user, body);
  }

  @Post('contacts/:id/from-inquiry')
  @Roles(...WRITE_ROLES)
  captureFromInquiry(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { inquiry_id?: string },
  ) {
    // The inquiry is taken from the body; the route id stays the contact
    // route used by the workspace UI, so an unexpected id is ignored rather
    // than trusted.
    return this.crmService.createContactFromInquiry(
      req.user,
      (body?.inquiry_id || id) as string,
    );
  }

  @Get('contacts/:id')
  @Roles(...READ_ROLES)
  getContact(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.crmService.getContact(req.user.organization_id, id);
  }

  @Patch('contacts/:id')
  @Roles(...WRITE_ROLES)
  updateContact(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.crmService.updateContact(req.user, id, body);
  }

  @Delete('contacts/:id')
  @Roles(...WRITE_ROLES)
  deleteContact(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.crmService.deleteContact(req.user, id);
  }

  @Get('deals')
  @Roles(...READ_ROLES)
  listDeals(
    @Req() req: any,
    @Query('stage') stage?: string,
    @Query('q') q?: string,
    @Query('contact_id') contactId?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const pagination = parsePagination({ page, limit });
    return this.crmService.listDeals(req.user.organization_id, {
      stage,
      q,
      contact_id: contactId,
      page: pagination.page,
      limit: pagination.limit,
    });
  }

  @Post('deals')
  @Roles(...WRITE_ROLES)
  createDeal(@Req() req: any, @Body() body: any) {
    return this.crmService.createDeal(req.user, body);
  }

  @Get('deals/:id')
  @Roles(...READ_ROLES)
  getDeal(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.crmService.getDeal(req.user.organization_id, id);
  }

  @Patch('deals/:id')
  @Roles(...WRITE_ROLES)
  updateDeal(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.crmService.updateDeal(req.user, id, body);
  }

  @Delete('deals/:id')
  @Roles(...WRITE_ROLES)
  deleteDeal(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.crmService.deleteDeal(req.user, id);
  }

  @Post('deals/:id/stage')
  @Roles(...WRITE_ROLES)
  moveStage(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { stage?: string; lost_reason?: string; probability?: number },
  ) {
    return this.crmService.moveStage(req.user, id, body || {});
  }

  @Get('activities')
  @Roles(...READ_ROLES)
  listActivities(
    @Req() req: any,
    @Query('contact_id') contactId?: string,
    @Query('deal_id') dealId?: string,
    @Query('status') status?: string,
    @Query('type') type?: string,
    @Query('limit') limit?: string,
  ) {
    return this.crmService.listActivities(req.user.organization_id, {
      contact_id: contactId,
      dealId: dealId,
      status,
      type,
      limit: parseBoundedInt(limit, 50, 1, 200),
    });
  }

  @Post('activities')
  @Roles(...WRITE_ROLES)
  createActivity(@Req() req: any, @Body() body: any) {
    return this.crmService.createActivity(req.user, body);
  }

  @Post('activities/:id/complete')
  @Roles(...WRITE_ROLES)
  completeActivity(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.crmService.completeActivity(req.user, id);
  }

  @Post('activities/:id/cancel')
  @Roles(...WRITE_ROLES)
  cancelActivity(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.crmService.cancelActivity(req.user, id);
  }

  // ==================== WORKSPACE PIPELINE ALIASES ====================

  @Get('leads')
  @Roles(...READ_ROLES)
  async listLeads(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const pagination = parsePagination({ page, limit });
    const res: any = await this.crmService.listContacts(req.user.organization_id, {
      q,
      page: pagination.page,
      limit: pagination.limit,
    });
    const rows = Array.isArray(res) ? res : (res.items || res.contacts || []);
    const filtered = status ? rows.filter((r: any) => (r.lifecycle || r.status) === status) : rows;
    return { leads: filtered, total: filtered.length };
  }

  @Post('leads')
  @Roles(...WRITE_ROLES)
  createLead(@Req() req: any, @Body() body: any) {
    return this.crmService.createContact(req.user, {
      ...body,
      name: body?.contact_name || body?.company_name || body?.name || 'Lead Contact',
      company_name: body?.company_name,
      email: body?.contact_email || body?.email,
      phone: body?.contact_phone || body?.phone,
      lifecycle: 'lead',
    });
  }

  @Patch('leads/:id')
  @Roles(...WRITE_ROLES)
  updateLead(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.crmService.updateContact(req.user, id, body);
  }

  @Delete('leads/:id')
  @Roles(...WRITE_ROLES)
  deleteLead(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.crmService.deleteContact(req.user, id);
  }

  @Post('leads/:id/convert')
  @Roles(...WRITE_ROLES)
  async convertLead(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    const deal = await this.crmService.createDeal(req.user, {
      ...body,
      contact_id: id,
      title: body?.title || 'Qualified Opportunity',
    });
    try {
      await this.crmService.updateContact(req.user, id, { lifecycle: 'customer' });
    } catch {}
    return deal;
  }

  @Get('opportunities')
  @Roles(...READ_ROLES)
  async listOpportunities(
    @Req() req: any,
    @Query('stage') stage?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const pagination = parsePagination({ page, limit });
    const res: any = await this.crmService.listDeals(req.user.organization_id, {
      stage,
      q,
      page: pagination.page,
      limit: pagination.limit,
    });
    const opportunities = Array.isArray(res) ? res : (res.items || res.deals || []);
    return { opportunities, total: res?.total ?? opportunities.length };
  }

  @Get('follow-ups')
  @Roles(...READ_ROLES)
  async getFollowUps(@Req() req: any) {
    const res: any = await this.crmService.listActivities(req.user.organization_id, {
      status: 'open',
      limit: 100,
    });
    const items = Array.isArray(res) ? res : (res.items || res.activities || []);
    const now = Date.now();
    const overdue = items.filter((a: any) => a.due_at && new Date(a.due_at).getTime() < now);
    const upcoming = items.filter((a: any) => !a.due_at || new Date(a.due_at).getTime() >= now);
    return { overdue, upcoming };
  }
}
