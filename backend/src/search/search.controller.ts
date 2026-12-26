import {
  BadRequestException,
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  ParseUUIDPipe,
  Query,
  Body,
  Req,
  UseGuards,
} from '@nestjs/common';
import { GlobalSearchService } from './global-search.service';
import { SavedSearchService, DiscoveryType } from './saved-search.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { Public } from '../auth/decorators/public.decorator';
import {
  parseBoundedInt,
  requireFields,
  requireString,
} from '../utils/validation.util';

@Controller('api/v1')
@UseGuards(JwtAuthGuard)
export class SearchController {
  constructor(private readonly searchService: GlobalSearchService, private readonly savedSearches: SavedSearchService) {}

  @Get('private/search/saved')
  listSaved(@Req() req: any, @Query('page') page?: string, @Query('limit') limit?: string) {
    return this.savedSearches.listPage(req.user.organization_id, req.user.id,
      parseBoundedInt(page, 1, 1, 100000), parseBoundedInt(limit, 100, 1, 100));
  }

  @Post('private/search/saved')
  async saveSearch(@Req() req: any, @Body() body: { name: string; query: string; types?: DiscoveryType[] }) {
    return this.savedSearches.save(req.user.organization_id, req.user.id, body);
  }

  @Get('private/search/saved/:id')
  getSaved(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.savedSearches.get(req.user.organization_id, req.user.id, id);
  }

  @Patch('private/search/saved/:id/alert')
  setAlert(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: { alert_enabled: boolean }) {
    return this.savedSearches.setAlert(req.user.organization_id, req.user.id, id, body?.alert_enabled);
  }

  @Post('private/search/saved/:id/retry')
  retryAlert(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.savedSearches.retryAlert(req.user.organization_id, req.user.id, id);
  }

  @Delete('private/search/saved/:id')
  async deleteSaved(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.savedSearches.remove(req.user.organization_id, req.user.id, id);
  }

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
        parseBoundedInt(limit, 20, 1, 100),
        req.user.id,
      ),
    };
  }

  @Get('private/search/autocomplete')
  async autocomplete(
    @Req() req: any,
    @Query('prefix') prefix: string,
    @Query('q') q: string,
    @Query('limit') limit: string,
  ) {
    // Accept `prefix` (canonical) and `q` (used by the search UI) so clients
    // never hit a 500 just because they used the shorter parameter name.
    return {
      suggestions: await this.searchService.autocomplete(
        req.user.organization_id,
        prefix ?? q,
        parseBoundedInt(limit, 10, 1, 100),
      ),
    };
  }

  @Public()
  @Get('public/search/autocomplete')
  async publicAutocomplete(
    @Query('prefix') prefix: string,
    @Query('q') q: string,
    @Query('limit') limit: string,
  ) {
    return {
      suggestions: await this.searchService.autocomplete(
        null,
        prefix ?? q ?? '',
        parseBoundedInt(limit, 10, 1, 100),
      ),
    };
  }

  @Get('private/search/synonyms')
  async synonyms(@Query('term') term: string, @Req() req: any) {
    return {
      synonyms: await this.searchService.getSynonyms(
        term,
        req.user.organization_id,
      ),
    };
  }

  @Post('private/search/synonyms')
  @UseGuards(RolesGuard)
  @Roles(
    Role.OWNER,
    Role.WORKSPACE_OWNER,
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.PRODUCT_DESIGNER,
    Role.PLATFORM_ADMIN,
    Role.SUPER_ADMIN,
  )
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
    requireFields(body, ['term', 'synonyms']);
    if (!Array.isArray(body.synonyms)) {
      throw new BadRequestException('synonyms must be an array');
    }
    // Only platform administrators acting via a session or platform-scoped key
    // may publish shared synonyms; workspace keys and tenants stay org-scoped.
    const requestedScope = body.scope || 'org';
    const canPublishShared =
      (!req.apiKeyContext || req.apiKeyContext.key_scope === 'platform') &&
      ['super_admin', 'owner', 'platform_admin'].includes(req.user.role);
    const scope = canPublishShared ? requestedScope : 'org';
    return this.searchService.addSynonym(
      requireString(body.term, 'term', { max: 200 }),
      body.synonyms,
      scope,
      body.industry,
      req.user.organization_id,
    );
  }

  @Get('private/search/popular')
  async popular(@Req() req: any, @Query('limit') limit: string) {
    return {
      searches: await this.searchService.getPopularSearches(
        req.user.organization_id,
        parseBoundedInt(limit, 20, 1, 100),
      ),
    };
  }

  @Get('private/search/zero-results')
  async zeroResults(@Req() req: any, @Query('limit') limit: string) {
    return {
      queries: await this.searchService.getZeroResultQueries(
        req.user.organization_id,
        parseBoundedInt(limit, 20, 1, 100),
      ),
    };
  }

  @Get('private/search/recent')
  async recent(@Req() req: any, @Query('limit') limit: string) {
    return {
      searches: await this.searchService.getRecentSearches(
        req.user.organization_id,
        req.user.id,
        parseBoundedInt(limit, 10, 1, 100),
      ),
    };
  }

  @Public()
  @Get('public/search')
  async publicSearch(@Query('q') query: string, @Query('limit') limit: string) {
    return {
      results: await this.searchService.globalSearch(
        null,
        query,
        ['supplier', 'product'],
        parseBoundedInt(limit, 20, 1, 100),
      ),
    };
  }
}
