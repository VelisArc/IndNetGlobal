import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';

import { ConsensusRound } from '../entities/consensus-round.entity';
import { AgentMessage } from '../entities/agent-message.entity';
import { Agent } from '../entities/agent.entity';

interface ConsensusConfig {
  algorithm: 'majority_voting' | 'weighted_voting' | 'ranked_choice' | 'approval_voting' | 'consensus_threshold' | 'pheromone_based' | 'convergence' | 'peer_review' | 'argument_weighting';
  threshold: number;
  maxRounds: number;
  timeoutMs: number;
  quorum: number;
  weights?: Record<string, number>;
  tieBreaker?: 'highest_weight' | 'random' | 'first_proposal' | 'moderator';
}

interface Proposal {
  proposalId: string;
  agentId: string;
  content: any;
  metadata?: any;
  timestamp: Date;
}

interface Vote {
  voterId: string;
  proposalId: string;
  value: number | string | boolean;
  weight?: number;
  confidence?: number;
  reasoning?: string;
}

interface ConsensusResult {
  reached: boolean;
  result?: any;
  winningProposal?: Proposal;
  votes: Vote[];
  rounds: number;
  metadata: any;
}

@Injectable()
export class ConsensusEngineService {
  private readonly logger = new Logger(ConsensusEngineService.name);
  private readonly activeRounds: Map<string, ConsensusRound> = new Map();

  constructor(
    @InjectRepository(ConsensusRound)
    private readonly roundRepo: Repository<ConsensusRound>,
    @InjectRepository(AgentMessage)
    private readonly messageRepo: Repository<AgentMessage>,
    @InjectRepository(Agent)
    private readonly agentRepo: Repository<Agent>,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    @InjectQueue('consensus')
    private readonly consensusQueue: Queue,
  ) {}

  async startConsensus(
    swarmId: string,
    topic: string,
    proposals: Proposal[],
    config: ConsensusConfig,
    participants: string[],
  ): Promise<ConsensusRound> {
    const round = this.roundRepo.create({
      roundId: require('crypto').randomUUID(),
      tenantId: '',
      swarmId,
      topic,
      status: 'voting',
      proposals,
      votes: {},
      participantCount: participants.length,
      requiredVotes: Math.ceil(participants.length * config.quorum),
      config,
      startedAt: new Date(),
    });

    const saved = await this.roundRepo.save(round);
    this.activeRounds.set(saved.roundId, saved);

    await this.consensusQueue.add('process-consensus', { roundId: saved.roundId }, { delay: 0 });

    await this.eventEmitter.emitAsync('consensus.started', {
      roundId: saved.roundId,
      swarmId,
      topic,
      participantCount: participants.length,
      timestamp: new Date(),
    });

    return saved;
  }

  async submitVote(roundId: string, vote: Vote): Promise<void> {
    const round = await this.roundRepo.findOne({ where: { roundId } });
    if (!round) throw new Error(`Consensus round ${roundId} not found`);
    if (round.status !== 'voting') throw new Error('Voting period has ended');

    const votes = round.votes || {};
    if (!votes[vote.proposalId]) votes[vote.proposalId] = [];
    votes[vote.proposalId].push(vote);

    round.votes = votes;
    await this.roundRepo.save(round);

    await this.eventEmitter.emitAsync('consensus.vote.submitted', {
      roundId,
      proposalId: vote.proposalId,
      voterId: vote.voterId,
      timestamp: new Date(),
    });

    await this.checkConsensus(roundId);
  }

  async submitProposal(roundId: string, proposal: Proposal): Promise<void> {
    const round = await this.roundRepo.findOne({ where: { roundId } });
    if (!round) throw new Error(`Consensus round ${roundId} not found`);
    if (round.status !== 'proposing') throw new Error('Proposing period has ended');

    round.proposals.push(proposal);
    await this.roundRepo.save(round);

    await this.eventEmitter.emitAsync('consensus.proposal.submitted', {
      roundId,
      proposalId: proposal.proposalId,
      agentId: proposal.agentId,
      timestamp: new Date(),
    });
  }

  private async checkConsensus(roundId: string): Promise<void> {
    const round = await this.roundRepo.findOne({ where: { roundId } });
    if (!round) return;

    const result = this.calculateConsensus(round);

    if (result.reached || this.shouldEndRound(round)) {
      await this.finalizeConsensus(round, result);
    }
  }

