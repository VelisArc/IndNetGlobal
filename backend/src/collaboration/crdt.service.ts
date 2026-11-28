import { Injectable, Logger } from '@nestjs/common';

export interface CRDTDocument {
  id: string;
  type: 'text' | 'rich_text' | 'json' | 'counter' | 'set' | 'map' | 'register';
  content: any;
  version: number;
  replicas: Map<string, CRDTReplica>;
}

export interface CRDTReplica {
  replicaId: string;
  clock: Map<string, number>;
  lastUpdate: number;
}

export interface CRDTOperation {
  id: string;
  type: 'insert' | 'delete' | 'update' | 'increment' | 'decrement' | 'add' | 'remove' | 'set';
  path: string[];
  value?: any;
  timestamp: number;
  replicaId: string;
  clock: Map<string, number>;
}

export interface GCounter {
  counts: Map<string, number>;
}

export interface PNCounter {
  positive: GCounter;
  negative: GCounter;
}

export interface LWWRegister {
  value: any;
  timestamp: number;
  replicaId: string;
}

export interface LWWMap {
  entries: Map<string, LWWRegister>;
}

export interface ORSet {
  elements: Map<string, ORSetElement>;
}

export interface ORSetElement {
  value: any;
  addTags: Map<string, Set<string>>;
  removeTags: Map<string, Set<string>>;
}

export interface RGASequence {
  elements: RGAElement[];
}

export interface RGAElement {
  id: string;
  value: any;
  originLeft: string | null;
  originRight: string | null;
  removed: boolean;
  timestamp: number;
  replicaId: string;
}

@Injectable()
export class CRDTService {
  private readonly logger = new Logger(CRDTService.name);
  private documents: Map<string, CRDTDocument> = new Map();

  // ============ G-Counter (Grow-only Counter) ============

  createGCounter(): GCounter {
    return { counts: new Map() };
  }

  gCounterIncrement(counter: GCounter, replicaId: string): GCounter {
    const current = counter.counts.get(replicaId) || 0;
    counter.counts.set(replicaId, current + 1);
    return counter;
  }

  gCounterValue(counter: GCounter): number {
    let sum = 0;
    for (const count of counter.counts.values()) {
      sum += count;
    }
    return sum;
  }

  gCounterMerge(counterA: GCounter, counterB: GCounter): GCounter {
    const merged = { counts: new Map(counterA.counts) };
    for (const [replicaId, count] of counterB.counts) {
      const current = merged.counts.get(replicaId) || 0;
      merged.counts.set(replicaId, Math.max(current, count));
    }
    return merged;
  }

  gCounterCompare(counterA: GCounter, counterB: GCounter): number {
    // Returns 1 if A > B, -1 if A < B, 0 if concurrent
    let aGreater = false;
    let bGreater = false;

    for (const [replicaId, countA] of counterA.counts) {
      const countB = counterB.counts.get(replicaId) || 0;
      if (countA > countB) aGreater = true;
      if (countA < countB) bGreater = true;
    }

    for (const [replicaId, countB] of counterB.counts) {
      if (!counterA.counts.has(replicaId)) {
        if (countB > 0) bGreater = true;
      }
    }

    if (aGreater && !bGreater) return 1;
    if (bGreater && !aGreater) return -1;
    return 0;
  }

  // ============ PN-Counter (Positive-Negative Counter) ============

  createPNCounter(): PNCounter {
    return {
      positive: this.createGCounter(),
      negative: this.createGCounter(),
    };
  }

  pnCounterIncrement(counter: PNCounter, replicaId: string): PNCounter {
    counter.positive = this.gCounterIncrement(counter.positive, replicaId);
    return counter;
  }

  pnCounterDecrement(counter: PNCounter, replicaId: string): PNCounter {
    counter.negative = this.gCounterIncrement(counter.negative, replicaId);
    return counter;
  }

  pnCounterValue(counter: PNCounter): number {
    return this.gCounterValue(counter.positive) - this.gCounterValue(counter.negative);
  }

