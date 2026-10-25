/**
 * Backwards-compatible re-export.
 *
 * Historically this file contained a second copy of the auth DTOs, and that
 * copy drifted from `./index` (for example it still accepted `role` during
 * public registration and allowed `super_admin` in invitations). Keeping two
 * definitions is a privilege-escalation trap, so the canonical classes live in
 * `./index` only. Add new auth DTOs there, never here.
 */
export * from './index';

import { IsOptional, IsString } from 'class-validator';

export class SearchQueryDto {
  @IsOptional()
  @IsString()
  q?: string;

  @IsOptional()
  @IsString()
  page?: string;

  @IsOptional()
  @IsString()
  limit?: string;

  @IsOptional()
  @IsString()
  sort_by?: string;

  @IsOptional()
  @IsString()
  sort_order?: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsString()
  type?: string;

  @IsOptional()
  @IsString()
  min_price?: string;

  @IsOptional()
  @IsString()
  max_price?: string;
}
