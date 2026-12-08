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
import { UniversalProtocolAdaptersService } from '../services/universal-protocol-adapters.service';
import {
  CreateAdapterDto,
  UpdateAdapterDto,
  ListAdaptersDto,
  AdapterResponseDto,
} from '../dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';

@ApiTags('Universal Protocol Adapters')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/universal-protocol-adapters')
export class UniversalProtocolAdaptersController {
  constructor(private readonly service: UniversalProtocolAdaptersService) {}

  @Post('adapters')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a protocol adapter' })
  @ApiResponse({ status: 201, type: AdapterResponseDto })
  async createAdapter(
    @Req() req: any,
    @Body() dto: CreateAdapterDto,
  ): Promise<AdapterResponseDto> {
    return this.service.createAdapter(dto, req.orgId, req.user?.id);
  }

  @Get('adapters')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List protocol adapters' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'protocol_type', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200 })
  async listAdapters(
    @Req() req: any,
    @Query() dto: ListAdaptersDto,
  ): Promise<any> {
    return this.service.listAdapters(dto, req.orgId);
  }

  @Get('adapters/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a protocol adapter by id' })
  @ApiResponse({ status: 200, type: AdapterResponseDto })
  async getAdapter(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<AdapterResponseDto> {
    return this.service.getAdapter(id, req.orgId);
  }

  @Put('adapters/:id')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Update a protocol adapter' })
  @ApiResponse({ status: 200, type: AdapterResponseDto })
  async updateAdapter(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateAdapterDto,
  ): Promise<AdapterResponseDto> {
    return this.service.updateAdapter(id, dto, req.orgId);
  }

  @Delete('adapters/:id')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a protocol adapter' })
  async deleteAdapter(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.service.deleteAdapter(id, req.orgId);
  }

  @Post('adapters/:id/invoke')
  @Roles('owner', 'admin', 'member')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Invoke a protocol adapter' })
  @ApiResponse({ status: 201 })
  async invokeAdapter(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: any,
  ): Promise<any> {
    return this.service.invokeAdapter(
      id,
      req.orgId,
      req.user?.id,
      body.method,
      body.path,
      body.request_body,
      body.request_headers,
    );
  }

  @Get('stats')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get protocol adapter statistics' })
  @ApiResponse({ status: 200 })
  async getStats(@Req() req: any): Promise<any> {
    return this.service.getStats(req.orgId);
  }
}
