import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { StorageService } from './storage.service';
import { parsePagination } from '../utils/validation.util';

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
];

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.VIEWER,
];

@Controller('api/v1/private/storage')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class StorageController {
  constructor(private readonly storageService: StorageService) {}

  @Get('buckets')
  @Roles(...READ_ROLES)
  listBuckets(@Req() req: any) {
    return this.storageService.listBuckets(req.user.organization_id);
  }

  @Post('buckets')
  @Roles(...WRITE_ROLES)
  createBucket(@Req() req: any, @Body() body: any) {
    return this.storageService.createBucket(req.user.organization_id, req.user.id, body);
  }

  @Get('buckets/:id')
  @Roles(...READ_ROLES)
  getBucket(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.storageService.getBucket(req.user.organization_id, id);
  }

  @Patch('buckets/:id')
  @Roles(...WRITE_ROLES)
  updateBucket(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.storageService.updateBucket(req.user.organization_id, id, req.user.id, body);
  }

  @Delete('buckets/:id')
  @Roles(...WRITE_ROLES)
  deleteBucket(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.storageService.deleteBucket(req.user.organization_id, id, req.user.id);
  }

  @Get('buckets/default')
  @Roles(...READ_ROLES)
  getDefaultBucket(@Req() req: any) {
    return this.storageService.getDefaultBucket(req.user.organization_id);
  }

  @Post('objects/upload')
  @Roles(...WRITE_ROLES)
  @UseInterceptors(FileInterceptor('file'))
  async uploadObject(
    @Req() req: any,
    @UploadedFile() file: Express.Multer.File,
    @Body() body: { bucket_id?: string; storage_key?: string; metadata?: string; is_public?: string; expires_at?: string },
  ) {
    const bucketId = body.bucket_id || (await this.storageService.getDefaultBucket(req.user.organization_id))?.id;
    if (!bucketId) throw new Error('No bucket specified and no default bucket found');

    const stream = require('fs').createReadStream(file.path);
    return this.storageService.uploadObject({
      organization_id: req.user.organization_id,
      bucket_id: bucketId,
      storage_key: body.storage_key || `uploads/${Date.now()}_${file.originalname}`,
      original_filename: file.originalname,
      mime_type: file.mimetype,
      size: file.size,
      stream,
      uploaded_by: req.user.id,
      metadata: body.metadata ? JSON.parse(body.metadata) : {},
      is_public: body.is_public === 'true',
      expires_at: body.expires_at ? new Date(body.expires_at) : undefined,
    });
  }

  @Get('objects')
  @Roles(...READ_ROLES)
  listObjects(
    @Req() req: any,
    @Query('bucket_id') bucketId?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const pagination = parsePagination({ page, limit }, { defaultLimit: 20, maxLimit: 100 });
    return this.storageService.listObjects(req.user.organization_id, bucketId, {
      page: pagination.page,
      limit: pagination.limit,
    });
  }

  @Get('objects/:id')
  @Roles(...READ_ROLES)
  getObject(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.storageService.getObject(req.user.organization_id, id);
  }

  @Get('objects/:id/stream')
  @Roles(...READ_ROLES)
  async streamObject(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Query('expires') expires?: string) {
    const result = await this.storageService.getObjectStream(req.user.organization_id, id);
    return { stream: result.stream, object: result.object };
  }

  @Get('objects/:id/url')
  @Roles(...READ_ROLES)
  getPresignedUrl(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('operation') operation: 'get' | 'put' = 'get',
    @Query('expires') expiresInSeconds?: string,
  ) {
    return this.storageService.getPresignedUrl(req.user.organization_id, id, operation, Number(expiresInSeconds) || 3600);
  }

  @Delete('objects/:id')
  @Roles(...WRITE_ROLES)
  deleteObject(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.storageService.deleteObject(req.user.organization_id, id, req.user.id);
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.storageService.getStorageSummary(req.user.organization_id);
  }
}
