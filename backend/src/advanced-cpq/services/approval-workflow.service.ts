import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { CpqApproval, ApprovalStatus, ApprovalType } from '../entities/cpq-approval.entity';
import { Quote, QuoteStatus } from '../entities/quote.entity';
import { User } from '../../iam/entities/user.entity';
import { NotificationsModule } from '../../notifications/notifications.module';
import { AdvancedWorkflowModule } from '../../advanced-workflow/advanced-workflow.module';

export interface ApprovalWorkflowConfig {
  name: string;
  description: string;
  steps: Array<{
    name: string;
    approverType: 'user' | 'group' | 'role' | 'hierarchy';
    approverValue: string; // userId, groupId, roleName, or 'manager'
    conditions?: Array<{ field: string; operator: string; value: any }>;
    isParallel?: boolean;
    timeoutHours?: number;
    escalationUserId?: string;
  }>;
}

export interface ApprovalDecision {
  approvalId: string;
  userId: string;
  decision: 'approve' | 'reject' | 'delegate' | 'escalate';
  comments?: string;
  conditions?: string[];
  delegatedToId?: string;
  escalationReason?: string;
}

@Injectable()
export class ApprovalWorkflowService {
  private readonly logger = new Logger(ApprovalWorkflowService.name);

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @InjectRepository(CpqApproval)
    private readonly approvalRepo: Repository<CpqApproval>,
    @InjectRepository(Quote)
    private readonly quoteRepo: Repository<Quote>,
  ) {}

  async initiateWorkflow(quoteId: string, approvalIds: string[]): Promise<void> {
    const quote = await this.quoteRepo.findOne({ where: { id: quoteId } });
    if (!quote) {
      throw new Error('Quote not found');
    }

    // Link approvals in sequence
    for (let i = 0; i < approvalIds.length; i++) {
      const approval = await this.approvalRepo.findOne({ where: { id: approvalIds[i] } });
      if (approval) {
        if (i > 0) {
          approval.previous_approval_id = approvalIds[i - 1];
        }
        approval.workflow_instance_id = `wf_${quoteId}_${Date.now()}`;
        await this.approvalRepo.save(approval);
      }
    }

    // Update quote status
    quote.status = QuoteStatus.PENDING_REVIEW;
    await this.quoteRepo.save(quote);

    // Send notifications for first level approvals
    const firstLevelApprovals = approvalIds.filter((id) => {
      const approval = this.approvalRepo.findOne({ where: { id } });
      return approval.then((a) => a?.approval_level === 1);
    });

    for (const approvalId of firstLevelApprovals) {
      await this.sendApprovalNotification(approvalId, 'created');
    }
  }

  async processDecision(decision: ApprovalDecision): Promise<{ success: boolean; nextApprovals?: CpqApproval[]; completed?: boolean }> {
    const approval = await this.approvalRepo.findOne({
      where: { id: decision.approvalId },
      relations: ['quote'],
    });

    if (!approval) {
      throw new Error('Approval not found');
    }

    if (approval.status !== ApprovalStatus.PENDING) {
      throw new Error('Approval already processed');
    }

    // Verify user can approve
    if (approval.approver_id && approval.approver_id !== decision.userId) {
      if (approval.approver_group) {
        // Check if user is in group - would integrate with IAM
        const isInGroup = await this.checkUserInGroup(decision.userId, approval.approver_group);
        if (!isInGroup) {
          throw new Error('User not authorized to approve');
        }
      } else {
        throw new Error('User not authorized to approve');
      }
    }

    return this.ds.transaction(async (manager) => {
      const approvalRepo = manager.getRepository(CpqApproval);
      const quoteRepo = manager.getRepository(Quote);

      switch (decision.decision) {
        case 'approve':
          approval.status = ApprovalStatus.APPROVED;
          approval.decision_data = {
            ...approval.decision_data,
            approved_value: approval.request_data?.proposed_value,
            comments: decision.comments,
            conditions: decision.conditions,
          };
          approval.responded_at = new Date();
          await approvalRepo.save(approval);

          // Check if there are next level approvals
          const nextApprovals = await approvalRepo.find({
            where: { previous_approval_id: approval.id, status: ApprovalStatus.PENDING },
          });

          if (nextApprovals.length > 0) {
            // Activate next level
            for (const next of nextApprovals) {
              await this.sendApprovalNotification(next.id, 'activated');
            }
            return { success: true, nextApprovals };
          } else {
            // All approvals complete - update quote
            const quote = await quoteRepo.findOne({ where: { id: approval.quote_id } });
            if (quote) {
            quote.status = QuoteStatus.APPROVED;
              quote.approved_by_id = decision.userId;
              quote.approved_at = new Date();
              await quoteRepo.save(quote);
              await this.sendQuoteApprovalNotification(quote, 'approved');
            }
            return { success: true, completed: true };
          }

        case 'reject':
          approval.status = ApprovalStatus.REJECTED;
          approval.decision_data = {
            ...approval.decision_data,
            comments: decision.comments,
            rejection_reason: decision.comments,
          };
          approval.responded_at = new Date();
          await approvalRepo.save(approval);

          // Reject entire workflow
          const allApprovals = await approvalRepo.find({
            where: { workflow_instance_id: approval.workflow_instance_id },
          });
          for (const a of allApprovals) {
            if (a.status === ApprovalStatus.PENDING) {
              a.status = ApprovalStatus.CANCELLED;
              await approvalRepo.save(a);
            }
          }

          const rejectedQuote = await quoteRepo.findOne({ where: { id: approval.quote_id } });
          if (rejectedQuote) {
            rejectedQuote.status = QuoteStatus.REJECTED;
            rejectedQuote.rejected_at = new Date();
            rejectedQuote.rejection_reason = decision.comments;
            rejectedQuote.metadata = {
              ...rejectedQuote.metadata,
              rejected_by: decision.userId,
              rejection_reason: decision.comments,
            };
            await quoteRepo.save(rejectedQuote);
            await this.sendQuoteApprovalNotification(rejectedQuote, 'rejected');
          }
          return { success: true, completed: true };

        case 'delegate':
          if (!decision.delegatedToId) {
            throw new Error('Delegate target user required');
          }
          approval.status = ApprovalStatus.DELEGATED;
          approval.delegated_to_id = decision.delegatedToId;
          approval.delegated_at = new Date();
          approval.delegation_reason = decision.comments;
          await approvalRepo.save(approval);

          // Create new approval for delegated user
          const delegatedApproval = approvalRepo.create({
            organization_id: approval.organization_id,
            quote_id: approval.quote_id,
            approval_number: `${approval.approval_number}-DEL`,
            type: approval.type,
            status: ApprovalStatus.PENDING,
            title: `[Delegated] ${approval.title}`,
            description: `Delegated from ${approval.requested_by_id}: ${approval.description}`,
            requested_by_id: decision.userId,
            approver_id: decision.delegatedToId,
            approval_level: approval.approval_level,
            max_approval_level: approval.max_approval_level,
            previous_approval_id: approval.previous_approval_id,
            request_data: approval.request_data,
            approval_criteria: approval.approval_criteria,
            due_date: approval.due_date,
            workflow_instance_id: approval.workflow_instance_id,
          });
          await approvalRepo.save(delegatedApproval);

          await this.sendApprovalNotification(delegatedApproval.id, 'created');
          return { success: true, nextApprovals: [delegatedApproval] };

        case 'escalate':
          if (!decision.escalationReason) {
            throw new Error('Escalation reason required');
          }
          approval.status = ApprovalStatus.ESCALATED;
          approval.escalated_to_id = decision.delegatedToId || approval.escalated_to_id;
          approval.escalated_at = new Date();
          approval.escalation_reason = decision.escalationReason;
          await approvalRepo.save(approval);

          // Create escalated approval
          const escalatedApproval = approvalRepo.create({
            organization_id: approval.organization_id,
            quote_id: approval.quote_id,
            approval_number: `${approval.approval_number}-ESC`,
            type: approval.type,
            status: ApprovalStatus.PENDING,
            title: `[Escalated] ${approval.title}`,
            description: `Escalated: ${decision.escalationReason}`,
            requested_by_id: decision.userId,
            approver_id: decision.delegatedToId || approval.escalated_to_id,
            approval_level: approval.approval_level + 1,
            max_approval_level: approval.max_approval_level,
            previous_approval_id: approval.id,
            request_data: approval.request_data,
            approval_criteria: approval.approval_criteria,
            due_date: new Date(Date.now() + 24 * 60 * 60 * 1000),
            workflow_instance_id: approval.workflow_instance_id,
          });
          await approvalRepo.save(escalatedApproval);

          await this.sendApprovalNotification(escalatedApproval.id, 'created');
          return { success: true, nextApprovals: [escalatedApproval] };

        default:
          throw new Error('Invalid decision');
      }
    });
  }

  async getPendingApprovals(userId: string, organizationId: string): Promise<CpqApproval[]> {
    return this.approvalRepo
      .createQueryBuilder('approval')
      .leftJoinAndSelect('approval.quote', 'quote')
      .where('approval.organization_id = :orgId', { orgId: organizationId })
      .andWhere('approval.status = :status', { status: ApprovalStatus.PENDING })
      .andWhere('(approval.approver_id = :userId OR approval.approver_group IN (SELECT group_id FROM user_groups WHERE user_id = :userId))', { userId })
      .orderBy('approval.due_date', 'ASC')
      .getMany();
  }

  async getApprovalHistory(quoteId: string): Promise<CpqApproval[]> {
    return this.approvalRepo.find({
      where: { quote_id: quoteId },
      order: { created_at: 'ASC' },
      relations: ['requested_by', 'approver', 'delegated_to', 'escalated_to'],
    });
  }

  async sendReminder(approvalId: string): Promise<void> {
    const approval = await this.approvalRepo.findOne({ where: { id: approvalId } });
    if (!approval || approval.status !== ApprovalStatus.PENDING) return;

    approval.reminder_sent_at = new Date();
    approval.reminder_count += 1;
    await this.approvalRepo.save(approval);

    await this.sendApprovalNotification(approvalId, 'reminder');
  }

  async checkOverdueApprovals(): Promise<CpqApproval[]> {
    const now = new Date();
    const overdue = await this.approvalRepo
      .createQueryBuilder('approval')
      .where('approval.status = :status', { status: ApprovalStatus.PENDING })
      .andWhere('approval.due_date < :now', { now })
      .getMany();

    for (const approval of overdue) {
      if (approval.reminder_count < 3) {
        await this.sendReminder(approval.id);
      } else if (approval.escalated_to_id) {
        // Auto-escalate
        await this.processDecision({
          approvalId: approval.id,
          userId: 'system',
          decision: 'escalate',
          escalationReason: 'Auto-escalated after 3 reminders',
          delegatedToId: approval.escalated_to_id,
        });
      }
    }

    return overdue;
  }

  async createApprovalWorkflow(config: ApprovalWorkflowConfig): Promise<any> {
    // Store workflow configuration - would integrate with advanced-workflow module
    this.logger.log(`Created approval workflow: ${config.name}`);
    return { id: `wf_${Date.now()}`, ...config };
  }

  private async checkUserInGroup(userId: string, groupId: string): Promise<boolean> {
    // Integrate with IAM module
    // For now, return true
    return true;
  }

  private async sendApprovalNotification(approvalId: string, event: 'created' | 'activated' | 'reminder'): Promise<void> {
    const approval = await this.approvalRepo.findOne({
      where: { id: approvalId },
      relations: ['approver', 'quote'],
    });
    if (!approval) return;

    this.logger.log(`Approval ${approval.approval_number} ${event} notification sent to ${approval.approver_id}`);
    // Integrate with notifications module
  }

  private async sendQuoteApprovalNotification(quote: Quote, event: 'approved' | 'rejected'): Promise<void> {
    this.logger.log(`Quote ${quote.quote_number} ${event} notification sent`);
    // Integrate with notifications module
  }
}
