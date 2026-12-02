import { Test } from '@nestjs/testing';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConflictException, BadRequestException } from '@nestjs/common';

import { NegotiationSessionManager } from './negotiation-session.manager';
import { NegotiationMessageProcessor } from './negotiation-message.processor';
import { CounterOfferGenerator } from './counter-offer.generator';
import { NegotiationStrategyEngine } from '../engines/negotiation-strategy.engine';
import { SupplierBehaviorAnalyzer } from '../engines/supplier-behavior.analyzer';
import { PriceOptimizationEngine } from '../engines/price-optimization.engine';
import { ContractTermsOptimizer } from '../engines/contract-terms.optimizer';

import { NegotiationSession } from '../entities/negotiation-session.entity';
import { NegotiationMessage } from '../entities/negotiation-message.entity';
import { NegotiationTemplate } from '../entities/negotiation-template.entity';
import { AuditService } from '../../audit/audit.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { ActivityService } from '../../activity/activity.service';
import { DomainEventsService } from '../../events/domain-events.service';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

import { NegotiationSessionStatus, NegotiationMode, NegotiationInitiator, NegotiationType } from '../entities/negotiation-session.entity';
import { MessageType, MessageSender } from '../entities/negotiation-message.entity';

const ORG = '11111111-1111-1111-1111-111111111111';
const SUPPLIER = '22222222-2222-2222-2222-222222222222';
const USER_ID = '33333333-3333-3333-3333-333333333333';

function makeSession(overrides: Partial<NegotiationSession> = {}): NegotiationSession {
  return {
    id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    organization_id: ORG,
    supplier_id: SUPPLIER,
    session_number: 'NEG-2026-0001',
    type: NegotiationType.PRICE,
    status: NegotiationSessionStatus.DRAFT,
    mode: NegotiationMode.ASSISTED,
    initiator: NegotiationInitiator.BUYER,
    context: { current_price: 110, target_price: 95, currency: 'INR' },
    objectives: {},
    current_state: {
      round: 0,
      current_offer: null,
      last_counter_offer: null,
      best_offer: null,
      concessions_made: [],
      supplier_concessions: [],
      issues_resolved: [],
      issues_pending: [],
      deadlock_detected: false,
    },
    ai_configuration: { max_rounds: 5 },
    total_rounds: 0,
    messages_exchanged: 0,
    created_by: USER_ID,
    ...overrides,
  } as NegotiationSession;
}