  pnCounterMerge(counterA: PNCounter, counterB: PNCounter): PNCounter {
    return {
      positive: this.gCounterMerge(counterA.positive, counterB.positive),
      negative: this.gCounterMerge(counterA.negative, counterB.negative),
    };
  }

  // ============ LWW Register (Last-Writer-Wins Register) ============

  createLWWRegister(initialValue: any = null, replicaId: string = ''): LWWRegister {
    return {
      value: initialValue,
      timestamp: Date.now(),
      replicaId,
    };
  }

  lwwRegisterSet(register: LWWRegister, value: any, replicaId: string): LWWRegister {
    const now = Date.now();
    if (now > register.timestamp || (now === register.timestamp && replicaId > register.replicaId)) {
      return { value, timestamp: now, replicaId };
    }
    return register;
  }

  lwwRegisterGet(register: LWWRegister): any {
    return register.value;
  }

  lwwRegisterMerge(registerA: LWWRegister, registerB: LWWRegister): LWWRegister {
    if (registerB.timestamp > registerA.timestamp ||
        (registerB.timestamp === registerA.timestamp && registerB.replicaId > registerA.replicaId)) {
      return registerB;
    }
    return registerA;
  }

  // ============ LWW Map (Last-Writer-Wins Map) ============

  createLWWMap(): LWWMap {
    return { entries: new Map() };
  }

  lwwMapSet(map: LWWMap, key: string, value: any, replicaId: string): LWWMap {
    const current = map.entries.get(key);
    const newRegister = this.lwwRegisterSet(current || this.createLWWRegister(null, replicaId), value, replicaId);
    map.entries.set(key, newRegister);
    return map;
  }

  lwwMapGet(map: LWWMap, key: string): any {
    const register = map.entries.get(key);
    return register ? this.lwwRegisterGet(register) : undefined;
  }

  lwwMapDelete(map: LWWMap, key: string, replicaId: string): LWWMap {
    // Set to a special tombstone value
    const tombstone = { __deleted: true, timestamp: Date.now() };
    map = this.lwwMapSet(map, key, tombstone, replicaId);
    return map;
  }

  lwwMapKeys(map: LWWMap): string[] {
    return Array.from(map.entries.keys()).filter(key => {
      const register = map.entries.get(key);
      return register && !(register.value as any)?.__deleted;
    });
  }

  lwwMapEntries(map: LWWMap): [string, any][] {
    return this.lwwMapKeys(map).map(key => [key, this.lwwMapGet(map, key)]);
  }

  lwwMapMerge(mapA: LWWMap, mapB: LWWMap): LWWMap {
    const merged = { entries: new Map(mapA.entries) };

    for (const [key, registerB] of mapB.entries) {
      const registerA = merged.entries.get(key);
      if (!registerA) {
        merged.entries.set(key, registerB);
      } else {
        merged.entries.set(key, this.lwwRegisterMerge(registerA, registerB));
      }
    }

    return merged;
  }

  // ============ OR-Set (Observed-Remove Set) ============

  createORSet(): ORSet {
    return { elements: new Map() };
  }

  orSetAdd(set: ORSet, value: any, replicaId: string): ORSet {
    const key = JSON.stringify(value);
    let element = set.elements.get(key);

    if (!element) {
      element = {
        value,
        addTags: new Map(),
        removeTags: new Map(),
      };
      set.elements.set(key, element);
    }

    const tag = `${replicaId}-${Date.now()}-${Math.random()}`;
    if (!element.addTags.has(replicaId)) {
      element.addTags.set(replicaId, new Set());
    }
    element.addTags.get(replicaId)!.add(tag);

    return set;
  }