  private calculateConsensus(round: ConsensusRound): ConsensusResult {
    const config = round.config as ConsensusConfig;
    const votes = round.votes || {};
    const proposals = round.proposals;

    switch (config.algorithm) {
      case 'majority_voting':
        return this.majorityVoting(proposals, votes, config);
      case 'weighted_voting':
        return this.weightedVoting(proposals, votes, config);
      case 'ranked_choice':
        return this.rankedChoice(proposals, votes, config);
      case 'approval_voting':
        return this.approvalVoting(proposals, votes, config);
      case 'consensus_threshold':
        return this.consensusThreshold(proposals, votes, config);
      case 'pheromone_based':
        return this.pheromoneBased(proposals, votes, config);
      case 'convergence':
        return this.convergence(proposals, votes, config);
      case 'peer_review':
        return this.peerReview(proposals, votes, config);
      case 'argument_weighting':
        return this.argumentWeighting(proposals, votes, config);
      default:
        return this.majorityVoting(proposals, votes, config);
    }
  }

  private majorityVoting(proposals: Proposal[], votes: any, config: ConsensusConfig): ConsensusResult {
    const voteCounts: Record<string, number> = {};
    const totalVoters = new Set<string>();

    for (const [proposalId, proposalVotes] of Object.entries(votes)) {
      for (const vote of proposalVotes as Vote[]) {
        voteCounts[proposalId] = (voteCounts[proposalId] || 0) + 1;
        totalVoters.add(vote.voterId);
      }
    }

    let winningProposalId = '';
    let maxVotes = 0;

    for (const [proposalId, count] of Object.entries(voteCounts)) {
      if (count > maxVotes) {
        maxVotes = count;
        winningProposalId = proposalId;
      }
    }

    const reached = maxVotes >= Math.ceil(totalVoters.size * config.threshold);
    const winningProposal = proposals.find(p => p.proposalId === winningProposalId);

    return {
      reached,
      result: reached ? winningProposal?.content : null,
      winningProposal,
      votes: Object.values(votes).flat() as Vote[],
      rounds: 1,
      metadata: { voteCounts, totalVoters: totalVoters.size, threshold: config.threshold },
    };
  }

  private weightedVoting(proposals: Proposal[], votes: any, config: ConsensusConfig): ConsensusResult {
    const weights = config.weights || {};
    const voteWeights: Record<string, number> = {};
    const totalWeight = Object.values(weights).reduce((sum, w) => sum + w, 0);

    for (const [proposalId, proposalVotes] of Object.entries(votes)) {
      let weight = 0;
      for (const vote of proposalVotes as Vote[]) {
        weight += vote.weight || weights[vote.voterId] || 1;
      }
      voteWeights[proposalId] = weight;
    }

    let winningProposalId = '';
    let maxWeight = 0;

    for (const [proposalId, weight] of Object.entries(voteWeights)) {
      if (weight > maxWeight) {
        maxWeight = weight;
        winningProposalId = proposalId;
      }
    }

    const reached = maxWeight >= totalWeight * config.threshold;
    const winningProposal = proposals.find(p => p.proposalId === winningProposalId);

    return {
      reached,
      result: reached ? winningProposal?.content : null,
      winningProposal,
      votes: Object.values(votes).flat() as Vote[],
      rounds: 1,
      metadata: { voteWeights, totalWeight, threshold: config.threshold },
    };
  }

  private rankedChoice(proposals: Proposal[], votes: any, config: ConsensusConfig): ConsensusResult {
    const ballots: Record<string, string[]> = {};

    for (const [proposalId, proposalVotes] of Object.entries(votes)) {
      for (const vote of proposalVotes as Vote[]) {
        if (!ballots[vote.voterId]) ballots[vote.voterId] = [];
        ballots[vote.voterId].push(proposalId);
      }
    }

    let remaining = proposals.map(p => p.proposalId);
    let round = 1;

    while (remaining.length > 1 && round <= config.maxRounds) {
      const firstChoiceCounts: Record<string, number> = {};
      for (const ballot of Object.values(ballots)) {
        for (const choice of ballot) {
          if (remaining.includes(choice)) {
            firstChoiceCounts[choice] = (firstChoiceCounts[choice] || 0) + 1;
            break;
          }
        }
      }

      const total = Object.values(firstChoiceCounts).reduce((a, b) => a + b, 0);
      for (const [proposalId, count] of Object.entries(firstChoiceCounts)) {
        if (count / total >= config.threshold) {
          const winningProposal = proposals.find(p => p.proposalId === proposalId);
          return {
            reached: true,
            result: winningProposal?.content,
            winningProposal,
            votes: Object.values(votes).flat() as Vote[],
            rounds: round,
            metadata: { firstChoiceCounts, total },
          };
        }
      }

      const minCount = Math.min(...Object.values(firstChoiceCounts));
      remaining = remaining.filter(id => (firstChoiceCounts[id] || 0) > minCount);
      round++;
    }

    const winningProposal = proposals.find(p => p.proposalId === remaining[0]);
    return {
      reached: remaining.length === 1,
      result: winningProposal?.content,
      winningProposal,
      votes: Object.values(votes).flat() as Vote[],
      rounds: round,
      metadata: { finalCandidates: remaining },
    };
  }

