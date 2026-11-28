import { Injectable, Logger } from '@nestjs/common';

export interface TextOperation {
  type: 'insert' | 'delete' | 'retain';
  position: number;
  text?: string;
  length?: number;
  attributes?: Record<string, any>;
}

export interface CompositeOperation {
  id: string;
  userId: string;
  documentId: string;
  baseVersion: number;
  operations: TextOperation[];
  timestamp: number;
}

@Injectable()
export class OperationalTransformService {
  private readonly logger = new Logger(OperationalTransformService.name);

  // Transform operation A against operation B
  // Returns transformed A' that can be applied after B
  transform(operationA: TextOperation, operationB: TextOperation): TextOperation {
    const transformed = { ...operationA };

    if (operationA.type === 'insert' && operationB.type === 'insert') {
      if (operationA.position > operationB.position ||
          (operationA.position === operationB.position && operationA.text! > operationB.text!)) {
        transformed.position += operationB.text!.length;
      }
    } else if (operationA.type === 'insert' && operationB.type === 'delete') {
      if (operationA.position > operationB.position) {
        transformed.position -= Math.min(operationB.length!, operationA.position - operationB.position);
      }
    } else if (operationA.type === 'delete' && operationB.type === 'insert') {
      if (operationA.position >= operationB.position) {
        transformed.position += operationB.text!.length;
      }
    } else if (operationA.type === 'delete' && operationB.type === 'delete') {
      if (operationA.position >= operationB.position + operationB.length!) {
        transformed.position -= operationB.length!;
      } else if (operationA.position + operationA.length! <= operationB.position) {
        // No change needed
      } else {
        // Overlapping deletes - complex case
        const overlapStart = Math.max(operationA.position, operationB.position);
        const overlapEnd = Math.min(
          operationA.position + operationA.length!,
          operationB.position + operationB.length!
        );
        const overlap = Math.max(0, overlapEnd - overlapStart);

        if (operationA.position < operationB.position) {
          transformed.length = operationA.length! - overlap;
        } else {
          transformed.position = operationB.position;
          transformed.length = operationA.length! - overlap;
        }
      }
    }

    return transformed;
  }

  // Transform composite operation against another composite operation
  transformComposite(opA: CompositeOperation, opB: CompositeOperation): CompositeOperation {
    let transformedOps = [...opA.operations];

    for (const componentB of opB.operations) {
      transformedOps = transformedOps.map((componentA) => this.transform(componentA, componentB));
    }

    return {
      ...opA,
      operations: transformedOps,
      baseVersion: opB.baseVersion + opB.operations.length,
    };
  }

  // Transform operation against a list of operations
  transformAgainstHistory(
    operation: CompositeOperation,
    history: CompositeOperation[]
  ): CompositeOperation {
    let transformed = operation;

    for (const histOp of history) {
      if (histOp.id === operation.id) continue;
      transformed = this.transformComposite(transformed, histOp);
    }

    return transformed;
  }

  // Compose multiple operations into one
  compose(operations: TextOperation[]): TextOperation[] {
    if (operations.length <= 1) return operations;

    const composed: TextOperation[] = [];
    let current = { ...operations[0] };

    for (let i = 1; i < operations.length; i++) {
      const next = operations[i];

      // Try to merge adjacent inserts
      if (current.type === 'insert' && next.type === 'insert' &&
          current.position + current.text!.length === next.position) {
        current.text += next.text;
        continue;
      }

      // Try to merge adjacent deletes
      if (current.type === 'delete' && next.type === 'delete' &&
          current.position === next.position) {
        current.length! += next.length!;
        continue;
      }

      composed.push(current);
      current = { ...next };
    }

    composed.push(current);
    return composed;
  }

  // Apply operation to document content
  applyOperation(content: string, operation: TextOperation): string {
    switch (operation.type) {
      case 'insert':
        return (
          content.slice(0, operation.position) +
          (operation.text || '') +
          content.slice(operation.position)
        );
      case 'delete':
        return (
          content.slice(0, operation.position) +
          content.slice(operation.position + (operation.length || 0))
        );
      case 'retain':
        return content; // No change
      default:
        return content;
    }
  }

  // Apply composite operation to document
  applyCompositeOperation(content: string, operation: CompositeOperation): string {
    let result = content;
    for (const op of operation.operations) {
      result = this.applyOperation(result, op);
    }
    return result;
  }

  // Invert operation (for undo)
  invert(operation: TextOperation, originalContent: string): TextOperation {
    switch (operation.type) {
      case 'insert':
        return {
          type: 'delete',
          position: operation.position,
          length: operation.text!.length,
        };
      case 'delete':
        const deletedText = originalContent.slice(
          operation.position,
          operation.position + (operation.length || 0)
        );
        return {
          type: 'insert',
          position: operation.position,
          text: deletedText,
        };
      case 'retain':
        return { ...operation };
      default:
        return operation;
    }
  }

  // Invert composite operation
  invertComposite(operation: CompositeOperation, originalContent: string): CompositeOperation {
    const invertedOps = operation.operations
      .slice()
      .reverse()
      .map(op => this.invert(op, originalContent));

    // Adjust positions for inverted operations
    let offset = 0;
    for (const op of invertedOps) {
      if (op.type === 'insert') {
        op.position += offset;
        offset += op.text!.length;
      } else if (op.type === 'delete') {
        op.position += offset;
        offset -= op.length!;
      }
    }

    return {
      ...operation,
      operations: invertedOps,
    };
  }

  // Check if two operations conflict
  hasConflict(opA: TextOperation, opB: TextOperation): boolean {
    if (opA.type === 'insert' && opB.type === 'insert') {
      return opA.position === opB.position;
    }

    if (opA.type === 'delete' && opB.type === 'delete') {
      const aStart = opA.position;
      const aEnd = opA.position + (opA.length || 0);
      const bStart = opB.position;
      const bEnd = opB.position + (opB.length || 0);
      return !(aEnd <= bStart || bEnd <= aStart); // Overlap
    }

    if (opA.type === 'insert' && opB.type === 'delete') {
      return opA.position >= opB.position && opA.position < opB.position + (opB.length || 0);
    }

    if (opA.type === 'delete' && opB.type === 'insert') {
      return opB.position >= opA.position && opB.position < opA.position + (opA.length || 0);
    }

    return false;
  }

  // Create insert operation
  static createInsert(position: number, text: string, attributes?: Record<string, any>): TextOperation {
    return { type: 'insert', position, text, attributes };
  }

  // Create delete operation
  static createDelete(position: number, length: number): TextOperation {
    return { type: 'delete', position, length };
  }

  // Create retain operation
  static createRetain(position: number, length: number, attributes?: Record<string, any>): TextOperation {
    return { type: 'retain', position, length, attributes };
  }
}
