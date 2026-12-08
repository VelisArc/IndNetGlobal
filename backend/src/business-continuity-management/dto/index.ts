import {
  IsArray, IsDateString, IsEnum, IsInt, IsObject, IsOptional, IsString, IsUUID, Min, Max, IsNumber,
} from 'class-validator';
import { Type } from 'class-transformer';
import { BcmPlanStatus } from '../entities/bcm-plan.entity';
import { BcmCriticality } from '../entities/bcm-impact-analysis.entity';
import { BcmExerciseStatus, BcmExerciseType } from '../entities/bcm-exercise.entity';
import { BcmIncidentSeverity, BcmIncidentStatus } from '../entities/bcm-incident.entity';

export class CreateBcmPlanDto {
  @IsString() name: string;
  @IsOptional() @IsString() scope?: string;
  @IsOptional() @IsString() owner?: string;
  @IsOptional() @IsString() department?: string;
}

export class UpdateBcmPlanDto {
  @IsOptional() @IsString() name?: string;
  @IsOptional() @IsString() scope?: string;
  @IsOptional() @IsString() owner?: string;
  @IsOptional() @IsString() department?: string;
  @IsOptional() @IsEnum(BcmPlanStatus) status?: BcmPlanStatus;
}

export class ListBcmPlansDto {
  @IsOptional() @IsString() search?: string;
  @IsOptional() @IsEnum(BcmPlanStatus) status?: BcmPlanStatus;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit?: number;
}

export class TransitionPlanDto {
  @IsEnum(BcmPlanStatus) status: BcmPlanStatus;
}

export class CreateBiaDto {
  @IsString() processName: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsEnum(BcmCriticality) criticality?: BcmCriticality;
  @IsOptional() @IsObject() impactScores?: Record<string, number>;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) rtoHours?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) rpoHours?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) maxTolerableDowntimeHours?: number;
  @IsOptional() @IsArray() dependencies?: string[];
  @IsOptional() @IsArray() recoveryStrategies?: string[];
  @IsOptional() @IsString() owner?: string;
}

export class UpdateBiaDto {
  @IsOptional() @IsString() processName?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsEnum(BcmCriticality) criticality?: BcmCriticality;
  @IsOptional() @IsObject() impactScores?: Record<string, number>;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) rtoHours?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) rpoHours?: number;
  @IsOptional() @IsArray() dependencies?: string[];
  @IsOptional() @IsArray() recoveryStrategies?: string[];
  @IsOptional() @IsString() owner?: string;
}

export class CreateExerciseDto {
  @IsEnum(BcmExerciseType) type: BcmExerciseType;
  @IsOptional() @IsDateString() scheduledAt?: string;
  @IsOptional() @IsInt() durationMinutes?: number;
  @IsOptional() @IsArray() participants?: string[];
  @IsOptional() @IsArray() objectives?: string[];
}

export class CompleteExerciseDto {
  @IsOptional() @IsObject() results?: Record<string, any>;
  @IsOptional() @IsArray() findings?: any[];
  @IsOptional() @Type(() => Number) @IsNumber() allowedMinutes?: number;
  @IsOptional() @IsString() lessonsLearned?: string;
  @IsOptional() @IsEnum(BcmExerciseStatus) status?: BcmExerciseStatus;
}

export class CreateIncidentDto {
  @IsString() title: string;
  @IsOptional() @IsEnum(BcmIncidentSeverity) severity?: BcmIncidentSeverity;
  @IsOptional() @IsString() activationReason?: string;
  @IsOptional() @IsObject() impact?: Record<string, any>;
}

export class ResolveIncidentDto {
  @IsOptional() @Type(() => Number) @IsNumber() rtoAchievedHours?: number;
  @IsOptional() @Type(() => Number) @IsNumber() dataLossHours?: number;
  @IsOptional() @IsArray() recoveryActions?: any[];
  @IsOptional() @IsObject() postIncidentReview?: Record<string, any>;
}

export class UpdateIncidentDto {
  @IsOptional() @IsEnum(BcmIncidentStatus) status?: BcmIncidentStatus;
  @IsOptional() @IsEnum(BcmIncidentSeverity) severity?: BcmIncidentSeverity;
  @IsOptional() @IsString() title?: string;
  @IsOptional() @IsObject() impact?: Record<string, any>;
}
