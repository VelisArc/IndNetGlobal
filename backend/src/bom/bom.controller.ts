import { Controller, Get, Post, Put, Delete, Param, Body, Query, UseGuards, ForbiddenException } from '@nestjs/common';
import { BomService } from './bom.service.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { CurrentUser } from '../common/auth/current-user.decorator.js';
import type { AuthUser } from '../common/auth/auth-user.interface.js';
import { CreateBomItemDto, UpdateBomItemDto } from './dto/bom.dto.js';

@Controller('api/v1/bom')
@UseGuards(JwtAuthGuard)
export class BomController {
  constructor(private readonly bomService: BomService) {}

  @Get()
  async getAll(@CurrentUser() user: AuthUser, @Query('project') project?: string) {
    if (project) return this.bomService.findByProject(project);
    return this.bomService.findByOrg(user.organizationId || '');
  }

  @Get(':id')
  async getById(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const item = await this.bomService.findById(id);
    if (!item || item.org_id !== user.organizationId) {
      throw new ForbiddenException('You cannot access this BOM item');
    }
    return item;
  }

  @Post()
  async create(@CurrentUser() user: AuthUser, @Body() body: CreateBomItemDto) {
    return this.bomService.create({ ...body, org_id: user.organizationId });
  }

  @Put(':id')
  async update(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: UpdateBomItemDto) {
    const item = await this.bomService.findById(id);
    if (!item || item.org_id !== user.organizationId) {
      throw new ForbiddenException('You cannot update this BOM item');
    }
    return this.bomService.update(id, body);
  }

  @Delete(':id')
  async remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const item = await this.bomService.findById(id);
    if (!item || item.org_id !== user.organizationId) {
      throw new ForbiddenException('You cannot delete this BOM item');
    }
    return this.bomService.remove(id);
  }
}
