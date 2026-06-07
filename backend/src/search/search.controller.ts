import {
  Controller,
  Get,
  Post,
  Query,
  Body,
  Req,
  UseGuards,
} from '@nestjs/common';
import { GlobalSearchService } from './global-search.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Public } from '../auth/decorators/public.decorator';

@Controller('api/v1')
@UseGuards(JwtAuthGuard)
export class SearchController {
  constructor(private readonly searchService: GlobalSearchService) {}

  @Get('private/search')
  async search(
    @Req() req: any,
    @Query('q') query: string,
    @Query('types') types: string,
    @Query('limit') limit: string,
  ) {
    const typeList = types
      ? (types.split(',') as ('product' | 'supplier')[])
      : undefined;
    return {
      results: await this.searchService.globalSearch(
        req.user.organization_id,
        query,
        typeList,
        limit ? parseInt(limit, 10) : 20,
      ),
    };
  }

  @Get('private/search/autocomplete')
  async autocomplete(
    @Req() req: any,
    @Query('prefix') prefix: string,
    @Query('limit') limit: string,
  ) {
    return {
      suggestions: await this.searchService.autocomplete(
        req.user.organization_id,
        prefix,
        limit ? parseInt(limit, 10) : 10,
      ),
    };
  }

  @Get('private/search/synonyms')
  async synonyms(@Query('term') term: string) {
    return { synonyms: await this.searchService.getSynonyms(term) };
  }

  @Post('private/search/synonyms')
  async addSynonym(
    @Body()
    body: {
      term: string;
      synonyms: string[];
      scope?: 'global' | 'industry' | 'org';
      industry?: string;
    },
    @Req() req: any,
  ) {
    return this.searchService.addSynonym(
      body.term,
      body.synonyms,
      body.scope || 'org',
      body.industry,
      req.user.organization_id,
    );
  }

  @Get('private/search/popular')
  async popular(@Req() req: any, @Query('limit') limit: string) {
    return {
      searches: await this.searchService.getPopularSearches(
        req.user.organization_id,
        limit ? parseInt(limit, 10) : 20,
      ),
    };
  }

  @Get('private/search/zero-results')
  async zeroResults(@Req() req: any, @Query('limit') limit: string) {
    return {
      queries: await this.searchService.getZeroResultQueries(
        req.user.organization_id,
        limit ? parseInt(limit, 10) : 20,
      ),
    };
  }

  @Get('private/search/recent')
  async recent(@Req() req: any, @Query('limit') limit: string) {
    return {
      searches: await this.searchService.getRecentSearches(
        req.user.organization_id,
        req.user.id,
        limit ? parseInt(limit, 10) : 10,
      ),
    };
  }

  @Public()
  @Get('public/search')
  async publicSearch(@Query('q') query: string, @Query('limit') limit: string) {
    return {
      results: await this.searchService.globalSearch(
        'public',
        query,
        ['supplier', 'product'],
        limit ? parseInt(limit, 10) : 20,
      ),
    };
  }
}
