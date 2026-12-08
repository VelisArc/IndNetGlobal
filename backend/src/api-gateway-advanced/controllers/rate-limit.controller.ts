import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RateLimitService } from '../services/rate-limit.service';
import { RateLimit, RateLimitScope } from '../entities/rate-limit.entity';

@ApiTags('api-gateway-advanced')
@Controller('api/v1/gateway')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
export class RateLimitController {
  constructor(private readonly service: RateLimitService) {}

  @Post('rate-limits')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create rate limit policy' })
  async createRateLimit(
    @Request() req,
    @Body() data: Partial<RateLimit>,
  ) {
    return this.service.createRateLimit(req.user.organizationId, data);
  }

  @Get('rate-limits')
  @ApiOperation({ summary: 'List rate limit policies' })
  async getRateLimits(
    @Request() req,
    @Query('service') service?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '50',
  ) {
    return this.service.getRateLimits(
      req.user.organizationId,
      service,
      parseInt(page, 10),
      parseInt(limit, 10),
    );
  }

  @Get('rate-limits/:id')
  @ApiOperation({ summary: 'Get rate limit policy by ID' })
  async getRateLimit(@Request() req, @Param('id') id: string) {
    return this.service.getRateLimits(req.user.organizationId).then(r => r.data.find(item => item.id === id));
  }

  @Put('rate-limits/:id')
  @ApiOperation({ summary: 'Update rate limit policy' })
  async updateRateLimit(
    @Request() req,
    @Param('id') id: string,
    @Body() data: Partial<RateLimit>,
  ) {
    return this.service.updateRateLimit(req.user.organizationId, id, data);
  }

  @Delete('rate-limits/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete rate limit policy' })
  async deleteRateLimit(@Request() req, @Param('id') id: string) {
    return this.service.deleteRateLimit(req.user.organizationId, id);
  }
}