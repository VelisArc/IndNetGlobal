import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { IC_WRITE_ROLES, IcActor, IcService } from './ic.service';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.VIEWER,
];

/**
 * Intercompany billing surface. Status transitions are exposed under both
 * PATCH and PUT because buyer-side tooling in this codebase uses either verb
 * for the same semantic update.
 */
@Controller('api/v1/private/intercompany')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class IcController {
  constructor(private readonly service: IcService) {}

  private actor(req: any): IcActor {
    return {
      id: req.user.id || req.user.sub,
      organization_id: req.user.organization_id,
    };
  }

  // ---------------------------------------------------------------- summary

  @Get('summary')
  @Roles(...READ_ROLES)
  async summary(@Req() req: any) {
    return this.service.summary(this.actor(req));
  }

  @Get('settlements/export')
  @Roles(...READ_ROLES)
  async export(
    @Req() req: any,
    @Res() res: Response,
    @Query() query: any,
  ): Promise<void> {
    const csv = await this.service.exportSettlements(
      this.actor(req),
      query || {},
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="intercompany-settlements.csv"',
    );
    res.send(csv);
  }

  // ------------------------------------------------------------- agreements

  @Get('agreements')
  @Roles(...READ_ROLES)
  async listAgreements(@Req() req: any, @Query() query: any) {
    return this.service.listAgreements(this.actor(req), query || {});
  }

  @Post('agreements')
  @Roles(...IC_WRITE_ROLES)
  async createAgreement(@Req() req: any, @Body() body: any) {
    return this.service.createAgreement(this.actor(req), body || {});
  }

  @Patch('agreements/:id/status')
  @Roles(...IC_WRITE_ROLES)
  async patchAgreementStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.transitionAgreement(this.actor(req), id, body || {});
  }

  @Put('agreements/:id/status')
  @Roles(...IC_WRITE_ROLES)
  async putAgreementStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.transitionAgreement(this.actor(req), id, body || {});
  }

  // ------------------------------------------------------------- price rules

  @Get('price-rules')
  @Roles(...READ_ROLES)
  async listPriceRules(@Req() req: any, @Query() query: any) {
    return this.service.listPriceRules(this.actor(req), query || {});
  }

  @Post('price-rules')
  @Roles(...IC_WRITE_ROLES)
  async createPriceRule(@Req() req: any, @Body() body: any) {
    return this.service.createPriceRule(this.actor(req), body || {});
  }

  @Patch('price-rules/:id')
  @Roles(...IC_WRITE_ROLES)
  async updatePriceRule(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.updatePriceRule(this.actor(req), id, body || {});
  }

  // ------------------------------------------------------------ transactions

  @Get('transactions')
  @Roles(...READ_ROLES)
  async listTransactions(@Req() req: any, @Query() query: any) {
    return this.service.listTransactions(this.actor(req), query || {});
  }

  @Post('transactions/quote')
  @Roles(...READ_ROLES)
  async quoteTransaction(@Req() req: any, @Body() body: any) {
    return this.service.quoteTransaction(this.actor(req), body || {});
  }

  @Post('transactions')
  @Roles(...IC_WRITE_ROLES)
  async createTransaction(@Req() req: any, @Body() body: any) {
    return this.service.createTransaction(this.actor(req), body || {});
  }

  @Post('transactions/:id/match')
  @Roles(...IC_WRITE_ROLES)
  async matchTransaction(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.matchTransaction(this.actor(req), id, body || {});
  }

  @Post('transactions/:id/elimination')
  @Roles(...IC_WRITE_ROLES)
  async postElimination(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.postElimination(this.actor(req), id, body || {});
  }

  @Patch('transactions/:id/status')
  @Roles(...IC_WRITE_ROLES)
  async patchTransactionStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.transitionTransaction(this.actor(req), id, body || {});
  }

  @Put('transactions/:id/status')
  @Roles(...IC_WRITE_ROLES)
  async putTransactionStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.transitionTransaction(this.actor(req), id, body || {});
  }

  // -------------------------------------------------------------- settlements

  @Get('settlements')
  @Roles(...READ_ROLES)
  async listSettlements(@Req() req: any, @Query() query: any) {
    return this.service.listSettlements(this.actor(req), query || {});
  }

  @Post('settlements')
  @Roles(...IC_WRITE_ROLES)
  async createSettlement(@Req() req: any, @Body() body: any) {
    return this.service.createSettlement(this.actor(req), body || {});
  }

  @Patch('settlements/:id/status')
  @Roles(...IC_WRITE_ROLES)
  async patchSettlementStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.transitionSettlement(this.actor(req), id, body || {});
  }

  @Put('settlements/:id/status')
  @Roles(...IC_WRITE_ROLES)
  async putSettlementStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.transitionSettlement(this.actor(req), id, body || {});
  }

  // ------------------------------------------------------------- eliminations

  @Get('eliminations')
  @Roles(...READ_ROLES)
  async listEliminations(@Req() req: any, @Query() query: any) {
    return this.service.listEliminations(this.actor(req), query || {});
  }

  @Get('events')
  @Roles(...READ_ROLES)
  async listEvents(@Req() req: any, @Query() query: any) {
    return this.service.listEvents(this.actor(req), query || {});
  }
}