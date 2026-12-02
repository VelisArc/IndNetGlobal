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
import { LendingService } from './lending.service';
import {
  ApproveApplicationDto,
  CreateApplicationDto,
  CreateProductDto,
  DisburseDto,
  PayoffDto,
  RecordRepaymentDto,
} from './dto';

@ApiTags('lending')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/lending')
export class LendingController {
  constructor(private readonly lending: LendingService) {}

  @Get('dashboard')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Lending portfolio and delinquency dashboard' })
  dashboard(@CurrentUser() user: any) {
    return this.lending.getDashboard(user.organization_id);
  }

  @Get('products')
  @Roles('admin', 'owner', 'member', 'viewer')
  listProducts(@CurrentUser() user: any) {
    return this.lending.listProducts(user.organization_id);
  }

  @Post('products')
  @Roles('admin', 'owner')
  createProduct(@CurrentUser() user: any, @Body() dto: CreateProductDto) {
    return this.lending.createProduct(user.sub, user.organization_id, dto);
  }

  @Get('applications')
  @Roles('admin', 'owner', 'member', 'viewer')
  listApplications(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.lending.listApplications(user.organization_id, {
      status,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('applications')
  @Roles('admin', 'owner', 'member')
  createApplication(@CurrentUser() user: any, @Body() dto: CreateApplicationDto) {
    return this.lending.createApplication(user.sub, user.organization_id, dto);
  }

  @Post('applications/:id/submit')
  @Roles('admin', 'owner', 'member')
  submitApplication(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.lending.submitApplication(user.sub, user.organization_id, id);
  }

  @Post('applications/:id/approve')
  @Roles('admin', 'owner')
  approveApplication(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ApproveApplicationDto,
  ) {
    return this.lending.decideApplication(user.sub, user.organization_id, id, true, dto);
  }

  @Post('applications/:id/reject')
  @Roles('admin', 'owner')
  rejectApplication(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ApproveApplicationDto,
  ) {
    return this.lending.decideApplication(user.sub, user.organization_id, id, false, dto);
  }

  @Post('applications/:id/disburse')
  @Roles('admin', 'owner')
  disburse(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DisburseDto,
  ) {
    return this.lending.disburse(user.sub, user.organization_id, id, dto);
  }

  @Get('accounts')
  @Roles('admin', 'owner', 'member', 'viewer')
  listAccounts(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.lending.listAccounts(user.organization_id, {
      status,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Get('accounts/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  getAccount(@CurrentUser() user: any, @Param('id') id: string) {
    return this.lending.getAccount(user.organization_id, id);
  }

  @Get('accounts/:id/payoff')
  @Roles('admin', 'owner', 'member', 'viewer')
  payoff(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.lending.payoffQuote(user.organization_id, id);
  }

  @Post('schedule/:id/repay')
  @Roles('admin', 'owner', 'member')
  recordRepayment(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecordRepaymentDto,
  ) {
    return this.lending.recordRepayment(user.sub, user.organization_id, id, dto);
  }

  @Get('events')
  @Roles('admin', 'owner', 'member', 'viewer')
  listEvents(@CurrentUser() user: any, @Query('accountId') accountId?: string) {
    return this.lending.listEvents(user.organization_id, accountId);
  }
}