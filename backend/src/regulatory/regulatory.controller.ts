import {
  BadRequestException,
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
import { RegulatoryService } from './regulatory.service';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.PRODUCT_DESIGNER,
  Role.VIEWER,
];

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
];

@Controller('api/v1/private/regulatory')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class RegulatoryController {
  constructor(private readonly RegulatoryService: RegulatoryService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.RegulatoryService.getSummary(req.user.organization_id);
  }

  @Get('reminders')
  @Roles(...READ_ROLES)
  reminders(@Req() req: any, @Query('limit') limit?: string) {
    return this.RegulatoryService.listReminders(req.user.organization_id, {
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('calendar')
  @Roles(...READ_ROLES)
  calendar(
    @Req() req: any,
    @Query('year') year?: string,
    @Query('month') month?: string,
  ) {
    const now = new Date();
    const parsedYear = year ? Number(year) : now.getUTCFullYear();
    const parsedMonth = month ? Number(month) : now.getUTCMonth() + 1;
    if (
      !Number.isInteger(parsedYear) ||
      parsedYear < 2000 ||
      parsedYear > 2100 ||
      !Number.isInteger(parsedMonth) ||
      parsedMonth < 1 ||
      parsedMonth > 12
    ) {
      throw new BadRequestException('year and month must describe a valid month');
    }
    return this.RegulatoryService.getCalendar(
      req.user.organization_id,
      parsedYear,
      parsedMonth,
    );
  }

  @Get('obligations')
  @Roles(...READ_ROLES)
  listObligations(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('category') category?: string,
    @Query('due_within_days') dueWithinDays?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.RegulatoryService.listObligations(req.user.organization_id, {
      status,
      category,
      due_within_days: dueWithinDays,
      q,
      page,
      limit,
    });
  }

  @Post('obligations')
  @Roles(...WRITE_ROLES)
  createObligation(@Req() req: any, @Body() body: any) {
    return this.RegulatoryService.createObligation(req.user, body);
  }

  @Get('obligations/:id')
  @Roles(...READ_ROLES)
  getObligation(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.RegulatoryService.getObligation(req.user.organization_id, id);
  }

  @Patch('obligations/:id')
  @Roles(...WRITE_ROLES)
  updateObligation(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.RegulatoryService.updateObligation(req.user, id, body);
  }

  @Post('obligations/:id/file')
  @Roles(...WRITE_ROLES)
  fileObligation(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.RegulatoryService.fileObligation(req.user, id, body);
  }

  @Post('obligations/:id/waive')
  @Roles(...WRITE_ROLES)
  waiveObligation(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.RegulatoryService.waiveObligation(req.user, id, body);
  }

  @Delete('obligations/:id')
  @Roles(...WRITE_ROLES)
  async deleteObligation(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.RegulatoryService.deleteObligation(req.user, id);
    return { deleted: true };
  }

  @Get('documents')
  @Roles(...READ_ROLES)
  listDocuments(
    @Req() req: any,
    @Query('type') type?: string,
    @Query('status') status?: string,
    @Query('verification_state') verificationState?: string,
    @Query('expiring_within_days') expiringWithinDays?: string,
    @Query('supplier_id') supplierId?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.RegulatoryService.listDocuments(req.user.organization_id, {
      type,
      status,
      verification_state: verificationState,
      expiring_within_days: expiringWithinDays,
      supplier_id: supplierId,
      q,
      page,
      limit,
    });
  }

  @Post('documents')
  @Roles(...WRITE_ROLES)
  createDocument(@Req() req: any, @Body() body: any) {
    return this.RegulatoryService.createDocument(req.user, body);
  }

  @Get('documents/:id')
  @Roles(...READ_ROLES)
  getDocument(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.RegulatoryService.getDocument(req.user.organization_id, id);
  }

  @Patch('documents/:id')
  @Roles(...WRITE_ROLES)
  updateDocument(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.RegulatoryService.updateDocument(req.user, id, body);
  }

  @Post('documents/:id/activate')
  @Roles(...WRITE_ROLES)
  activateDocument(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.RegulatoryService.activateDocument(req.user, id);
  }

  @Post('documents/:id/verify')
  @Roles(...WRITE_ROLES)
  verifyDocument(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.RegulatoryService.verifyDocument(req.user, id, body);
  }

  @Post('documents/:id/renew')
  @Roles(...WRITE_ROLES)
  renewDocument(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.RegulatoryService.renewDocument(req.user, id, body);
  }

  @Delete('documents/:id')
  @Roles(...WRITE_ROLES)
  async deleteDocument(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    await this.RegulatoryService.deleteDocument(req.user, id);
    return { deleted: true };
  }
}