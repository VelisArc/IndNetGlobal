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
  CreateShareClassDto,
  CreateShareholderDto,
  DeclareDividendDto,
  SetShareholdingDto,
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

  @Get('cap-table/:shareClassId')
  @Roles('admin', 'owner', 'member', 'viewer')
  capTable(
    @CurrentUser() user: any,
    @Param('shareClassId', ParseUUIDPipe) shareClassId: string,
  ) {
    return this.equity.capTable(user.organization_id, shareClassId);
  }

  @Get('shareholders')
  @Roles('admin', 'owner', 'member', 'viewer')
  listShareholders(@CurrentUser() user: any) {
    return this.equity.listShareholders(user.organization_id);
  }

  @Post('shareholders')
  @Roles('admin', 'owner')
  createShareholder(@CurrentUser() user: any, @Body() dto: CreateShareholderDto) {
    return this.equity.createShareholder(user.sub || user.id, user.organization_id, dto);
  }

  @Get('share-classes')
  @Roles('admin', 'owner', 'member', 'viewer')
  listShareClasses(@CurrentUser() user: any) {
    return this.equity.listShareClasses(user.organization_id);
  }

  @Post('share-classes')
  @Roles('admin', 'owner')
  createShareClass(@CurrentUser() user: any, @Body() dto: CreateShareClassDto) {
    return this.equity.createShareClass(user.sub || user.id, user.organization_id, dto);
  }

  @Get('holdings')
  @Roles('admin', 'owner', 'member', 'viewer')
  listHoldings(
    @CurrentUser() user: any,
    @Query('share_class_id') shareClassId?: string,
  ) {
    return this.equity.listHoldings(user.organization_id, shareClassId);
  }

  @Post('holdings')
  @Roles('admin', 'owner')
  setShareholding(@CurrentUser() user: any, @Body() dto: SetShareholdingDto) {
    return this.equity.setShareholding(user.sub || user.id, user.organization_id, dto);
  }

  @Get('dividends')
  @Roles('admin', 'owner', 'member', 'viewer')
  listDividends(
    @CurrentUser() user: any,
    @Query('status') status?: string,
  ) {
    return this.equity.listDividends(user.organization_id, status);
  }

  @Get('dividends/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  getDividend(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.equity.getDividend(user.organization_id, id);
  }

  @Post('dividends')
  @Roles('admin', 'owner')
  declareDividend(@CurrentUser() user: any, @Body() dto: DeclareDividendDto) {
    return this.equity.declareDividend(user.sub || user.id, user.organization_id, dto);
  }

  @Post('dividends/:id/pay')
  @Roles('admin', 'owner')
  payDividend(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.equity.markDividendPaid(user.sub || user.id, user.organization_id, id);
  }

  @Post('dividends/:id/cancel')
  @Roles('admin', 'owner')
  cancelDividend(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.equity.cancelDividend(user.sub || user.id, user.organization_id, id);
  }
}
