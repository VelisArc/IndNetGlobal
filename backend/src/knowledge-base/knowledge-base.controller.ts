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
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { KnowledgeBaseService } from './knowledge-base.service';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.PRODUCT_DESIGNER,
  Role.VIEWER,
];

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
];

@Controller('api/v1/private/knowledge-base')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class KnowledgeBaseController {
  constructor(private readonly service: KnowledgeBaseService) {}

  @Get('categories')
  @Roles(...READ_ROLES)
  listCategories(@Req() req: any) {
    return this.service.listCategories(req.user.organization_id);
  }

  @Post('categories')
  @Roles(...WRITE_ROLES)
  createCategory(@Req() req: any, @Body() body: any) {
    return this.service.createCategory(req.user, body);
  }

  @Get('articles')
  @Roles(...READ_ROLES)
  listArticles(
    @Req() req: any,
    @Query('category_id') categoryId?: string,
    @Query('status') status?: string,
    @Query('visibility') visibility?: string,
    @Query('limit') limit?: string,
  ) {
    return this.service.listArticles(
      req.user.organization_id,
      categoryId,
      status,
      visibility,
      limit ? Number(limit) : 20,
    );
  }

  @Post('articles')
  @Roles(...WRITE_ROLES)
  createArticle(@Req() req: any, @Body() body: any) {
    return this.service.createArticle(req.user, body);
  }

  @Get('articles/:id')
  @Roles(...READ_ROLES)
  getArticle(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getArticle(req.user.organization_id, id);
  }

  @Patch('articles/:id')
  @Roles(...WRITE_ROLES)
  updateArticle(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.updateArticle(req.user.organization_id, id, body);
  }

  @Delete('articles/:id')
  @Roles(...WRITE_ROLES)
  deleteArticle(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.deleteArticle(req.user.organization_id, id);
  }

  @Get('stats')
  @Roles(...READ_ROLES)
  getStats(@Req() req: any) {
    return this.service.getStats(req.user.organization_id);
  }

  @Get('search')
  @Roles(...READ_ROLES)
  search(
    @Req() req: any,
    @Query('q') q?: string,
    @Query('limit') limit?: string,
  ) {
    return this.service.search(req.user.organization_id, q || '', limit ? Number(limit) : 20);
  }
}
