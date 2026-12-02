import { IsOptional, IsString } from 'class-validator';

export class CloseSignoffDto {
  @IsString()
  role!: string;

  @IsOptional()
  @IsString()
  notes?: string;
}
