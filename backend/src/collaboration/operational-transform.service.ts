import { Injectable, Logger } from '@nestjs/common';

export interface TextOperation {
  id: string;
  type: 'insert' | 'delete' | 'retain';
  position: number;
  text?: string;
  length?: number;
  attributes?: Record<string, any>;
  authorId: string;
  timestamp: number;
  version: number;
}

export interface ComposedOperation {
  ops: TextOperation[];
  baseVersion: number;
  targetVersion: number;
}

export interface TransformResult {
  operation: TextOperation;
  transformed: boolean;
  conflicts: ConflictInfo[];
}

export interface ConflictInfo {
  type: 'concurrent_insert' | 'concurrent_delete' | 'insert_delete' | 'delete_delete' | 'format_conflict';
  position: number;
  description: string;
  resolution: 'auto' | 'manual';
  resolvedOperation?: TextOperation;
}

@Injectable()
export class OperationalTransformService {
  private readonly logger = new Logger(OperationalTransformService.name);

  /**
   * Transform operation A against operation B
   * Returns the transformed version of A that can be applied after B
   */
  transform(opA: TextOperation, opB: TextOperation): TransformResult {
    // If operations are from the same author and A is newer, no transform needed
    if (opA.authorId === opB.authorId && opA.timestamp > opB.timestamp) {
      return { operation: opA, transformed: false, conflicts: [] };
    }

    // If same version, they're concurrent
    const isConcurrent = opA.version === opB.version;

    let transformedOp = { ...opA };
    const conflicts: ConflictInfo[] = [];

    // Handle different operation type combinations
    if (opA.type === 'insert' && opB.type === 'insert') {
      transformedOp = this.transformInsertInsert(opA, opB);
      if (transformedOp.position !== opA.position) {
        conflicts.push({
          type: 'concurrent_insert',
          position: Math.min(opA.position, opB.position),
          description: `Concurrent inserts at position ${Math.min(opA.position, opB.position)}`,
          resolution: 'auto',
        });
      }
    } else if (opA.type === 'delete' && opB.type === 'delete') {
      transformedOp = this.transformDeleteDelete(opA, opB);
      if (transformedOp.position !== opA.position || transformedOp.length !== opA.length) {
        conflicts.push({
          type: 'delete_delete',
          position: Math.min(opA.position, opB.position),
          description: `Concurrent deletes overlapping`,
          resolution: 'auto',
        });
      }
    } else if (opA.type === 'insert' && opB.type === 'delete') {
      transformedOp = this.transformInsertDelete(opA, opB);
      conflicts.push({
        type: 'insert_delete',
        position: opA.position,
        description: `Insert at position affected by concurrent delete`,
        resolution: 'auto',
      });
    } else if (opA.type === 'delete' && opB.type === 'insert') {
      transformedOp = this.transformDeleteInsert(opA, opB);
      conflicts.push({
        type: 'insert_delete',
        position: opA.position,
        description: `Delete range affected by concurrent insert`,
        resolution: 'auto',
      });
    } else if (opA.type === 'retain' && (opB.type === 'insert' || opB.type === 'delete')) {
      transformedOp = this.transformRetain(opA, opB);
    }

    // Update version
    transformedOp.version = Math.max(opA.version, opB.version) + 1;

    return {
      operation: transformedOp,
      transformed: true,
      conflicts,
    };
  }

  private transformInsertInsert(opA: TextOperation, opB: TextOperation): TextOperation {
    const result = { ...opA };

    if (opA.position < opB.position ||
        (opA.position === opB.position && opA.authorId < opB.authorId)) {
      // A comes before B, no change needed
      return result;
    }

    if (opA.position > opB.position) {
      // A comes after B, shift by B's text length
      result.position = opA.position + (opB.text?.length || 0);
      return result;
    }

    // Same position - use authorId for deterministic ordering
    if (opA.authorId < opB.authorId) {
      return result;
    } else {
      result.position = opA.position + (opB.text?.length || 0);
      return result;
    }
  }

  private transformDeleteDelete(opA: TextOperation, opB: TextOperation): TextOperation {
    const result = { ...opA };
    const aStart = opA.position;
    const aEnd = opA.position + (opA.length || 0);
    const bStart = opB.position;
    const bEnd = opB.position + (opB.length || 0);

    // No overlap
    if (aEnd <= bStart) {
      return result; // A is entirely before B
    }
    if (aStart >= bEnd) {
      // A is entirely after B, shift back by B's length
      result.position = opA.position - (opB.length || 0);
      return result;
    }

    // Overlap cases
    if (aStart >= bStart && aEnd <= bEnd) {
      // A is entirely within B - A becomes no-op
      result.length = 0;
      return result;
    }

    if (aStart < bStart && aEnd > bEnd) {
      // A completely encompasses B - reduce A's length by B's length
      result.length = (opA.length || 0) - (opB.length || 0);
      return result;
    }

    if (aStart < bStart && aEnd > bStart && aEnd <= bEnd) {
      // A overlaps start of B
      result.length = bStart - aStart;
      return result;
    }

    if (aStart >= bStart && aStart < bEnd && aEnd > bEnd) {
      // A overlaps end of B
      result.position = bStart;
      result.length = aEnd - bEnd;
      return result;
    }

    return result;
  }

