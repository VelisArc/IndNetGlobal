import {
  IsString,
  IsOptional,
  IsIn,
  IsObject,
  IsArray,
  ValidateNested,
  IsUUID,
  IsNumber,
  Min,
  Max,
  IsBoolean,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  CONSENSUS_STATUS,
  CONSENSUS_MECHANISM,
} from '../entities/swarm-consensus.entity';
import type {
  ConsensusStatus,
  ConsensusMechanism,
} from '../entities/swarm-consensus.entity';

export class CreateConsensusDto {
  @IsUUID()
  taskId: string;

  @IsOptional()
  @IsString()
  proposalId?: string;

  @IsOptional()
  @IsIn([...CONSENSUS_MECHANISM])
  mechanism?: ConsensusMechanism;

  @IsOptional()
  @IsObject()
  configuration?: {
    threshold: number;
    timeoutMs: number;
    maxRounds: number;
    quorumSize: number;
  };

  @IsOptional()
  @IsArray()
  @IsUUID('all', { each: true })
  voterIds?: string[];
}

export class VoteConsensusDto {
  @IsUUID()
  consensusId: string;

  @IsUUID()
  voterId: string;

  @IsBoolean()
  vote: boolean;

  @IsOptional()
  @IsObject()
  metadata?: {
    confidence?: number;
    reasoning?: string;
    weight?: number;
  };
}

export class ConsensusResponseDto {
  id: string;
  organizationId: string;
  taskId: string;
  status: ConsensusStatus;
  mechanism: ConsensusMechanism;
  proposal: Record<string, any> | null;
  decision: Record<string, any> | null;
  requiredVotes: number;
  receivedVotes: number;
  votes: Array<{
    voterId: string;
    vote: boolean;
    confidence?: number;
    reasoning?: string;
    weight?: number;
    timestamp: Date;
  }>;
  confidenceScore: number;
  reachedAt: Date | null;
  expiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export class ConsensusQueryDto {
  @IsOptional()
  @IsUUID()
  taskId?: string;

  @IsOptional()
  @IsIn([...CONSENSUS_STATUS])
  status?: ConsensusStatus;

  @IsOptional()
  @IsIn([...CONSENSUS_MECHANISM])
  mechanism?: ConsensusMechanism;

  @IsOptional()
  @IsBoolean()
  reached?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 50;

  @IsOptional()
  @IsNumber()
  @Min(0)
  offset?: number = 0;

  @IsOptional()
  @IsString()
  sortBy?: 'createdAt' | 'reachedAt' | 'confidenceScore';

  @IsOptional()
  @IsString()
  sortOrder?: 'ASC' | 'DESC';
}