import { IsBoolean, IsOptional, IsString } from 'class-validator';

export class CloseLockDto {
  @IsString()
  module!: string;

  @IsOptional()
  @IsBoolean()
  locked?: boolean;
}
