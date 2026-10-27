import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { mkdirSync } from 'fs';
import { extname, join } from 'path';
import { randomUUID } from 'crypto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import {
  IMAGE_EXTENSIONS,
  removeFileQuietly,
  validateUploadedFile,
} from '../utils/upload-validation.util';
import { FeedbackService } from './feedback.service';
import { Public } from '../auth/decorators/public.decorator';

const uploadDir = join(process.cwd(), 'uploads', 'feedback');
mkdirSync(uploadDir, { recursive: true });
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
  @Public()
  @UseInterceptors(
    FilesInterceptor('images', 3, {
      storage: diskStorage({
        destination: uploadDir,
        filename: (_req, file, cb) =>
          cb(
            null,
            `${randomUUID()}${extname(file.originalname).toLowerCase()}`,
          ),
      }),
      limits: { fileSize: 5 * 1024 * 1024 },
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

  @Get('private/admin/feedback')
  @Roles(...adminRoles)
  list(@Query() query: any) {
    return this.feedback.list(query);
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
}