  private approvalVoting(proposals: Proposal[], votes: any, config: ConsensusConfig): ConsensusResult {
    const approvals: Record<string, number> = {};
    const totalVoters = new Set<string>();

    for (const [proposalId, proposalVotes] of Object.entries(votes)) {
      for (const vote of proposalVotes as Vote[]) {
        if (vote.value === true) {
          approvals[proposalId] = (approvals[proposalId] || 0) + 1;
        }
        totalVoters.add(vote.voterId);
      }
    }

    let winningProposalId = '';
    let maxApprovals = 0;

    for (const [proposalId, count] of Object.entries(approvals)) {
      if (count > maxApprovals) {
        maxApprovals = count;
        winningProposalId = proposalId;
      }
    }

    const reached = maxApprovals >= Math.ceil(totalVoters.size * config.threshold);
    const winningProposal = proposals.find(p => p.proposalId === winningProposalId);

    return {
      reached,
      result: reached ? winningProposal?.content : null,
      winningProposal,
      votes: Object.values(votes).flat() as Vote[],
      rounds: 1,
      metadata: { approvals, totalVoters: totalVoters.size, threshold: config.threshold },
    };
  }

  private consensusThreshold(proposals: Proposal[], votes: any, config: ConsensusConfig): ConsensusResult {
    const agreementScores: Record<string, number> = {};

    for (const [proposalId, proposalVotes] of Object.entries(votes)) {
      let agreement = 0;
      let total = 0;
      for (const vote of proposalVotes as Vote[]) {
        if (typeof vote.value === 'number') {
          agreement += vote.value;
          total += vote.confidence || 1;
        } else if (vote.value === true) {
          agreement += 1;
          total += 1;
        }
      }
      agreementScores[proposalId] = total > 0 ? agreement / total : 0;
    }

    let winningProposalId = '';
    let maxScore = 0;

    for (const [proposalId, score] of Object.entries(agreementScores)) {
      if (score > maxScore) {
        maxScore = score;
        winningProposalId = proposalId;
      }
    }

    const reached = maxScore >= config.threshold;
    const winningProposal = proposals.find(p => p.proposalId === winningProposalId);

    return {
      reached,
      result: reached ? winningProposal?.content : null,
      winningProposal,
      votes: Object.values(votes).flat() as Vote[],
      rounds: 1,
      metadata: { agreementScores, threshold: config.threshold },
    };
  }

  private pheromoneBased(proposals: Proposal[], votes: any, config: ConsensusConfig): ConsensusResult {
    const pheromoneLevels: Record<string, number> = {};
    const evaporationRate = 0.1;

    for (const [proposalId, proposalVotes] of Object.entries(votes)) {
      let pheromone = 0;
      for (const vote of proposalVotes as Vote[]) {
        pheromone += vote.confidence || 1;
      }
      pheromoneLevels[proposalId] = pheromone * (1 - evaporationRate);
    }

    let winningProposalId = '';
    let maxPheromone = 0;

    for (const [proposalId, level] of Object.entries(pheromoneLevels)) {
      if (level > maxPheromone) {
        maxPheromone = level;
        winningProposalId = proposalId;
      }
    }

    const reached = maxPheromone >= config.threshold * proposals.length;
    const winningProposal = proposals.find(p => p.proposalId === winningProposalId);

    return {
      reached,
      result: reached ? winningProposal?.content : null,
      winningProposal,
      votes: Object.values(votes).flat() as Vote[],
      rounds: 1,
      metadata: { pheromoneLevels, threshold: config.threshold },
    };
  }

