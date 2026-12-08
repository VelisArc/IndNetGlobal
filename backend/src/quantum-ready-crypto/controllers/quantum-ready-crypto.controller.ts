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
import { QuantumReadyCryptoService } from '../services/quantum-ready-crypto.service';
import {
  CreateKeyDto,
  UpdateKeyDto,
  ListKeysDto,
  KeyResponseDto,
} from '../dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';

@ApiTags('Quantum Ready Crypto')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/quantum-ready-crypto')
export class QuantumReadyCryptoController {
  constructor(private readonly service: QuantumReadyCryptoService) {}

  @Post('keys')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a quantum-resistant crypto key' })
  @ApiResponse({ status: 201, type: KeyResponseDto })
  async createKey(
    @Req() req: any,
    @Body() dto: CreateKeyDto,
  ): Promise<KeyResponseDto> {
    return this.service.createKey(dto, req.orgId, req.user?.id);
  }

  @Get('keys')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List quantum-resistant crypto keys' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'key_type', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'algorithm', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200 })
  async listKeys(
    @Req() req: any,
    @Query() dto: ListKeysDto,
  ): Promise<any> {
    return this.service.listKeys(dto, req.orgId);
  }

  @Get('keys/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a crypto key by id' })
  @ApiResponse({ status: 200, type: KeyResponseDto })
  async getKey(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<KeyResponseDto> {
    return this.service.getKey(id, req.orgId);
  }

  @Put('keys/:id')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Update a crypto key' })
  @ApiResponse({ status: 200, type: KeyResponseDto })
  async updateKey(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateKeyDto,
  ): Promise<KeyResponseDto> {
    return this.service.updateKey(id, dto, req.orgId);
  }

  @Delete('keys/:id')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a crypto key' })
  async deleteKey(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.service.deleteKey(id, req.orgId);
  }

  @Post('keys/:id/rotate')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Rotate a crypto key' })
  @ApiResponse({ status: 200 })
  async rotateKey(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: any,
  ): Promise<any> {
    return this.service.rotateKey(id, req.orgId, body?.new_key_params);
  }

  @Post('keys/:id/revoke')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Revoke a crypto key' })
  @ApiResponse({ status: 200 })
  async revokeKey(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: any,
  ): Promise<any> {
    return this.service.revokeKey(id, req.orgId, body.reason);
  }

  @Post('keys/:id/operations')
  @Roles('owner', 'admin', 'member')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Record a crypto operation' })
  @ApiResponse({ status: 201 })
  async recordOperation(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: any,
  ): Promise<any> {
    return this.service.recordOperation(
      id,
      req.orgId,
      req.user?.id,
      body.operation_type,
      body.input_data_hash,
      body.output_data_hash,
      body.params,
      body.success,
      body.duration_ms,
      body.error_message,
    );
  }

  @Get('stats')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get quantum crypto statistics' })
  @ApiResponse({ status: 200 })
  async getStats(@Req() req: any): Promise<any> {
    return this.service.getStats(req.orgId);
  }
}
