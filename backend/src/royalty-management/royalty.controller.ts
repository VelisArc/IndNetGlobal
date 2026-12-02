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
import { RoyaltyService } from './royalty.service';
import {
  CreateRoyaltyContractDto,
  CreateStatementDto,
  TerminateRoyaltyDto,
} from './dto';

@ApiTags('royalty-management')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/royalties')
export class RoyaltyController {
  constructor(private readonly royalties: RoyaltyService) {}

  @Get('dashboard')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Royalty portfolio dashboard' })
  dashboard(@CurrentUser() user: any) {
    return this.royalties.getDashboard(user.organization_id);
  }

  @Get('contracts')
  @Roles('admin', 'owner', 'member', 'viewer')
  listContracts(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.royalties.listContracts(user.organization_id, {
      status,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('contracts')
  @Roles('admin', 'owner', 'member')
  createContract(
    @CurrentUser() user: any,
    @Body() dto: CreateRoyaltyContractDto,
  ) {
    return this.royalties.createContract(
      user.sub,
      user.organization_id,
      dto,
    );
  }

  @Get('contracts/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  getContract(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.royalties.getContract(user.organization_id, id);
  }

  @Post('contracts/:id/activate')
  @Roles('admin', 'owner', 'member')
  activateContract(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.royalties.activateContract(
      user.sub,
      user.organization_id,
      id,
    );
  }

  @Post('contracts/:id/terminate')
  @Roles('admin', 'owner')
  terminateContract(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TerminateRoyaltyDto,
  ) {
    return this.royalties.terminateContract(
      user.sub,
      user.organization_id,
      id,
      dto.notes,
    );
  }

  @Post('contracts/:id/statements')
  @Roles('admin', 'owner', 'member')
  createStatement(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateStatementDto,
  ) {
    return this.royalties.createStatement(
      user.sub,
      user.organization_id,
      id,
      dto,
    );
  }

  @Get('contracts/:id/preview')
  @Roles('admin', 'owner', 'member', 'viewer')
  previewTiering(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('units') units = '0',
  ) {
    return this.royalties.previewTiering(
      user.organization_id,
      id,
      parseInt(units, 10),
    );
  }

  @Get('contracts/:id/export')
  @Roles('admin', 'owner', 'member', 'viewer')
  exportStatements(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.royalties.exportStatementsCsv(user.organization_id, id);
  }

  @Post('statements/:id/review')
  @Roles('admin', 'owner')
  reviewStatement(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.royalties.reviewStatement(
      user.sub,
      user.organization_id,
      id,
    );
  }

  @Post('statements/:id/pay')
  @Roles('admin', 'owner')
  payStatement(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.royalties.payStatement(user.sub, user.organization_id, id);
  }

  @Get('events')
  @Roles('admin', 'owner', 'member', 'viewer')
  listEvents(@CurrentUser() user: any, @Query('contractId') contractId?: string) {
    return this.royalties.listEvents(user.organization_id, contractId);
  }
}