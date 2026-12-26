import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { VerificationCase } from '../public-profile/entities/verification-case.entity';
import { FeedbackReport } from '../feedback/feedback-report.entity';
import { Dispute } from '../dispute/entities/dispute.entity';
import { ChatReport } from '../chat/entities';
import { OrganizationConnection } from '../iam/entities/organization-connection.entity';
import { GatewayRefundReview } from '../payment/entities/gateway-refund-review.entity';
import { PLATFORM_OPERATIONS_ROLES, PLATFORM_REFUND_ROLES, PLATFORM_SUPPORT_ROLES } from './platform-team.constants';

const queues = [
  { id: 'verification', label: 'Verification reviews', href: '/admin/verifications',
    entity: VerificationCase, statuses: ['pending', 'in_review', 'resubmitted'], roles: PLATFORM_SUPPORT_ROLES },
  { id: 'chat', label: 'Chat reports', href: '/admin/chat-moderation',
    entity: ChatReport, statuses: ['pending', 'reviewing'], roles: PLATFORM_SUPPORT_ROLES },
  { id: 'feedback', label: 'Feedback cases', href: '/admin/feedback',
    entity: FeedbackReport, statuses: ['new', 'in_review'], roles: [...new Set([...PLATFORM_OPERATIONS_ROLES, ...PLATFORM_SUPPORT_ROLES])] },
  { id: 'disputes', label: 'Order disputes', href: '/admin/disputes',
    entity: Dispute, statuses: ['open', 'seller_responded', 'under_review'], roles: PLATFORM_OPERATIONS_ROLES },
  { id: 'settlements', label: 'Challenged settlements', href: '/admin/disputes?settlement=challenged',
    entity: Dispute, field: 'settlement_status', statuses: ['challenged'], roles: PLATFORM_OPERATIONS_ROLES },
  { id: 'connections', label: 'Connection requests', href: '/admin/ecosystem?status=pending',
    entity: OrganizationConnection, statuses: ['pending'], roles: PLATFORM_OPERATIONS_ROLES },
  { id: 'refunds', label: 'Gateway refund reviews', href: '/admin/payments?reviews=1',
    entity: GatewayRefundReview, statuses: ['open'], roles: PLATFORM_REFUND_ROLES },
];

@Injectable()
export class OwnerActionCenterService {
  constructor(private readonly db: DataSource) {}

  async getQueues(role: string) {
    const visible = queues.filter(queue => role === 'owner' || role === 'super_admin' || queue.roles.includes(role));
    return Promise.all(visible.map(async queue => {
      try {
        // A query builder keeps the status filter portable across database drivers.
        const count = await this.db.getRepository(queue.entity as any).createQueryBuilder('item')
          .where('item.' + (queue.field || 'status') + ' IN (:...statuses)', { statuses: queue.statuses }).getCount();
        return { id: queue.id, label: queue.label, href: queue.href, count };
      } catch {
        return { id: queue.id, label: queue.label, href: queue.href, count: null };
      }
    }));
  }
}
