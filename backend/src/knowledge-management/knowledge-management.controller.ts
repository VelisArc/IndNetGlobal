import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { User } from '../iam/entities/user.entity';
import {
  CreateArticleDto,
  CreateCategoryDto,
  KnowledgeListQueryDto,
  UpdateArticleDto,
  UpdateCategoryDto,
} from './dto/knowledge-management.dto';
import { KnowledgeManagementService } from './knowledge-management.service';

@ApiTags('knowledge-management')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('api/v1/knowledge-management')
export class KnowledgeManagementController {
  constructor(private readonly knowledgeManagementService: KnowledgeManagementService) {}

  @Get('categories')
  @ApiOperation({ summary: 'List active knowledge categories' })
  listCategories(@CurrentUser('organization_id') organizationId: string) {
    return this.knowledgeManagementService.listCategories(organizationId);
  }

  @Post('categories')
  @ApiOperation({ summary: 'Create a knowledge category' })
  createCategory(@CurrentUser() user: User, @Body() dto: CreateCategoryDto) {
    return this.knowledgeManagementService.createCategory(user.organization_id, user.id, dto);
  }

  @Patch('categories/:id')
  @ApiOperation({ summary: 'Update or deactivate a knowledge category' })
  updateCategory(
    @CurrentUser('organization_id') organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCategoryDto,
  ) {
    return this.knowledgeManagementService.updateCategory(organizationId, id, dto);
  }

  @Get('articles')
  @ApiOperation({ summary: 'Search knowledge articles visible to the current user' })
  listArticles(@CurrentUser() user: User, @Query() query: KnowledgeListQueryDto) {
    return this.knowledgeManagementService.listArticles(user.organization_id, user, query);
  }

  @Post('articles')
  @ApiOperation({ summary: 'Create a draft knowledge article' })
  createArticle(@CurrentUser() user: User, @Body() dto: CreateArticleDto) {
    return this.knowledgeManagementService.createArticle(user.organization_id, user.id, dto);
  }

  @Get('articles/:id')
  @ApiOperation({ summary: 'Read a knowledge article' })
  getArticle(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.knowledgeManagementService.getArticle(user.organization_id, id, user);
  }

  @Patch('articles/:id')
  @ApiOperation({ summary: 'Revise a knowledge article and preserve its prior version' })
  updateArticle(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateArticleDto,
  ) {
    return this.knowledgeManagementService.updateArticle(user.organization_id, id, user, dto);
  }

  @Get('articles/:id/versions')
  @ApiOperation({ summary: 'List previous versions of a knowledge article' })
  getArticleVersions(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.knowledgeManagementService.getArticleVersions(user.organization_id, id, user);
  }

  @Post('articles/:id/submit-review')
  @ApiOperation({ summary: 'Submit a draft article for review' })
  submitForReview(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.knowledgeManagementService.submitForReview(user.organization_id, id, user);
  }

  @Post('articles/:id/approve')
  @ApiOperation({ summary: 'Approve an article for publication' })
  approveArticle(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.knowledgeManagementService.approveArticle(user.organization_id, id, user);
  }

  @Post('articles/:id/publish')
  @ApiOperation({ summary: 'Publish an approved article' })
  publishArticle(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.knowledgeManagementService.publishArticle(user.organization_id, id, user);
  }

  @Post('articles/:id/archive')
  @ApiOperation({ summary: 'Archive a published article' })
  archiveArticle(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.knowledgeManagementService.archiveArticle(user.organization_id, id, user);
  }
}