  private convergence(proposals: Proposal[], votes: any, config: ConsensusConfig): ConsensusResult {
    const proposalContents = proposals.map(p => JSON.stringify(p.content));
    const uniqueContents = [...new Set(proposalContents)];

    if (uniqueContents.length === 1) {
      return {
        reached: true,
        result: proposals[0].content,
        winningProposal: proposals[0],
        votes: Object.values(votes).flat() as Vote[],
        rounds: 1,
        metadata: { converged: true, uniqueVariants: 1 },
      };
    }

    return {
      reached: false,
      result: null,
      votes: Object.values(votes).flat() as Vote[],
      rounds: 1,
      metadata: { converged: false, uniqueVariants: uniqueContents.length },
    };
  }

  private peerReview(proposals: Proposal[], votes: any, config: ConsensusConfig): ConsensusResult {
    const reviewScores: Record<string, { approve: number; reject: number; comments: string[] }> = {};

    for (const [proposalId, proposalVotes] of Object.entries(votes)) {
      let approve = 0, reject = 0;
      const comments: string[] = [];
      for (const vote of proposalVotes as Vote[]) {
        if (vote.value === 'approve') approve++;
        else if (vote.value === 'reject') reject++;
        if (vote.reasoning) comments.push(vote.reasoning);
      }
      reviewScores[proposalId] = { approve, reject, comments };
    }

    let winningProposalId = '';
    let maxScore = 0;

    for (const [proposalId, scores] of Object.entries(reviewScores)) {
      const total = scores.approve + scores.reject;
      const score = total > 0 ? scores.approve / total : 0;
      if (score > maxScore) {
        maxScore = score;
        winningProposalId = proposalId;
      }
    }

    const reached = maxScore >= config.threshold;
    const winningProposal = proposals.find(p => p.proposalId === winningProposalId);

    return {
      reached,
      result: reached ? winningProposal?.content : null,
      winningProposal,
      votes: Object.values(votes).flat() as Vote[],
      rounds: 1,
      metadata: { reviewScores, threshold: config.threshold },
    };
  }

  private argumentWeighting(proposals: Proposal[], votes: any, config: ConsensusConfig): ConsensusResult {
    const argumentScores: Record<string, number> = {};

    for (const [proposalId, proposalVotes] of Object.entries(votes)) {
      let score = 0;
      for (const vote of proposalVotes as Vote[]) {
        const argumentStrength = vote.reasoning ? vote.reasoning.length / 100 : 0;
        const confidence = vote.confidence || 0.5;
        score += argumentStrength * confidence;
      }
      argumentScores[proposalId] = score;
    }

    let winningProposalId = '';
    let maxScore = 0;

    for (const [proposalId, score] of Object.entries(argumentScores)) {
      if (score > maxScore) {
        maxScore = score;
        winningProposalId = proposalId;
      }
    }

    const reached = maxScore >= config.threshold;
    const winningProposal = proposals.find(p => p.proposalId === winningProposalId);

    return {
      reached,
      result: reached ? winningProposal?.content : null,
      winningProposal,
      votes: Object.values(votes).flat() as Vote[],
      rounds: 1,
      metadata: { argumentScores, threshold: config.threshold },
    };
  }

  private shouldEndRound(round: ConsensusRound): boolean {
    const config = round.config as ConsensusConfig;
    const elapsed = Date.now() - round.startedAt.getTime();
    return elapsed >= config.timeoutMs;
  }

  private async finalizeConsensus(round: ConsensusRound, result: ConsensusResult): Promise<void> {
    round.status = result.reached ? 'completed' : 'failed';
    round.result = result.result;
    round.completedAt = new Date();
    await this.roundRepo.save(round);

    this.activeRounds.delete(round.roundId);

    await this.eventEmitter.emitAsync('consensus.completed', {
      roundId: round.roundId,
      swarmId: round.swarmId,
      topic: round.topic,
      reached: result.reached,
      result: result.result,
      rounds: result.rounds,
      timestamp: new Date(),
    });
  }

  async getRound(roundId: string): Promise<ConsensusRound | null> {
    return this.roundRepo.findOne({ where: { roundId } });
  }

  async getRounds(swarmId: string, limit: number = 50): Promise<ConsensusRound[]> {
    return this.roundRepo.find({
      where: { swarmId },
      order: { createdAt: 'DESC' },
      take: limit,
    });
  }

  async getActiveRounds(): Promise<ConsensusRound[]> {
    return Array.from(this.activeRounds.values());
  }
}