import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  Req,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { DataMeshService } from '../services/data-mesh.service';
import {
  CreateDomainDto,
  UpdateDomainDto,
  ListDomainsDto,
  DomainResponseDto,
} from '../dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';

@ApiTags('Data Mesh')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/data-mesh')
export class DataMeshController {
  constructor(private readonly service: DataMeshService) {}

  @Post('domains')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a data domain' })
  @ApiResponse({ status: 201, type: DomainResponseDto })
  async createDomain(
    @Req() req: any,
    @Body() dto: CreateDomainDto,
  ): Promise<DomainResponseDto> {
    return this.service.createDomain(dto, req.orgId, req.user?.id);
  }

  @Get('domains')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List data domains' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'domain_type', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200 })
  async listDomains(
    @Req() req: any,
    @Query() dto: ListDomainsDto,
  ): Promise<any> {
    return this.service.listDomains(dto, req.orgId);
  }

  @Get('domains/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a data domain by id' })
  @ApiResponse({ status: 200, type: DomainResponseDto })
  async getDomain(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<DomainResponseDto> {
    return this.service.getDomain(id, req.orgId);
  }

  @Put('domains/:id')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Update a data domain' })
  @ApiResponse({ status: 200, type: DomainResponseDto })
  async updateDomain(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateDomainDto,
  ): Promise<DomainResponseDto> {
    return this.service.updateDomain(id, dto, req.orgId);
  }

  @Delete('domains/:id')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a data domain' })
  async deleteDomain(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.service.deleteDomain(id, req.orgId);
  }

  @Post('domains/:id/contracts')
  @Roles('owner', 'admin', 'member')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a data contract for a domain' })
  @ApiResponse({ status: 201 })
  async createContract(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: any,
  ): Promise<any> {
    return this.service.createContract(
      id,
      req.orgId,
      body.name,
      body.version,
      body.schema,
      body.sla,
      body.consumers,
      body.quality_rules,
      body.effective_from ? new Date(body.effective_from) : undefined,
      body.effective_to ? new Date(body.effective_to) : undefined,
    );
  }

  @Get('stats')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get data mesh statistics' })
  @ApiResponse({ status: 200 })
  async getStats(@Req() req: any): Promise<any> {
    return this.service.getStats(req.orgId);
  }
}
