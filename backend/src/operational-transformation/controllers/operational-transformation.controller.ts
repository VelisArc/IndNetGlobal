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
import { OperationalTransformationService } from '../services/operational-transformation.service';
import {
  CreateDocumentDto,
  UpdateDocumentDto,
  ListDocumentsDto,
  DocumentResponseDto,
} from '../dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';

@ApiTags('Operational Transformation')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/operational-transformation')
export class OperationalTransformationController {
  constructor(private readonly service: OperationalTransformationService) {}

  @Post('documents')
  @Roles('owner', 'admin', 'member')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create an OT document' })
  @ApiResponse({ status: 201, type: DocumentResponseDto })
  async createDocument(
    @Req() req: any,
    @Body() dto: CreateDocumentDto,
  ): Promise<DocumentResponseDto> {
    return this.service.createDocument(dto, req.orgId, req.user?.id);
  }

  @Get('documents')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List OT documents' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'document_type', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200 })
  async listDocuments(
    @Req() req: any,
    @Query() dto: ListDocumentsDto,
  ): Promise<any> {
    return this.service.listDocuments(dto, req.orgId);
  }

  @Get('documents/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get an OT document by id' })
  @ApiResponse({ status: 200, type: DocumentResponseDto })
  async getDocument(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<DocumentResponseDto> {
    return this.service.getDocument(id, req.orgId);
  }

  @Put('documents/:id')
  @Roles('owner', 'admin', 'member')
  @ApiOperation({ summary: 'Update an OT document' })
  @ApiResponse({ status: 200, type: DocumentResponseDto })
  async updateDocument(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateDocumentDto,
  ): Promise<DocumentResponseDto> {
    return this.service.updateDocument(id, dto, req.orgId);
  }

  @Delete('documents/:id')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an OT document' })
  async deleteDocument(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.service.deleteDocument(id, req.orgId);
  }

  @Post('documents/:id/operations')
  @Roles('owner', 'admin', 'member')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Apply an operational transformation' })
  @ApiResponse({ status: 201 })
  async applyOperation(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: any,
  ): Promise<any> {
    return this.service.applyOperation(
      id,
      req.orgId,
      req.user?.id,
      body.operations,
      body.base_revision,
    );
  }

  @Get('documents/:id/history')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get document operation history' })
  @ApiResponse({ status: 200 })
  async getDocumentHistory(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<any> {
    return this.service.getDocumentHistory(id, req.orgId);
  }

  @Get('stats')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get OT statistics' })
  @ApiResponse({ status: 200 })
  async getStats(@Req() req: any): Promise<any> {
    return this.service.getStats(req.orgId);
  }
}