  orSetRemove(set: ORSet, value: any, replicaId: string): ORSet {
    const key = JSON.stringify(value);
    const element = set.elements.get(key);

    if (!element) return set;

    // Add remove tags for all add tags from this replica
    const addTags = element.addTags.get(replicaId) || new Set();
    for (const tag of addTags) {
      if (!element.removeTags.has(replicaId)) {
        element.removeTags.set(replicaId, new Set());
      }
      element.removeTags.get(replicaId)!.add(tag);
    }

    return set;
  }

  orSetContains(set: ORSet, value: any): boolean {
    const key = JSON.stringify(value);
    const element = set.elements.get(key);

    if (!element) return false;

    // Element is present if there are add tags not removed
    for (const [replicaId, addTags] of element.addTags) {
      const removeTags = element.removeTags.get(replicaId) || new Set();
      for (const tag of addTags) {
        if (!removeTags.has(tag)) {
          return true;
        }
      }
    }

    return false;
  }

  orSetValues(set: ORSet): any[] {
    const values: any[] = [];
    for (const element of set.elements.values()) {
      if (this.orSetElementIsPresent(element)) {
        values.push(element.value);
      }
    }
    return values;
  }

  private orSetElementIsPresent(element: ORSetElement): boolean {
    for (const [replicaId, addTags] of element.addTags) {
      const removeTags = element.removeTags.get(replicaId) || new Set();
      for (const tag of addTags) {
        if (!removeTags.has(tag)) {
          return true;
        }
      }
    }
    return false;
  }

  orSetMerge(setA: ORSet, setB: ORSet): ORSet {
    const merged = { elements: new Map(setA.elements) };

    for (const [key, elementB] of setB.elements) {
      const elementA = merged.elements.get(key);

      if (!elementA) {
        merged.elements.set(key, this.cloneElement(elementB));
      } else {
        // Merge add tags
        for (const [replicaId, tags] of elementB.addTags) {
          if (!elementA.addTags.has(replicaId)) {
            elementA.addTags.set(replicaId, new Set());
          }
          for (const tag of tags) {
            elementA.addTags.get(replicaId)!.add(tag);
          }
        }

        // Merge remove tags
        for (const [replicaId, tags] of elementB.removeTags) {
          if (!elementA.removeTags.has(replicaId)) {
            elementA.removeTags.set(replicaId, new Set());
          }
          for (const tag of tags) {
            elementA.removeTags.get(replicaId)!.add(tag);
          }
        }
      }
    }

    return merged;
  }

  private cloneElement(element: ORSetElement): ORSetElement {
    return {
      value: element.value,
      addTags: new Map(Array.from(element.addTags.entries()).map(([k, v]) => [k, new Set(v)])),
      removeTags: new Map(Array.from(element.removeTags.entries()).map(([k, v]) => [k, new Set(v)])),
    };
  }

  // ============ RGA Sequence (Replicated Growable Array) ============

  createRGASequence(): RGASequence {
    return { elements: [] };
  }

  rgaInsert(sequence: RGASequence, value: any, originLeftId: string | null, replicaId: string): RGASequence {
    const element: RGAElement = {
      id: `${replicaId}-${Date.now()}-${Math.random()}`,
      value,
      originLeft: originLeftId,
      originRight: null,
      removed: false,
      timestamp: Date.now(),
      replicaId,
    };

    // Find insertion position
    let insertIndex = 0;
    if (originLeftId) {
      const leftIndex = sequence.elements.findIndex(e => e.id === originLeftId);
      if (leftIndex !== -1) {
        insertIndex = leftIndex + 1;
      }
    }

    sequence.elements.splice(insertIndex, 0, element);
    return sequence;
  }

  rgaDelete(sequence: RGASequence, elementId: string, replicaId: string): RGASequence {
    const element = sequence.elements.find(e => e.id === elementId);
    if (element) {
      element.removed = true;
    }
    return sequence;
  }

  rgaGetValues(sequence: RGASequence): any[] {
    return sequence.elements
      .filter(e => !e.removed)
      .map(e => e.value);
  }