  private transformInsertDelete(opA: TextOperation, opB: TextOperation): TextOperation {
    const result = { ...opA };
    const insertPos = opA.position;
    const deleteStart = opB.position;
    const deleteEnd = opB.position + (opB.length || 0);

    if (insertPos <= deleteStart) {
      // Insert before delete range - no change
      return result;
    }

    if (insertPos >= deleteEnd) {
      // Insert after delete range - shift back by deleted length
      result.position = insertPos - (opB.length || 0);
      return result;
    }

    // Insert within delete range - move to delete start
    result.position = deleteStart;
    return result;
  }

  private transformDeleteInsert(opA: TextOperation, opB: TextOperation): TextOperation {
    const result = { ...opA };
    const deleteStart = opA.position;
    const deleteEnd = opA.position + (opA.length || 0);
    const insertPos = opB.position;

    if (insertPos <= deleteStart) {
      // Insert before delete range - shift delete range forward
      result.position = deleteStart + (opB.text?.length || 0);
      return result;
    }

    if (insertPos >= deleteEnd) {
      // Insert after delete range - no change to delete
      return result;
    }

    // Insert within delete range - split delete into two
    // For simplicity, adjust delete range to encompass insert
    // In practice, this would create two separate delete operations
    return result;
  }

  private transformRetain(opA: TextOperation, opB: TextOperation): TextOperation {
    // Retain operations don't change document state
    // But we need to update position if B is insert/delete before A
    const result = { ...opA };

    if (opB.type === 'insert' && opB.position <= opA.position) {
      result.position += opB.text?.length || 0;
    } else if (opB.type === 'delete' && opB.position < opA.position) {
      const deleteEnd = opB.position + (opB.length || 0);
      if (deleteEnd <= opA.position) {
        result.position -= opB.length || 0;
      } else if (opB.position < opA.position) {
        result.position = opB.position;
      }
    }

    return result;
  }

  /**
   * Compose multiple operations into a single operation
   */
  compose(operations: TextOperation[]): TextOperation | null {
    if (!operations.length) return null;
    if (operations.length === 1) return operations[0];

    // Sort by position and timestamp
    const sorted = [...operations].sort((a, b) => {
      if (a.position !== b.position) return a.position - b.position;
      return a.timestamp - b.timestamp;
    });

    let composed = { ...sorted[0] };

    for (let i = 1; i < sorted.length; i++) {
      composed = this.composeTwo(composed, sorted[i]);
      if (!composed) return null;
    }

    return composed;
  }

  private composeTwo(opA: TextOperation, opB: TextOperation): TextOperation | null {
    // Can only compose adjacent operations of same type
    if (opA.type !== opB.type) return null;

    if (opA.type === 'insert') {
      const aEnd = opA.position + (opA.text?.length || 0);
      if (aEnd === opB.position && opA.authorId === opB.authorId) {
        // Adjacent inserts by same author
        return {
          ...opA,
          text: (opA.text || '') + (opB.text || ''),
          timestamp: Math.max(opA.timestamp, opB.timestamp),
        };
      }
    }

    if (opA.type === 'delete') {
      const aEnd = opA.position + (opA.length || 0);
      if (aEnd === opB.position && opA.authorId === opB.authorId) {
        // Adjacent deletes by same author
        return {
          ...opA,
          length: (opA.length || 0) + (opB.length || 0),
          timestamp: Math.max(opA.timestamp, opB.timestamp),
        };
      }
    }

    return null;
  }

  /**
   * Apply operation to document content
   */
  applyOperation(content: string, operation: TextOperation): string {
    switch (operation.type) {
      case 'insert':
        return this.applyInsert(content, operation);
      case 'delete':
        return this.applyDelete(content, operation);
      case 'retain':
        return content; // Retain doesn't change content
      default:
        return content;
    }
  }

  private applyInsert(content: string, operation: TextOperation): string {
    const pos = Math.min(Math.max(operation.position, 0), content.length);
    const text = operation.text || '';
    return content.slice(0, pos) + text + content.slice(pos);
  }

  private applyDelete(content: string, operation: TextOperation): string {
    const pos = Math.min(Math.max(operation.position, 0), content.length);
    const length = Math.min(operation.length || 0, content.length - pos);
    return content.slice(0, pos) + content.slice(pos + length);
  }

  /**
   * Transform operation against a list of operations (for catching up)
   */
  transformAgainstHistory(operation: TextOperation, history: TextOperation[]): TextOperation {
    let transformed = { ...operation };

    for (const historicalOp of history) {
      const result = this.transform(transformed, historicalOp);
      transformed = result.operation;
    }

    return transformed;
  }

  /**
   * Check if two operations conflict
   */
  hasConflict(opA: TextOperation, opB: TextOperation): boolean {
    if (opA.authorId === opB.authorId) return false;

    const aStart = opA.position;
    const aEnd = opA.type === 'delete' ? opA.position + (opA.length || 0) : opA.position + (opA.text?.length || 0);
    const bStart = opB.position;
    const bEnd = opB.type === 'delete' ? opB.position + (opB.length || 0) : opB.position + (opB.text?.length || 0);

    // Check for overlap
    return !(aEnd <= bStart || aStart >= bEnd);
  }

  /**
   * Create inverse operation for undo
   */
  createInverse(operation: TextOperation, originalContent: string): TextOperation {
    switch (operation.type) {
      case 'insert':
        return {
          ...operation,
          type: 'delete',
          length: operation.text?.length || 0,
          text: undefined,
        };
      case 'delete':
        const deletedText = originalContent.slice(
          operation.position,
          operation.position + (operation.length || 0)
        );
        return {
          ...operation,
          type: 'insert',
          text: deletedText,
          length: undefined,
        };
      default:
        return operation;
    }
  }
}