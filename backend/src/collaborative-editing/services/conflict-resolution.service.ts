import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DocumentOperationEntity, OperationType, OperationStatus } from '../entities/document-operation.entity';
import { CollaborativeDocumentEntity } from '../entities/collaborative-document.entity';
import { OperationalTransformService, TextOperation, CompositeOperation } from './operational-transform.service';
import { EventEmitter2 } from '@nestjs/event-emitter';

export interface Conflict {
  id: string;
  documentId: string;
  operationId: string;
  conflictingOperationId: string;
  type: 'concurrent_edit' | 'delete_vs_edit' | 'format_conflict' | 'structure_conflict';
  severity: 'low' | 'medium' | 'high';
  description: string;
  operations: {
    local: TextOperation[];
    remote: TextOperation[];
  };
  resolution?: 'auto' | 'manual' | 'server_wins' | 'client_wins' | 'merge';
  resolvedAt?: Date;
  resolvedBy?: string;
}

export interface ConflictResolution {
  conflictId: string;
  resolution: 'auto' | 'manual' | 'server_wins' | 'client_wins' | 'merge';
  mergedOperations?: TextOperation[];
  resolvedBy: string;
  resolvedAt: Date;
}

@Injectable()
export class ConflictResolutionService {
  private readonly logger = new Logger(ConflictResolutionService.name);
  private conflicts = new Map<string, Conflict>();

