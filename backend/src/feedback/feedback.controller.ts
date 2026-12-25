import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { diskStorage } from 'multer';
import { mkdirSync } from 'fs';
import { extname, resolve } from 'path';
import { randomUUID } from 'crypto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import {
  attachmentContentDisposition,
  IMAGE_EXTENSIONS,
  removeFileQuietly,
  validateUploadedFile,
} from '../utils/upload-validation.util';
import { FeedbackService } from './feedback.service';
import { OptionalAuth } from '../auth/decorators/public.decorator';
import { appConfig } from '../config/app.config';

const uploadDir = resolve(appConfig.uploadDir, 'feedback');
const adminRoles = [
  'owner',
  'super_admin',
  'platform_admin',
  'platform_operations',
  'platform_support',
];

@Controller('api/v1')
@UseGuards(JwtAuthGuard, RolesGuard)
export class FeedbackController {
  constructor(private readonly feedback: FeedbackService) {}

  @Post('private/feedback')
  @OptionalAuth()
  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  @UseInterceptors(
    FilesInterceptor('images', 3, {
      storage: diskStorage({
        destination: (_req, _file, cb) => {
          try {
            mkdirSync(uploadDir, { recursive: true, mode: 0o700 });
            cb(null, uploadDir);
          } catch (error) {
            cb(error as Error, uploadDir);
          }
        },
        filename: (_req, file, cb) =>
          cb(
            null,
            `${randomUUID()}${extname(file.originalname).toLowerCase()}`,
          ),
      }),
      limits: { fileSize: 5 * 1024 * 1024, fields: 8, fieldSize: 24_000, parts: 12 },
    }),
  )
  async create(
    @Req() req: any,
    @Body() body: any,
    @UploadedFiles() files: Express.Multer.File[] = [],
  ) {
    if (files.length > 3)
      throw new BadRequestException('You can attach up to 3 images');
    try {
      for (const file of files)
        await validateUploadedFile(file, {
          allowedExtensions: IMAGE_EXTENSIONS,
          maxBytes: 5 * 1024 * 1024,
        });
      return await this.feedback.create(req.user, body, files);
    } catch (error) {
      await Promise.all(files.map((file) => removeFileQuietly(file.path)));
      throw error;
    }
  }

  @Get('private/feedback/mine')
  mine(@Req() req: any, @Query() query: any) {
    return this.feedback.mine(req.user, query);
  }

  @Get('private/feedback/mine/:id')
  mineDetail(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.feedback.mineDetail(req.user, id);
  }

  @Get('private/admin/feedback')
  @Roles(...adminRoles)
  list(@Query() query: any) {
    return this.feedback.list(query);
  }

  @Get('private/admin/feedback/:id/attachments/:index')
  @Roles(...adminRoles)
  async attachment(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('index', ParseIntPipe) index: number,
    @Res() res: Response,
  ) {
    const name = await this.feedback.getAttachmentName(id, index);
    res.set({
      'Cache-Control': 'private, no-store',
      'Content-Disposition': attachmentContentDisposition(name),
      'X-Content-Type-Options': 'nosniff',
    });
    return new Promise<void>((complete, reject) => {
      res.sendFile(name, { root: uploadDir, cacheControl: false, dotfiles: 'deny' }, (error) => {
        if (!error || res.headersSent) return complete();
        if ('status' in error && error.status === 404)
          return reject(new NotFoundException('Attachment not found'));
        reject(error);
      });
    });
  }

  @Patch('private/admin/feedback/:id')
  @Roles(...adminRoles)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.feedback.update(id, body, req.user.id);
  }

  @Get('private/admin/feedback/:id/history')
  @Roles(...adminRoles)
  history(@Param('id', ParseUUIDPipe) id: string) {
    return this.feedback.history(id);
  }

  @Post('private/admin/feedback/:id/replies')
  @Roles(...adminRoles)
  reply(@Param('id', ParseUUIDPipe) id: string, @Body() body: any, @Req() req: any) {
    return this.feedback.reply(id, req.user.id, body);
  }
}
