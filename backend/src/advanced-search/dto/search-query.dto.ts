import {
  IsString,
  IsOptional,
  IsEnum,
  IsObject,
  IsArray,
  IsNumber,
  IsBoolean,
  IsUUID,
  ValidateNested,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SearchQueryType } from '../entities/search-query.entity';

export class SearchFilterDto {
  @ApiProperty()
  @IsString()
  field: string;

  @ApiProperty({ enum: ['eq', 'ne', 'gt', 'gte', 'lt', 'lte', 'in', 'nin', 'contains', 'startsWith', 'endsWith', 'exists', 'range', 'geoDistance'] })
  @IsString()
  operator: string;

  @ApiProperty()
  value: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  boost?: string;
}

export class SearchFacetDto {
  @ApiProperty()
  @IsString()
  field: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(1000)
  size?: number = 10;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortBy?: 'count' | 'value' = 'count';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortOrder?: 'asc' | 'desc' = 'desc';

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  filter?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  subFacets?: Record<string, any>;
}

export class SearchSortDto {
  @ApiProperty()
  @IsString()
  field: string;

  @ApiProperty({ enum: ['asc', 'desc'] })
  @IsString()
  order: 'asc' | 'desc';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  mode?: 'min' | 'max' | 'avg' | 'sum';
}

export class SearchHighlightDto {
  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  fields: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  preTag?: string = '<mark>';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  postTag?: string = '</mark>';

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  fragmentSize?: number = 150;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  numberOfFragments?: number = 3;
}

export class SearchRequestDto {
  @ApiProperty()
  @IsString()
  q: string;

  @ApiPropertyOptional({ enum: SearchQueryType })
  @IsOptional()
  @IsEnum(SearchQueryType)
  type?: SearchQueryType = SearchQueryType.KEYWORD;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  indexId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SearchFilterDto)
  filters?: SearchFilterDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SearchFacetDto)
  facets?: SearchFacetDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SearchSortDto)
  sort?: SearchSortDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => SearchHighlightDto)
  highlight?: SearchHighlightDto;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  searchableAttributes?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  searchFields?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  attributesToHighlight?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  attributesToRetrieve?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsNumber({}, { each: true })
  vector?: number[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  context?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  trackScores?: boolean = false;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  explain?: boolean = false;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  useCache?: boolean = true;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  typoTolerance?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(5000)
  timeoutMs?: number = 5000;
}

export class AutocompleteRequestDto {
  @ApiProperty()
  @IsString()
  q: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  indexId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(20)
  limit?: number = 10;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  types?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  filters?: Record<string, any>;
}

export class SimilarRequestDto {
  @ApiProperty()
  @IsUUID()
  documentId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  indexId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(50)
  limit?: number = 10;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(1)
  minScore?: number = 0.5;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  fields?: string[];
}

export class GeoSearchRequestDto {
  @ApiProperty()
  @IsString()
  q: string;

  @ApiProperty()
  @IsObject()
  @ValidateNested()
  @Type(() => Object)
  location: {
    lat: number;
    lon: number;
  };

  @ApiProperty()
  @IsString()
  distance: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  indexId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SearchFilterDto)
  filters?: SearchFilterDto[];
}

export class SearchSuggestionRequestDto {
  @ApiProperty()
  @IsString()
  q: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  indexId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(20)
  limit?: number = 10;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  types?: string[];
}

export class MultiSearchRequestDto {
  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SearchRequestDto)
  searches: SearchRequestDto[];
}
