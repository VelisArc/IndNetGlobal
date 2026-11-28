import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { User } from '../iam/entities/user.entity';
import {
  AccountListQueryDto,
  ContactListQueryDto,
  CreateAccountDto,
  CreateContactDto,
  CreateLeadDto,
  CreateOpportunityDto,
  LeadListQueryDto,
  OpportunityListQueryDto,
  UpdateAccountDto,
  UpdateContactDto,
  UpdateLeadDto,
  UpdateOpportunityDto,
} from './dto/crm.dto';
import { CrmService } from './crm.service';

@ApiTags('crm')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('api/v1/crm')
export class CrmController {
  constructor(private readonly crmService: CrmService) {}

  @Post('leads')
  @ApiOperation({ summary: 'Create a lead in the active organization' })
  createLead(@CurrentUser() user: User, @Body() dto: CreateLeadDto) {
    return this.crmService.createLead(user.organization_id, user.id, dto);
  }

  @Get('leads')
  @ApiOperation({ summary: 'List organization leads' })
  listLeads(@CurrentUser('organization_id') organizationId: string, @Query() query: LeadListQueryDto) {
    return this.crmService.listLeads(organizationId, query);
  }

  @Get('leads/:id')
  @ApiOperation({ summary: 'Get a lead in the active organization' })
  getLead(@CurrentUser('organization_id') organizationId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.crmService.getLead(organizationId, id);
  }

  @Patch('leads/:id')
  @ApiOperation({ summary: 'Update a lead in the active organization' })
  updateLead(
    @CurrentUser('organization_id') organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateLeadDto,
  ) {
    return this.crmService.updateLead(organizationId, id, dto);
  }

  @Post('accounts')
  @ApiOperation({ summary: 'Create an account in the active organization' })
  createAccount(@CurrentUser() user: User, @Body() dto: CreateAccountDto) {
    return this.crmService.createAccount(user.organization_id, user.id, dto);
  }

  @Get('accounts')
  @ApiOperation({ summary: 'List organization accounts' })
  listAccounts(@CurrentUser('organization_id') organizationId: string, @Query() query: AccountListQueryDto) {
    return this.crmService.listAccounts(organizationId, query);
  }

  @Get('accounts/:id')
  @ApiOperation({ summary: 'Get an account in the active organization' })
  getAccount(@CurrentUser('organization_id') organizationId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.crmService.getAccount(organizationId, id);
  }

  @Patch('accounts/:id')
  @ApiOperation({ summary: 'Update an account in the active organization' })
  updateAccount(
    @CurrentUser('organization_id') organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAccountDto,
  ) {
    return this.crmService.updateAccount(organizationId, id, dto);
  }

  @Post('contacts')
  @ApiOperation({ summary: 'Create a contact in the active organization' })
  createContact(@CurrentUser() user: User, @Body() dto: CreateContactDto) {
    return this.crmService.createContact(user.organization_id, user.id, dto);
  }

  @Get('contacts')
  @ApiOperation({ summary: 'List organization contacts' })
  listContacts(@CurrentUser('organization_id') organizationId: string, @Query() query: ContactListQueryDto) {
    return this.crmService.listContacts(organizationId, query);
  }

  @Get('contacts/:id')
  @ApiOperation({ summary: 'Get a contact in the active organization' })
  getContact(@CurrentUser('organization_id') organizationId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.crmService.getContact(organizationId, id);
  }

  @Patch('contacts/:id')
  @ApiOperation({ summary: 'Update a contact in the active organization' })
  updateContact(
    @CurrentUser('organization_id') organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateContactDto,
  ) {
    return this.crmService.updateContact(organizationId, id, dto);
  }

  @Post('opportunities')
  @ApiOperation({ summary: 'Create an opportunity in the active organization' })
  createOpportunity(@CurrentUser() user: User, @Body() dto: CreateOpportunityDto) {
    return this.crmService.createOpportunity(user.organization_id, user.id, dto);
  }

  @Get('opportunities')
  @ApiOperation({ summary: 'List organization opportunities' })
  listOpportunities(
    @CurrentUser('organization_id') organizationId: string,
    @Query() query: OpportunityListQueryDto,
  ) {
    return this.crmService.listOpportunities(organizationId, query);
  }

  @Get('opportunities/:id')
  @ApiOperation({ summary: 'Get an opportunity in the active organization' })
  getOpportunity(
    @CurrentUser('organization_id') organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.crmService.getOpportunity(organizationId, id);
  }

  @Patch('opportunities/:id')
  @ApiOperation({ summary: 'Update an opportunity in the active organization' })
  updateOpportunity(
    @CurrentUser('organization_id') organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateOpportunityDto,
  ) {
    return this.crmService.updateOpportunity(organizationId, id, dto);
  }
}
