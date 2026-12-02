import { IsDateString, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class CreateClosePeriodDto {
  @IsInt()
  @Min(2000)
  @Max(2100)
  fiscalYear!: number;

  @IsString()
  period!: string; // YYYY-MM

  @IsDateString()
  startDate!: string;

  @IsDateString()
  endDate!: string;

  @IsOptional()
  @IsString()
  status?: 'open' | 'closing' | 'closed' | 'locked';
}
