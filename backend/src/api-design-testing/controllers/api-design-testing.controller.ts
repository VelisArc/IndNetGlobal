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
import { ApiDesignTestingService } from '../services/api-design-testing.service';
import {
  CreateSuiteDto,
  UpdateSuiteDto,
  ListSuitesDto,
  SuiteResponseDto,
} from '../dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';

@ApiTags('API Design Testing')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/api-design-testing')
export class ApiDesignTestingController {
  constructor(private readonly service: ApiDesignTestingService) {}

  @Post('suites')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create an API test suite' })
  @ApiResponse({ status: 201, type: SuiteResponseDto })
  async createSuite(
    @Req() req: any,
    @Body() dto: CreateSuiteDto,
  ): Promise<SuiteResponseDto> {
    return this.service.createSuite(dto, req.orgId, req.user?.id);
  }

  @Get('suites')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List API test suites' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'suite_type', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200 })
  async listSuites(
    @Req() req: any,
    @Query() dto: ListSuitesDto,
  ): Promise<any> {
    return this.service.listSuites(dto, req.orgId);
  }

  @Get('suites/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get an API test suite by id' })
  @ApiResponse({ status: 200, type: SuiteResponseDto })
  async getSuite(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<SuiteResponseDto> {
    return this.service.getSuite(id, req.orgId);
  }

  @Put('suites/:id')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Update an API test suite' })
  @ApiResponse({ status: 200, type: SuiteResponseDto })
  async updateSuite(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateSuiteDto,
  ): Promise<SuiteResponseDto> {
    return this.service.updateSuite(id, dto, req.orgId);
  }

  @Delete('suites/:id')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an API test suite' })
  async deleteSuite(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.service.deleteSuite(id, req.orgId);
  }

  @Post('suites/:id/run')
  @Roles('owner', 'admin', 'member')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Run an API test suite' })
  @ApiResponse({ status: 201 })
  async runSuite(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<any> {
    return this.service.runSuite(id, req.orgId, req.user?.id);
  }

  @Get('stats')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get API testing statistics' })
  @ApiResponse({ status: 200 })
  async getStats(@Req() req: any): Promise<any> {
    return this.service.getStats(req.orgId);
  }
}
