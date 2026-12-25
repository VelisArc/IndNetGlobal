import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import {
  CreateStocktakeDto,
  DecisionDto,
  PageDto,
  PlanQueryDto,
  RebaseDto,
  SaveCountsDto,
  StocktakeQueryDto,
  VersionDto,
} from './dto';
import { BalanceDiagnosticsService } from './balance-diagnostics.service';
import { StockControlService } from './stock-control.service';
const READ = [
  Role.OWNER,
  Role.SUPER_ADMIN,
  Role.WORKSPACE_OWNER,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.VIEWER,
  Role.FINANCE_VIEWER,
  Role.PRODUCT_DESIGNER,
];
const WRITE = [
  Role.OWNER,
  Role.SUPER_ADMIN,
  Role.WORKSPACE_OWNER,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
];
const REVIEW = [
  Role.OWNER,
  Role.SUPER_ADMIN,
  Role.WORKSPACE_OWNER,
  Role.ORG_ADMIN,
  Role.APPROVER,
];

@Controller('api/v1/private/inventory-control')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(...READ)
export class StockControlController {
  constructor(private readonly stock: StockControlService, private readonly diagnostics: BalanceDiagnosticsService) {}
  @Get('balance-diagnostics') diagnosticsList(@Req() req: any, @Query() query: PageDto) {
    return this.diagnostics.list(req.user, query.page);
  }
  @Get('warehouses') warehouses(@Req() req: any) {
    return this.stock.warehouses(req.user);
  }
  @Get('summary') summary(@Req() req: any) {
    return this.stock.summary(req.user);
  }
  @Get('plan') plan(@Req() req: any, @Query() query: PlanQueryDto) {
    return this.stock.plan(req.user, query);
  }
  @Get('plan/export') async exportPlan(
    @Req() req: any,
    @Query() query: PlanQueryDto,
    @Res() res: any,
  ) {
    const result = await this.stock.exportPlan(req.user, query);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
    res.setHeader('X-Export-Count', String(result.count));
    res.setHeader('X-Export-Truncated', String(result.truncated));
    return res.send(result.content);
  }
  @Post('plan/:id/follow-up') @Roles(...WRITE) planTask(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: PlanQueryDto,
  ) {
    return this.stock.replenishFollowUp(req.user, id, query);
  }
  @Get('counts') list(@Req() req: any, @Query() query: StocktakeQueryDto) {
    return this.stock.list(req.user, query);
  }
  @Post('counts') @Roles(...WRITE) create(
    @Req() req: any,
    @Body() dto: CreateStocktakeDto,
  ) {
    return this.stock.create(req.user, dto);
  }
  @Get('counts/:id') detail(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.stock.detail(req.user, id);
  }
  @Patch('counts/:id/lines') @Roles(...WRITE) save(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveCountsDto,
  ) {
    return this.stock.saveCounts(req.user, id, dto);
  }
  @Post('counts/:id/rebase') @Roles(...WRITE) rebase(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RebaseDto,
  ) {
    return this.stock.rebase(req.user, id, dto);
  }
  @Post('counts/:id/submit') @Roles(...WRITE) submit(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VersionDto,
  ) {
    return this.stock.submit(req.user, id, dto.version);
  }
  @Post('counts/:id/apply') @Roles(...REVIEW) apply(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DecisionDto,
  ) {
    return this.stock.decide(req.user, id, dto, true);
  }
  @Post('counts/:id/reject') @Roles(...REVIEW) reject(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DecisionDto,
  ) {
    return this.stock.decide(req.user, id, dto, false);
  }
  @Post('counts/:id/reopen') @Roles(...WRITE) reopen(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VersionDto,
  ) {
    return this.stock.reopen(req.user, id, dto.version);
  }
  @Post('counts/:id/cancel') @Roles(...WRITE) cancel(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DecisionDto,
  ) {
    return this.stock.cancel(req.user, id, dto);
  }
  @Post('counts/:id/follow-up') @Roles(...WRITE) task(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.stock.followUp(req.user, id);
  }
  @Get('counts/:id/events') events(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: PageDto,
  ) {
    return this.stock.events(req.user, id, query.page);
  }
}