  rgaMerge(sequenceA: RGASequence, sequenceB: RGASequence): RGASequence {
    // Merge by timestamp and ID ordering
    const allElements = new Map<string, RGAElement>();

    for (const elem of [...sequenceA.elements, ...sequenceB.elements]) {
      const existing = allElements.get(elem.id);
      if (!existing || elem.timestamp > existing.timestamp ||
          (elem.timestamp === existing.timestamp && elem.id > existing.id)) {
        allElements.set(elem.id, elem);
      }
    }

    // Sort by RGA ordering
    const sorted = this.rgaSortElements(Array.from(allElements.values()));

    return { elements: sorted };
  }

  private rgaSortElements(elements: RGAElement[]): RGAElement[] {
    // Simple topological sort based on originLeft/originRight
    // In practice, this is more complex
    return elements.sort((a, b) => {
      if (a.timestamp !== b.timestamp) return a.timestamp - b.timestamp;
      return a.id.localeCompare(b.id);
    });
  }

  // ============ Document Management ============

  createDocument(id: string, type: CRDTDocument['type'], initialContent: any = {}): CRDTDocument {
    const doc: CRDTDocument = {
      id,
      type,
      content: initialContent,
      version: 0,
      replicas: new Map(),
    };
    this.documents.set(id, doc);
    return doc;
  }

  getDocument(id: string): CRDTDocument | undefined {
    return this.documents.get(id);
  }

  applyOperation(docId: string, operation: CRDTOperation): boolean {
    const doc = this.documents.get(docId);
    if (!doc) return false;

    switch (operation.type) {
      case 'insert':
      case 'delete':
        if (doc.type === 'text' || doc.type === 'rich_text') {
          doc.content = this.applyTextOperation(doc.content, operation);
        }
        break;
      case 'update':
        doc.content = this.applyUpdate(doc.content, operation);
        break;
      case 'increment':
      case 'decrement':
        doc.content = this.applyCounterOperation(doc.content, operation);
        break;
      case 'add':
      case 'remove':
        doc.content = this.applySetOperation(doc.content, operation);
        break;
      case 'set':
        doc.content = this.applySetValue(doc.content, operation);
        break;
    }

    doc.version++;
    return true;
  }

  private applyTextOperation(content: string, operation: CRDTOperation): string {
    if (operation.type === 'insert' && typeof operation.value === 'string') {
      const requestedPosition = Number(operation.path[0]);
      const pos = Math.min(Math.max(Number.isFinite(requestedPosition) ? requestedPosition : 0, 0), content.length);
      return content.slice(0, pos) + operation.value + content.slice(pos);
    }
    if (operation.type === 'delete' && Number.isFinite(Number(operation.path[0]))) {
      const pos = Math.max(Number(operation.path[0]), 0);
      const parsedLength = Number(operation.path[1]);
      const length = Number.isFinite(parsedLength) && parsedLength > 0 ? parsedLength : 1;
      return content.slice(0, pos) + content.slice(pos + length);
    }
    return content;
  }

  private applyUpdate(content: any, operation: CRDTOperation): any {
    if (typeof content === 'object' && content !== null) {
      let target = content;
      for (let i = 0; i < operation.path.length - 1; i++) {
        const key = operation.path[i];
        if (!(key in target)) target[key] = {};
        target = target[key];
      }
      target[operation.path[operation.path.length - 1]] = operation.value;
    }
    return content;
  }

  private applyCounterOperation(content: number, operation: CRDTOperation): number {
    if (typeof content !== 'number') return content;
    if (operation.type === 'increment') return content + (operation.value || 1);
    if (operation.type === 'decrement') return content - (operation.value || 1);
    return content;
  }

  private applySetOperation(content: any[], operation: CRDTOperation): any[] {
    if (!Array.isArray(content)) return content;
    if (operation.type === 'add') return [...content, operation.value];
    if (operation.type === 'remove') return content.filter(v => v !== operation.value);
    return content;
  }

