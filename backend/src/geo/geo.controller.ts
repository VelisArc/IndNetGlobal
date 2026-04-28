import { Controller, Get, Post, Put, Delete, Param, Body, Query, UseGuards } from '@nestjs/common';
import { GeoService } from './geo.service.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { Roles } from '../common/auth/roles.decorator.js';
import { CreateGeoListingDto, UpdateGeoListingDto } from './dto/geo.dto.js';

@Controller('api/v1/geo')
export class GeoController {
  constructor(private readonly geoService: GeoService) {}

  @Get()
  async getAll(
    @Query('country') country?: string, @Query('state') state?: string,
    @Query('district') district?: string, @Query('city') city?: string,
    @Query('listing_type') listing_type?: string, @Query('usage_type') usage_type?: string,
  ) {
    if (country || state || district || city || listing_type || usage_type) {
      return this.geoService.search({ country, state, district, city, listing_type, usage_type });
    }
    return this.geoService.findAll();
  }

  @Get(':id')
  async getById(@Param('id') id: string) { return this.geoService.findById(id); }

  @Post()
  @UseGuards(JwtAuthGuard)
  async create(@Body() body: CreateGeoListingDto) { return this.geoService.create(body); }

  @Put(':id')
  @UseGuards(JwtAuthGuard)
  async update(@Param('id') id: string, @Body() body: UpdateGeoListingDto) { return this.geoService.update(id, body); }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  async remove(@Param('id') id: string) { return this.geoService.remove(id); }
}
