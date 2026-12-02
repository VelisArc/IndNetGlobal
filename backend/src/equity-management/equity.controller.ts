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
import { EquityService } from './equity.service';
import {
  CreateRoundDto,
  CreateShareholderDto,
  DeclareDividendDto,
  UpdateShareholderDto,
} from './dto';

@ApiTags('equity-management')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/equity')
export class EquityController {
  constructor(private readonly equity: EquityService) {}

  @Get('dashboard')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Equity and cap-table dashboard' })
  dashboard(@CurrentUser() user: any) {
    return this.equity.getDashboard(user.organization_id);
  }

  @Get('cap-table')
  @Roles('admin', 'owner', 'member', 'viewer')
  capTable(@CurrentUser() user: any, @Query('pool') pool?: string) {
    return this.equity.getCapTable(user.organization_id, Number(pool) || 0);
  }

  @Get('shareholders')
  @Roles('admin', 'owner', 'member', 'viewer')
  listShareholders(@CurrentUser() user: any) {
    return this.equity.listShareholders(user.organization_id);
  }

  @Post('shareholders')
  @Roles('admin', 'owner')
  createShareholder(@CurrentUser() user: any, @Body() dto: CreateShareholderDto) {
    return this.equity.createShareholder(user.sub, user.organization_id, dto);
  }

  @Post('shareholders/:id')
  @Roles('admin', 'owner')
  updateShareholder(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateShareholderDto,
  ) {
    return this.equity.updateShareholder(user.sub, user.organization_id, id, dto);
  }

  @Get('rounds')
  @Roles('admin', 'owner', 'member', 'viewer')
  listRounds(@CurrentUser() user: any) {
    return this.equity.listRounds(user.organization_id);
  }

  @Post('rounds')
  @Roles('admin', 'owner')
  createRound(@CurrentUser() user: any, @Body() dto: CreateRoundDto) {
    return this.equity.createRound(user.sub, user.organization_id, dto);
  }

  @Post('rounds/:id/close')
  @Roles('admin', 'owner')
  closeRound(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body('investor_name') investorName: string,
  ) {
    return this.equity.closeRound(user.sub, user.organization_id, id, investorName);
  }

  @Get('dividends')
  @Roles('admin', 'owner', 'member', 'viewer')
  listDividends(@CurrentUser() user: any) {
    return this.equity.listDividends(user.organization_id);
  }

  @Post('dividends')
  @Roles('admin', 'owner')
  declareDividend(@CurrentUser() user: any, @Body() dto: DeclareDividendDto) {
    return this.equity.declareDividend(user.sub, user.organization_id, dto);
  }

  @Post('dividends/:id/pay')
  @Roles('admin', 'owner')
  payDividend(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.equity.payDividend(user.sub, user.organization_id, id);
  }

  @Get('eps')
  @Roles('admin', 'owner', 'member', 'viewer')
  computeEps(
    @CurrentUser() user: any,
    @Query('net_income') netIncome: string,
    @Query('weighted_shares') weightedShares: string,
  ) {
    return this.equity.computeEps(user.sub, user.organization_id, Number(netIncome), Number(weightedShares));
  }

  @Get('vesting-preview')
  @Roles('admin', 'owner', 'member', 'viewer')
  vestingPreview(
    @Query('grant_shares') grantShares: string,
    @Query('cliff_months') cliffMonths: string,
    @Query('vest_months') vestMonths: string,
    @Query('elapsed_months') elapsedMonths: string,
  ) {
    return this.equity.vestingPreview(
      Number(grantShares),
      Number(cliffMonths),
      Number(vestMonths),
      Number(elapsedMonths),
    );
  }

  @Get('events')
  @Roles('admin', 'owner', 'member', 'viewer')
  listEvents(@CurrentUser() user: any) {
    return this.equity.listEvents(user.organization_id);
  }
}