describe('NegotiationSessionManager', () => {
  let manager: NegotiationSessionManager;
  let sessionRepo: {
    create: jest.Mock;
    save: jest.Mock;
    findOne: jest.Mock;
    createQueryBuilder: jest.Mock;
    find: jest.Mock;
    update: jest.Mock;
    count: jest.Mock;
  };
  let messageRepo: { create: jest.Mock; save: jest.Mock; findOne: jest.Mock; find: jest.Mock };
  let audit: { log: jest.Mock };
  let domainEvents: { emit: jest.Mock };

  beforeEach(async () => {
    sessionRepo = {
      create: jest.fn((data) => ({ ...data, id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' })),
      save: jest.fn(async (entity) => entity),
      findOne: jest.fn(),
      createQueryBuilder: jest.fn(),
      find: jest.fn(async () => []),
      update: jest.fn(async () => ({ affected: 1 })),
      count: jest.fn(async () => 0),
    };
    messageRepo = {
      create: jest.fn((data) => data),
      save: jest.fn(async (entity) => entity),
      findOne: jest.fn(async () => null),
      find: jest.fn(async () => []),
    };
    audit = { log: jest.fn(async () => ({})) };
    domainEvents = { emit: jest.fn(async () => undefined) };

    const moduleRef = await Test.createTestingModule({
      providers: [
        NegotiationSessionManager,
        { provide: getRepositoryToken(NegotiationSession), useValue: sessionRepo },
        { provide: getRepositoryToken(NegotiationMessage), useValue: messageRepo },
        { provide: getRepositoryToken(NegotiationTemplate), useValue: { findOne: jest.fn(), create: jest.fn(), save: jest.fn() } },
        { provide: getRepositoryToken(PurchaseOrder), useValue: { find: jest.fn(), findOne: jest.fn() } },
        { provide: NotificationsService, useValue: { createNotification: jest.fn() } },
        { provide: ActivityService, useValue: { record: jest.fn() } },
        { provide: AuditService, useValue: audit },
        { provide: DomainEventsService, useValue: domainEvents },
        { provide: EventEmitter2, useValue: { emit: jest.fn() } },
      ],
    }).compile();

    manager = moduleRef.get(NegotiationSessionManager);
  });

  describe('createSession', () => {
    it('generates a NEG- sequence number and starts in draft', async () => {
      const qb = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getOne: jest.fn(async () => null),
      };
      sessionRepo.createQueryBuilder.mockReturnValue(qb);

      const session = await manager.createSession(ORG, USER_ID, {
        supplier_id: SUPPLIER,
        type: NegotiationType.PRICE,
      });

      expect(session.status).toBe(NegotiationSessionStatus.DRAFT);
      expect(session.session_number).toMatch(/^NEG-\d{4}-0001$/);
      expect(session.current_state.round).toBe(0);
      expect(audit.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'negotiation_session_created' }),
      );
      expect(domainEvents.emit).toHaveBeenCalledWith(
        expect.objectContaining({ event_type: 'negotiation.session.created' }),
      );
    });

    it('increments the sequence when a session already exists', async () => {
      const qb = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getOne: jest.fn(async () => ({ session_number: 'NEG-2026-0042' })),
      };
      sessionRepo.createQueryBuilder.mockReturnValue(qb);

      const session = await manager.createSession(ORG, USER_ID, {
        supplier_id: SUPPLIER,
        type: NegotiationType.PRICE,
      });

      expect(session.session_number).toBe('NEG-2026-0043');
    });
  });

  describe('startSession', () => {
    it('refuses to start a session that is not a draft', async () => {
      sessionRepo.findOne.mockResolvedValue(
        makeSession({ status: NegotiationSessionStatus.IN_PROGRESS }),
      );

      await expect(
        manager.startSession(ORG, 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', USER_ID),
      ).rejects.toThrow(BadRequestException);
    });

    it('moves a buyer-initiated draft straight to in_progress', async () => {
      const draft = makeSession();
      sessionRepo.findOne.mockResolvedValue(draft);

      const started = await manager.startSession(ORG, draft.id, USER_ID);

      expect(started.status).toBe(NegotiationSessionStatus.IN_PROGRESS);
      expect(started.started_at).toBeInstanceOf(Date);
    });

    it('holds a supplier-initiated draft as pending_supplier', async () => {
      const draft = makeSession({ initiator: NegotiationInitiator.SUPPLIER });
      sessionRepo.findOne.mockResolvedValue(draft);

      const started = await manager.startSession(ORG, draft.id, USER_ID);

      expect(started.status).toBe(NegotiationSessionStatus.PENDING_SUPPLIER);
    });
  });

  describe('submitOffer', () => {
    it('advances the round counter and records the message', async () => {
      const session = makeSession({ status: NegotiationSessionStatus.IN_PROGRESS });
      sessionRepo.findOne.mockResolvedValue(session);

      const result = await manager.submitOffer(ORG, session.id, USER_ID, {
        subtotal: 88,
        total_amount: 88,
        currency: 'INR',
      });

      expect(result.total_rounds).toBe(1);
      expect(result.current_state.round).toBe(1);
      expect(result.current_state.current_offer.total_amount).toBe(88);
      expect(messageRepo.save).toHaveBeenCalled();
    });

    it('refuses offers on a terminal session', async () => {
      sessionRepo.findOne.mockResolvedValue(
        makeSession({ status: NegotiationSessionStatus.COMPLETED }),
      );

      await expect(
        manager.submitOffer(ORG, 'x', USER_ID, { total_amount: 1 }),
      ).rejects.toThrow(BadRequestException);
    });

    it('records a counter offer separately from the plain offer', async () => {
      const session = makeSession({ status: NegotiationSessionStatus.IN_PROGRESS });
      sessionRepo.findOne.mockResolvedValue(session);

      const result = await manager.submitOffer(
        ORG,
        session.id,
        USER_ID,
        { subtotal: 99, total_amount: 99, currency: 'INR' },
        true,
      );

      expect(result.current_state.last_counter_offer.total_amount).toBe(99);
    });
  });

  describe('pause / resume', () => {
    it('records who paused and why, and clears it on resume', async () => {
      const session = makeSession({ status: NegotiationSessionStatus.IN_PROGRESS });
      sessionRepo.findOne.mockResolvedValue(session);

      const paused = await manager.pauseSession(ORG, session.id, USER_ID, 'waiting for market data');
      expect(paused.status).toBe(NegotiationSessionStatus.PAUSED);
      expect(paused.paused_by).toBe(USER_ID);
      expect(paused.pause_reason).toBe('waiting for market data');

      const resumed = await manager.resumeSession(ORG, session.id, USER_ID);
      expect(resumed.status).toBe(NegotiationSessionStatus.IN_PROGRESS);
      expect(resumed.pause_reason).toBeNull();
    });

    it('refuses to resume a session that is not paused', async () => {
      sessionRepo.findOne.mockResolvedValue(
        makeSession({ status: NegotiationSessionStatus.IN_PROGRESS }),
      );

      await expect(
        manager.resumeSession(ORG, 'x', USER_ID),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('cancelSession', () => {
    it('refuses to cancel an already completed session', async () => {
      sessionRepo.findOne.mockResolvedValue(
        makeSession({ status: NegotiationSessionStatus.COMPLETED }),
      );

      await expect(
        manager.cancelSession(ORG, 'x', USER_ID, 'changed mind'),
      ).rejects.toThrow(BadRequestException);
    });

    it('cancels an in-progress session', async () => {
      sessionRepo.findOne.mockResolvedValue(
        makeSession({ status: NegotiationSessionStatus.IN_PROGRESS }),
      );

      const cancelled = await manager.cancelSession(ORG, 'x', USER_ID, 'changed mind');
      expect(cancelled.status).toBe(NegotiationSessionStatus.CANCELLED);
    });
  });

  describe('getSessionSummary', () => {
    it('buckets sessions by status and computes averages', async () => {
      const qb = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getMany: jest.fn(async () => [
          makeSession({
            status: NegotiationSessionStatus.COMPLETED,
            estimated_savings: 10,
            savings_percentage: 5,
            total_rounds: 3,
          }),
          makeSession({
            status: NegotiationSessionStatus.COMPLETED,
            estimated_savings: 20,
            savings_percentage: 10,
            total_rounds: 5,
          }),
          makeSession({ status: NegotiationSessionStatus.IN_PROGRESS }),
          makeSession({ status: NegotiationSessionStatus.FAILED }),
        ]),
      };
      sessionRepo.createQueryBuilder.mockReturnValue(qb);

      const summary = await manager.getSessionSummary(ORG, USER_ID);

      expect(summary.total).toBe(4);
      expect(summary.by_status.completed).toBe(2);
      expect(summary.by_status.in_progress).toBe(1);
      expect(summary.by_status.failed).toBe(1);
      expect(summary.total_savings).toBe(30);
      expect(summary.average_savings_percentage).toBe(7.5);
      expect(summary.average_rounds).toBe(4);
      expect(summary.active_sessions).toBe(1);
    });
  });
});