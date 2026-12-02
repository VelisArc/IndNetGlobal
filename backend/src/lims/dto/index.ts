import {
  IsArray,
  IsDateString,
  IsDecimal,
  IsEmail,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';

export type SampleStatus = 'received' | 'in_progress' | 'completed' | 'rejected' | 'cancelled';
export type TestStatus = 'pending' | 'in_progress' | 'passed' | 'failed' | 'flagged' | 'cancelled';
export type InstrumentStatus = 'active' | 'maintenance' | 'calibration' | 'out_of_service';
export type QCResult = 'pass' | 'fail' | 'warning';

const SAMPLE_STATUSES: SampleStatus[] = ['received', 'in_progress', 'completed', 'rejected', 'cancelled'];
const TEST_STATUSES: TestStatus[] = ['pending', 'in_progress', 'passed', 'failed', 'flagged', 'cancelled'];
const INSTRUMENT_STATUSES: InstrumentStatus[] = ['active', 'maintenance', 'calibration', 'out_of_service'];
const QC_RESULTS: QCResult[] = ['pass', 'fail', 'warning'];

export class CreateSampleDto {
  @IsString()
  code!: string;

  @IsString()
  title!: string;

  @IsString()
  @IsOptional()
  source?: string;

  @IsString()
  @IsOptional()
  matrix?: string;

  @IsDateString()
  @IsOptional()
  collected_at?: string;

  @IsEnum(SAMPLE_STATUSES)
  @IsOptional()
  status?: SampleStatus;

  @IsEnum(['low', 'normal', 'high', 'urgent'])
  @IsOptional()
  priority?: 'low' | 'normal' | 'high' | 'urgent';

  @IsUUID()
  @IsOptional()
  instrument_id?: string;

  @IsString()
  @IsOptional()
  technician?: string;

  @IsDateString()
  @IsOptional()
  due_date?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class SampleStatusDto {
  @IsEnum(SAMPLE_STATUSES)
  status!: SampleStatus;
}

export class CreateTestDto {
  @IsUUID()
  sample_id!: string;

  @IsString()
  name!: string;

  @IsString()
  @IsOptional()
  method?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  target_value?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  lower_limit?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  upper_limit?: number;

  @IsString()
  @IsOptional()
  units?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  measured_value?: number;

  @IsEnum(TEST_STATUSES)
  @IsOptional()
  status?: TestStatus;

  @IsEnum(QC_RESULTS)
  @IsOptional()
  qc_result?: QCResult;

  @IsString()
  @IsOptional()
  notes?: string;

  @IsString()
  @IsOptional()
  tested_by?: string;
}

export class TestResultDto {
  @IsNumber()
  @Min(0)
  measured_value!: number;

  @IsEnum(QC_RESULTS)
  @IsOptional()
  qc_result?: QCResult;

  @IsString()
  @IsOptional()
  notes?: string;

  @IsString()
  @IsOptional()
  tested_by?: string;
}

export class TestStatusDto {
  @IsEnum(TEST_STATUSES)
  status!: TestStatus;
}

export class CreateInstrumentDto {
  @IsString()
  code!: string;

  @IsString()
  name!: string;

  @IsString()
  @IsOptional()
  manufacturer?: string;

  @IsString()
  @IsOptional()
  model?: string;

  @IsString()
  @IsOptional()
  serial_number?: string;

  @IsEnum(INSTRUMENT_STATUSES)
  @IsOptional()
  status?: InstrumentStatus;

  @IsDateString()
  @IsOptional()
  last_calibrated?: string;

  @IsInt()
  @Min(1)
  @IsOptional()
  calibration_interval_days?: number;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class InstrumentCalibrateDto {
  @IsDateString()
  @IsOptional()
  last_calibrated?: string;

  @IsInt()
  @Min(1)
  @IsOptional()
  calibration_interval_days?: number;
}

export class CreateCertificateDto {
  @IsUUID()
  sample_id!: string;

  @IsString()
  @IsOptional()
  issued_by?: string;

  @IsString()
  @IsOptional()
  summary?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class HealthCheckDto {
  @IsString()
  sample_id!: string;
}
