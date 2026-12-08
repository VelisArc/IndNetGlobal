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
import { BlockchainTokenizationService } from '../services/blockchain-tokenization.service';
import {
  CreateTokenDto,
  UpdateTokenDto,
  ListTokensDto,
  TokenResponseDto,
} from '../dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';

@ApiTags('Blockchain Tokenization')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/blockchain-tokenization')
export class BlockchainTokenizationController {
  constructor(private readonly service: BlockchainTokenizationService) {}

  @Post('tokens')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a blockchain token' })
  @ApiResponse({ status: 201, type: TokenResponseDto })
  async createToken(
    @Req() req: any,
    @Body() dto: CreateTokenDto,
  ): Promise<TokenResponseDto> {
    return this.service.createToken(dto, req.orgId, req.user?.id);
  }

  @Get('tokens')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List blockchain tokens' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'token_type', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200 })
  async listTokens(
    @Req() req: any,
    @Query() dto: ListTokensDto,
  ): Promise<any> {
    return this.service.listTokens(dto, req.orgId);
  }

  @Get('tokens/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a token by id' })
  @ApiResponse({ status: 200, type: TokenResponseDto })
  async getToken(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<TokenResponseDto> {
    return this.service.getToken(id, req.orgId);
  }

  @Put('tokens/:id')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Update a token' })
  @ApiResponse({ status: 200, type: TokenResponseDto })
  async updateToken(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateTokenDto,
  ): Promise<TokenResponseDto> {
    return this.service.updateToken(id, dto, req.orgId);
  }

  @Delete('tokens/:id')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a token' })
  async deleteToken(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.service.deleteToken(id, req.orgId);
  }

  @Post('tokens/:id/transfers')
  @Roles('owner', 'admin', 'member')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Record a token transfer' })
  @ApiResponse({ status: 201 })
  async recordTransfer(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: any,
  ): Promise<any> {
    return this.service.recordTransfer(
      req.orgId,
      id,
      body.from_address,
      body.to_address,
      body.amount,
      body.transaction_hash,
      body.block_number,
      body.transfer_type,
      body.metadata,
    );
  }

  @Get('stats')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get tokenization statistics' })
  @ApiResponse({ status: 200 })
  async getStats(@Req() req: any): Promise<any> {
    return this.service.getStats(req.orgId);
  }
}