  private applySetValue(content: any, operation: CRDTOperation): any {
    if (typeof content === 'object' && content !== null) {
      return { ...content, [operation.path[0]]: operation.value };
    }
    return content;
  }

  mergeDocuments(docIdA: string, docIdB: string): CRDTDocument | null {
    const docA = this.documents.get(docIdA);
    const docB = this.documents.get(docIdB);

    if (!docA || !docB) return null;
    if (docA.type !== docB.type) return null;

    let mergedContent: any;

    switch (docA.type) {
      case 'counter':
        mergedContent = this.pnCounterValue(
          this.pnCounterMerge(
            { positive: { counts: new Map([[docIdA, docA.content]]) }, negative: { counts: new Map() } },
            { positive: { counts: new Map([[docIdB, docB.content]]) }, negative: { counts: new Map() } }
          )
        );
        break;
      case 'map':
        mergedContent = this.lwwMapMerge(
          { entries: new Map(Object.entries(docA.content)) },
          { entries: new Map(Object.entries(docB.content)) }
        );
        break;
      case 'set':
        mergedContent = this.orSetMerge(
          { elements: new Map(Object.entries(docA.content).map(([k, v]) => [k, { value: v, addTags: new Map(), removeTags: new Map() }])) },
          { elements: new Map(Object.entries(docB.content).map(([k, v]) => [k, { value: v, addTags: new Map(), removeTags: new Map() }])) }
        );
        break;
      default:
        // For text, use LWW register merge
        mergedContent = docB.content; // Last writer wins
    }

    const merged: CRDTDocument = {
      id: `${docIdA}-${docIdB}-merged`,
      type: docA.type,
      content: mergedContent,
      version: Math.max(docA.version, docB.version) + 1,
      replicas: new Map(),
    };

    return merged;
  }

  // ============ Serialization ============

  serializeDocument(docId: string): string | null {
    const doc = this.documents.get(docId);
    if (!doc) return null;

    return JSON.stringify({
      id: doc.id,
      type: doc.type,
      content: doc.content,
      version: doc.version,
      replicas: Array.from(doc.replicas.entries()),
    });
  }

  deserializeDocument(json: string): CRDTDocument | null {
    try {
      const data = JSON.parse(json);
      const doc: CRDTDocument = {
        id: data.id,
        type: data.type,
        content: data.content,
        version: data.version,
        replicas: new Map(data.replicas),
      };
      this.documents.set(doc.id, doc);
      return doc;
    } catch {
      return null;
    }
  }

  // ============ Utility ============

  generateReplicaId(): string {
    return `replica-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  createClock(replicaId: string): Map<string, number> {
    const clock = new Map<string, number>();
    clock.set(replicaId, 1);
    return clock;
  }

  incrementClock(clock: Map<string, number>, replicaId: string): Map<string, number> {
    const current = clock.get(replicaId) || 0;
    clock.set(replicaId, current + 1);
    return clock;
  }

  mergeClocks(clockA: Map<string, number>, clockB: Map<string, number>): Map<string, number> {
    const merged = new Map(clockA);
    for (const [replicaId, time] of clockB) {
      const current = merged.get(replicaId) || 0;
      merged.set(replicaId, Math.max(current, time));
    }
    return merged;
  }

  happensBefore(clockA: Map<string, number>, clockB: Map<string, number>): boolean {
    let atLeastOneLess = false;
    for (const [replicaId, timeA] of clockA) {
      const timeB = clockB.get(replicaId) || 0;
      if (timeA > timeB) return false;
      if (timeA < timeB) atLeastOneLess = true;
    }
    for (const [replicaId, timeB] of clockB) {
      if (!clockA.has(replicaId) && timeB > 0) {
        atLeastOneLess = true;
      }
    }
    return atLeastOneLess;
  }

  concurrent(clockA: Map<string, number>, clockB: Map<string, number>): boolean {
    return !this.happensBefore(clockA, clockB) && !this.happensBefore(clockB, clockA);
  }
}