  constructor(
    @InjectRepository(DocumentOperationEntity)
    private readonly operationRepo: Repository<DocumentOperationEntity>,
    @InjectRepository(CollaborativeDocumentEntity)
    private readonly documentRepo: Repository<CollaborativeDocumentEntity>,
    private readonly otService: OperationalTransformService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async detectConflicts(
    documentId: string,
    newOperation: CompositeOperation
  ): Promise<Conflict[]> {
    const conflicts: Conflict[] = [];

    // Get recent operations that might conflict
    const recentOps = await this.operationRepo.find({
      where: {
        document_id: documentId,
        status: OperationStatus.APPLIED,
      },
      order: { created_at: 'DESC' },
      take: 50,
    });

    for (const recentOp of recentOps) {
      if (recentOp.id === newOperation.id) continue;
      if (recentOp.user_id === newOperation.userId) continue; // Same user operations don't conflict

      const remoteComposite: CompositeOperation = {
        id: recentOp.id,
        userId: recentOp.user_id,
        documentId,
        baseVersion: recentOp.base_version,
        operations: recentOp.operation as TextOperation[],
        timestamp: recentOp.created_at.getTime(),
      };

      // Check for conflicts
      const conflict = this.checkForConflict(newOperation, remoteComposite);
      if (conflict) {
        conflicts.push(conflict);
        this.conflicts.set(conflict.id, conflict);
      }
    }

    return conflicts;
  }

  private checkForConflict(local: CompositeOperation, remote: CompositeOperation): Conflict | null {
    let conflictType: Conflict['type'] | null = null;
    let severity: Conflict['severity'] = 'low';
    let description = '';

    for (const localOp of local.operations) {
      for (const remoteOp of remote.operations) {
        if (this.otService.hasConflict(localOp, remoteOp)) {
          // Determine conflict type
          if (localOp.type === 'insert' && remoteOp.type === 'insert') {
            conflictType = 'concurrent_edit';
            severity = 'medium';
            description = `Concurrent inserts at position ${localOp.position}`;
          } else if (localOp.type === 'delete' && remoteOp.type === 'delete') {
            conflictType = 'delete_vs_edit';
            severity = 'high';
            description = `Concurrent deletes overlapping`;
          } else if (localOp.type === 'insert' && remoteOp.type === 'delete') {
            conflictType = 'delete_vs_edit';
            severity = 'high';
            description = `Insert in deleted region`;
          } else if (localOp.type === 'delete' && remoteOp.type === 'insert') {
            conflictType = 'delete_vs_edit';
            severity = 'high';
            description = `Delete of inserted text`;
          } else if (
            localOp.attributes &&
            remoteOp.attributes &&
            Object.keys(localOp.attributes).some(
              (key) => key in remoteOp.attributes && localOp.attributes[key] !== remoteOp.attributes[key],
            )
          ) {
            conflictType = 'format_conflict';
            severity = 'low';
            description = `Concurrent formatting changes`;
          }

          if (conflictType) {
            return {
              id: `conflict_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
              documentId: local.documentId,
              operationId: local.id,
              conflictingOperationId: remote.id,
              type: conflictType,
              severity,
              description,
              operations: {
                local: local.operations,
                remote: remote.operations,
              },
            };
          }
        }
      }
    }

    return null;
  }

  async resolveConflict(resolution: ConflictResolution): Promise<CompositeOperation | null> {
    const conflict = this.conflicts.get(resolution.conflictId);
    if (!conflict) {
      throw new Error(`Conflict ${resolution.conflictId} not found`);
    }

    let resolvedOps: TextOperation[];

    switch (resolution.resolution) {
      case 'server_wins':
        resolvedOps = conflict.operations.remote;
        break;
      case 'client_wins':
        resolvedOps = conflict.operations.local;
        break;
      case 'merge':
        resolvedOps = await this.mergeOperations(conflict.operations.local, conflict.operations.remote);
        break;
      case 'auto':
        resolvedOps = await this.autoResolve(conflict);
        break;
      case 'manual':
        if (!resolution.mergedOperations) {
          throw new Error('Manual resolution requires mergedOperations');
        }
        resolvedOps = resolution.mergedOperations;
        break;
    }

    // Create resolved composite operation
    const resolvedComposite: CompositeOperation = {
      id: `resolved_${conflict.operationId}`,
      userId: conflict.operationId.split('_')[1] || 'system',
      documentId: conflict.documentId,
      baseVersion: 0, // Will be set by caller
      operations: resolvedOps,
      timestamp: Date.now(),
    };

    conflict.resolution = resolution.resolution;
    conflict.resolvedAt = resolution.resolvedAt;
    conflict.resolvedBy = resolution.resolvedBy;

    this.eventEmitter.emit('collaborative.conflict.resolved', {
      conflictId: conflict.id,
      resolution: resolution.resolution,
      resolvedBy: resolution.resolvedBy,
    });

    return resolvedComposite;
  }

  private async mergeOperations(
    local: TextOperation[],
    remote: TextOperation[]
  ): Promise<TextOperation[]> {
    // Sort all operations by position
    const allOps = [...local, ...remote].sort((a, b) => a.position - b.position);

    // Group by position and merge
    const merged: TextOperation[] = [];
    let current: TextOperation | null = null;

    for (const op of allOps) {
      if (!current) {
        current = { ...op };
        continue;
      }

      // Try to merge adjacent inserts
      if (current.type === 'insert' && op.type === 'insert' &&
          current.position + current.text!.length === op.position) {
        current.text += op.text;
        continue;
      }

      // Try to merge adjacent deletes
      if (current.type === 'delete' && op.type === 'delete' &&
          current.position === op.position) {
        current.length! += op.length!;
        continue;
      }

      // For conflicting operations at same position, keep both but adjust
      if (current.position === op.position && current.type !== op.type) {
        // Insert before delete
        if (current.type === 'insert' && op.type === 'delete') {
          merged.push(current);
          current = { ...op };
          continue;
        }
        // Delete before insert - adjust insert position
        if (current.type === 'delete' && op.type === 'insert') {
          op.position += current.length!;
          merged.push(current);
          current = { ...op };
          continue;
        }
      }

      merged.push(current);
      current = { ...op };
    }

    if (current) merged.push(current);

    return merged;
  }

  private async autoResolve(conflict: Conflict): Promise<TextOperation[]> {
    // Auto-resolution strategy based on conflict type
    switch (conflict.type) {
      case 'concurrent_edit':
        // For concurrent inserts, merge them in order
        return this.mergeOperations(conflict.operations.local, conflict.operations.remote);

      case 'delete_vs_edit':
        // If one deletes what other edits, prefer the edit (more info preserved)
        const hasInsert = conflict.operations.local.some(o => o.type === 'insert') ||
                          conflict.operations.remote.some(o => o.type === 'insert');
        if (hasInsert) {
          // Keep inserts, drop deletes
          return [
            ...conflict.operations.local.filter(o => o.type !== 'delete'),
            ...conflict.operations.remote.filter(o => o.type !== 'delete'),
          ];
        }
        return conflict.operations.remote; // Default to server

      case 'format_conflict':
        // Merge formatting - keep both if compatible
        return this.mergeOperations(conflict.operations.local, conflict.operations.remote);

      default:
        return conflict.operations.remote; // Server wins by default
    }
  }

  async getConflict(conflictId: string): Promise<Conflict | null> {
    return this.conflicts.get(conflictId) || null;
  }

  async getDocumentConflicts(documentId: string): Promise<Conflict[]> {
    return Array.from(this.conflicts.values()).filter(c => c.documentId === documentId);
  }

  async getUnresolvedConflicts(documentId: string): Promise<Conflict[]> {
    return Array.from(this.conflicts.values())
      .filter(c => c.documentId === documentId && !c.resolution);
  }

  async createSuggestion(
    documentId: string,
    userId: string,
    operations: TextOperation[],
    description: string
  ): Promise<DocumentOperationEntity> {
    const document = await this.documentRepo.findOne({ where: { id: documentId } });
    if (!document) throw new Error(`Document ${documentId} not found`);

    const operation = this.operationRepo.create({
      document_id: documentId,
      user_id: userId,
      type: OperationType.SUGGESTION,
      operation: { operations, description },
      version: document.version,
      base_version: document.version,
      status: OperationStatus.PENDING,
      metadata: {},
    });

    return this.operationRepo.save(operation);
  }

  async acceptSuggestion(
    suggestionId: string,
    userId: string
  ): Promise<DocumentOperationEntity> {
    const suggestion = await this.operationRepo.findOne({ where: { id: suggestionId } });
    if (!suggestion) throw new Error(`Suggestion ${suggestionId} not found`);

    if (suggestion.type !== OperationType.SUGGESTION) {
      throw new Error('Operation is not a suggestion');
    }

    // Apply the suggestion as a normal operation
    const ops = suggestion.operation.operations as TextOperation[];
    const document = await this.documentRepo.findOne({ where: { id: suggestion.document_id } });
    if (!document) throw new Error(`Document not found`);

    let newContent = document.content;
    if (typeof newContent === 'string') {
      for (const op of ops) {
        newContent = this.otService.applyOperation(newContent, op);
      }
    }

    document.content = newContent;
    document.version++;
    document.last_edited_at = new Date();
    document.last_edited_by = userId;
    await this.documentRepo.save(document);

    // Create acceptance operation
    const acceptOp = this.operationRepo.create({
      document_id: suggestion.document_id,
      user_id: userId,
      type: OperationType.ACCEPT_SUGGESTION,
      operation: { suggestion_id: suggestionId, operations: ops },
      version: document.version,
      base_version: document.version - 1,
      status: OperationStatus.APPLIED,
    });

    suggestion.status = OperationStatus.APPLIED;
    await this.operationRepo.save(suggestion);

    return this.operationRepo.save(acceptOp);
  }

  async rejectSuggestion(
    suggestionId: string,
    userId: string
  ): Promise<DocumentOperationEntity> {
    const suggestion = await this.operationRepo.findOne({ where: { id: suggestionId } });
    if (!suggestion) throw new Error(`Suggestion ${suggestionId} not found`);

    suggestion.status = OperationStatus.REJECTED;
    await this.operationRepo.save(suggestion);

    const rejectOp = this.operationRepo.create({
      document_id: suggestion.document_id,
      user_id: userId,
      type: OperationType.REJECT_SUGGESTION,
      operation: { suggestion_id: suggestionId },
      version: suggestion.version,
      base_version: suggestion.version,
      status: OperationStatus.APPLIED,
    });

    return this.operationRepo.save(rejectOp);
  }
}
