import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsNumber,
  IsBoolean,
  IsEnum,
  Max,
  Min,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export enum CircuitBreakerState {
  CLOSED = 'closed',
  OPEN = 'open',
  HALF_OPEN = 'half_open',
}

export enum FailureThresholdType {
  COUNT = 'count',
  PERCENTAGE = 'percentage',
}

export class CircuitBreakerConfigDto {
  @ApiProperty({ example: 'payment-service-cb' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty({ example: 'Circuit breaker for payment service' })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiProperty({ example: 5, description: 'Number of failures to trigger open state' })
  @IsNumber()
  @Min(1)
  @Max(100)
  failureThreshold: number;

  @ApiProperty({ example: 60, description: 'Timeout in seconds' })
  @IsNumber()
  @Min(1)
  @Max(3600)
  timeoutSeconds: number;

  @ApiProperty({ example: 30, description: 'Reset timeout in seconds for half-open state' })
  @IsNumber()
  @Min(1)
  @Max(3600)
  resetTimeoutSeconds: number;

  @ApiProperty({ example: true })
  @IsBoolean()
  @IsOptional()
  enabled?: boolean;

  @ApiProperty({ enum: FailureThresholdType, example: FailureThresholdType.COUNT })
  @IsEnum(FailureThresholdType)
  @IsOptional()
  thresholdType?: FailureThresholdType;

  @ApiProperty({ example: 50, description: 'Percentage of requests that can fail' })
  @IsNumber()
  @Min(1)
  @Max(100)
  @IsOptional()
  failurePercentage?: number;

  @ApiProperty({ example: ['POST', 'PUT'] })
  @IsOptional()
  methods?: string[];

  @ApiProperty({ example: ['/api/v1/payments/**'] })
  @IsOptional()
  paths?: string[];

  @ApiProperty({ example: 'POST' })
  @IsOptional()
  fallbackMethod?: string;
}

export class CircuitBreakerStatusDto {
  @ApiProperty({ example: 'payment-service-cb' })
  @IsString()
  name: string;

  @ApiProperty({ enum: CircuitBreakerState })
  state: CircuitBreakerState;

  @ApiProperty({ example: 3 })
  failure_count: number;

  @ApiProperty({ example: 10 })
  total_requests: number;

  @ApiProperty({ example: 0.3 })
  failure_rate: number;

  @ApiProperty({ example: '2024-01-15T10:00:00Z' })
  last_failure_at: string | null;

  @ApiProperty({ example: '2024-01-15T10:05:00Z' })
  opened_at: string | null;

  @ApiProperty({ example: '2024-01-15T10:06:00Z' })
  last_half_open_attempt: string | null;
}

export class CircuitBreakerEventDto {
  @ApiProperty({ example: 'payment-service-cb' })
  @IsString()
  name: string;

  @ApiProperty({ example: 'failure' })
  event_type: 'failure' | 'success' | 'reset' | 'half_open_attempt';

  @ApiProperty({ example: 'Connection timeout' })
  message: string;

  @ApiProperty({ example: 500 })
  status_code?: number;

  @ApiProperty({ example: '/api/v1/payments/process' })
  path?: string;

  @ApiProperty({ example: 'POST' })
  method?: string;
}