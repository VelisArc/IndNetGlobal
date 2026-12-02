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
import { AmlService } from './aml.service';
import {
  CreateCustomerDto,
  CreateSanctionsEntryDto,
  CreateSarDto,
  DispositionHitDto,
  ScreenSubjectDto,
} from './dto';

@ApiTags('aml-screening')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/aml')
export class AmlController {
  constructor(private readonly aml: AmlService) {}

  @Get('dashboard')
  @Roles('admin', 'owner', 'member', 'viewer', 'compliance')
  @ApiOperation({ summary: 'Financial crime compliance dashboard' })
  dashboard(@CurrentUser() user: any) {
    return this.aml.getDashboard(user.organization_id);
  }

  @Get('customers')
  @Roles('admin', 'owner', 'member', 'viewer', 'compliance')
  listCustomers(
    @CurrentUser() user: any,
    @Query('riskRating') riskRating?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.aml.listCustomers(user.organization_id, {
      riskRating,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('customers')
  @Roles('admin', 'owner', 'member', 'compliance')
  upsertCustomer(@CurrentUser() user: any, @Body() dto: CreateCustomerDto) {
    return this.aml.upsertCustomer(user.sub, user.organization_id, dto);
  }

  @Get('watchlist')
  @Roles('admin', 'owner', 'member', 'viewer', 'compliance')
  listWatchlist(@CurrentUser() user: any, @Query('activeOnly') activeOnly?: string) {
    return this.aml.listSanctionsEntries(
      user.organization_id,
      activeOnly === 'true',
    );
  }

  @Post('watchlist')
  @Roles('admin', 'owner', 'compliance')
  addWatchlist(@CurrentUser() user: any, @Body() dto: CreateSanctionsEntryDto) {
    return this.aml.addSanctionsEntry(user.sub, user.organization_id, dto);
  }

  @Post('watchlist/:id/toggle')
  @Roles('admin', 'owner', 'compliance')
  toggleWatchlist(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { active: boolean },
  ) {
    return this.aml.toggleSanctionsEntry(
      user.sub,
      user.organization_id,
      id,
      Boolean(body?.active),
    );
  }

  @Get('cases')
  @Roles('admin', 'owner', 'member', 'viewer', 'compliance')
  listCases(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.aml.listCases(user.organization_id, {
      status,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('screen')
  @Roles('admin', 'owner', 'member', 'compliance')
  screen(@CurrentUser() user: any, @Body() dto: ScreenSubjectDto) {
    return this.aml.screen(user.sub, user.organization_id, dto);
  }

  @Get('cases/:id')
  @Roles('admin', 'owner', 'member', 'viewer', 'compliance')
  getCase(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.aml.getCase(user.organization_id, id);
  }

  @Post('hits/:id/disposition')
  @Roles('admin', 'owner', 'compliance')
  disposition(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DispositionHitDto,
  ) {
    return this.aml.setHitDisposition(
      user.sub,
      user.organization_id,
      id,
      dto.disposition,
      dto.note,
    );
  }

  @Get('sars')
  @Roles('admin', 'owner', 'member', 'viewer', 'compliance')
  listSars(@CurrentUser() user: any, @Query('status') status?: string) {
    return this.aml.listSars(user.organization_id, status);
  }

  @Post('sars')
  @Roles('admin', 'owner', 'compliance')
  createSar(@CurrentUser() user: any, @Body() dto: CreateSarDto) {
    return this.aml.createSar(user.sub, user.organization_id, dto);
  }

  @Post('sars/:id/file')
  @Roles('admin', 'owner', 'compliance')
  fileSar(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.aml.fileSar(user.sub, user.organization_id, id);
  }

  @Post('sars/:id/dismiss')
  @Roles('admin', 'owner', 'compliance')
  dismissSar(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.aml.dismissSar(user.sub, user.organization_id, id);
  }
}