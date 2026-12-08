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
import { CarbonCreditTradingService } from '../services/carbon-credit-trading.service';
import {
  CreateProjectDto,
  UpdateProjectDto,
  ListProjectsDto,
  ProjectResponseDto,
} from '../dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';

@ApiTags('Carbon Credit Trading')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/carbon-credit-trading')
export class CarbonCreditTradingController {
  constructor(private readonly service: CarbonCreditTradingService) {}

  @Post('projects')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a carbon project' })
  @ApiResponse({ status: 201, type: ProjectResponseDto })
  async createProject(
    @Req() req: any,
    @Body() dto: CreateProjectDto,
  ): Promise<ProjectResponseDto> {
    return this.service.createProject(dto, req.orgId, req.user?.id);
  }

  @Get('projects')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List carbon projects' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'project_type', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200 })
  async listProjects(
    @Req() req: any,
    @Query() dto: ListProjectsDto,
  ): Promise<any> {
    return this.service.listProjects(dto, req.orgId);
  }

  @Get('projects/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a carbon project by id' })
  @ApiResponse({ status: 200, type: ProjectResponseDto })
  async getProject(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<ProjectResponseDto> {
    return this.service.getProject(id, req.orgId);
  }

  @Put('projects/:id')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Update a carbon project' })
  @ApiResponse({ status: 200, type: ProjectResponseDto })
  async updateProject(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateProjectDto,
  ): Promise<ProjectResponseDto> {
    return this.service.updateProject(id, dto, req.orgId);
  }

  @Delete('projects/:id')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a carbon project' })
  async deleteProject(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.service.deleteProject(id, req.orgId);
  }

  @Post('projects/:id/credits/issue')
  @Roles('owner', 'admin', 'member')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Issue carbon credits' })
  @ApiResponse({ status: 201 })
  async issueCredits(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: any,
  ): Promise<any> {
    return this.service.issueCredits(
      id,
      req.orgId,
      body.quantity,
      body.vintage_year,
      body.serial_number_prefix,
    );
  }

  @Post('projects/:id/credits/retire')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Retire carbon credits' })
  @ApiResponse({ status: 200 })
  async retireCredits(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: any,
  ): Promise<any> {
    return this.service.retireCredits(
      id,
      req.orgId,
      body.quantity,
      req.user?.id,
      body.reason,
    );
  }

  @Get('stats')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get carbon credit statistics' })
  @ApiResponse({ status: 200 })
  async getStats(@Req() req: any): Promise<any> {
    return this.service.getStats(req.orgId);
  }
}
