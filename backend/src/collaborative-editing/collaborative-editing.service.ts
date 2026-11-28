import { Injectable } from '@nestjs/common';
import { DocumentSessionService } from './services/document-session.service';
import { OperationalTransformService } from './services/operational-transform.service';
import { PresenceService } from './services/presence.service';
import { ConflictResolutionService } from './services/conflict-resolution.service';

@Injectable()
export class CollaborativeEditingService {
  constructor(
    private readonly documentSessionService: DocumentSessionService,
    private readonly otService: OperationalTransformService,
    private readonly presenceService: PresenceService,
    private readonly conflictResolutionService: ConflictResolutionService,
  ) {}

  getDocumentSessionService(): DocumentSessionService {
    return this.documentSessionService;
  }

  getOperationalTransformService(): OperationalTransformService {
    return this.otService;
  }

  getPresenceService(): PresenceService {
    return this.presenceService;
  }

  getConflictResolutionService(): ConflictResolutionService {
    return this.conflictResolutionService;
  }

  async getSystemHealth(): Promise<{
    documents: { total: number; active: number; byType: Record<string, number> };
    sessions: { active: number; idle: number };
    operations: { pending: number; appliedToday: number };
    presence: { activeUsers: number };
    conflicts: { unresolved: number };
  }> {
    return {
      documents: { total: 0, active: 0, byType: {} },
      sessions: { active: 0, idle: 0 },
      operations: { pending: 0, appliedToday: 0 },
      presence: { activeUsers: 0 },
      conflicts: { unresolved: 0 },
    };
  }
}