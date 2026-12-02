import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AdvancedComplianceService } from './compliance-advanced.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';

@Controller('api/v1/private/compliance-advanced')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AdvancedComplianceController {
  constructor(private readonly service: AdvancedComplianceService) {}

  @Post('filings')
  createFiling(@Req() req: any, @Body() body: any) {
    return this.service.createFiling(req.user.organization_id, req.user.id, body);
  }

  @Get('filings')
  getFilings(@Req() req: any, @Query() query: any) {
    return this.service.getFilings(req.user.organization_id, query);
  }

  @Post('filings/:id/submit')
  submitFiling(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { acknowledgment_number?: string; reference_number?: string },
  ) {
    return this.service.submitFiling(req.user.organization_id, id, req.user.id, body);
  }

  @Get('filings/upcoming')
  getUpcomingFilings(@Req() req: any, @Query('days') days: number = 30) {
    return this.service.getUpcomingFilings(req.user.organization_id, days);
  }

  @Post('audits')
  createAudit(@Req() req: any, @Body() body: any) {
    return this.service.createAudit(req.user.organization_id, req.user.id, body);
  }

  @Get('audits')
  getAudits(@Req() req: any) {
    return this.service.getAudits(req.user.organization_id);
  }

  @Post('audits/:id/complete')
  completeAudit(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { findings: any[]; compliance_score: number; recommendations: any[]; attachments?: any[] },
  ) {
    return this.service.completeAudit(req.user.organization_id, id, req.user.id, body);
  }

  @Get('dashboard')
  getDashboard(@Req() req: any) {
    return this.service.getComplianceDashboard(req.user.organization_id);
  }
}