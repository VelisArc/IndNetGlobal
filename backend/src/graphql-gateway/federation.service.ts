import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { composeServices } from '@apollo/composition';
import { parse } from 'graphql';
import { SubgraphConfig, FederatedSchema, CompositionError } from './interfaces';
import { SubgraphManagerService } from './subgraph-manager.service';
import * as fs from 'fs/promises';
import * as path from 'path';
import * as crypto from 'crypto';

@Injectable()
export class FederationService implements OnModuleInit {
  private readonly logger = new Logger(FederationService.name);
  private currentSupergraph: FederatedSchema | null = null;
  private compositionCache: Map<string, string> = new Map();

  constructor(
    private readonly eventEmitter: EventEmitter2,
    private readonly subgraphManager: SubgraphManagerService,
  ) {}

  async onModuleInit() {
    await this.composeSupergraph();
    this.logger.log('Federation Service initialized');
  }

  async composeSupergraph(subgraphs?: SubgraphConfig[]): Promise<string> {
    const subgraphList = subgraphs || await this.subgraphManager.getActiveSubgraphs();

    if (subgraphList.length === 0) {
      this.logger.warn('No subgraphs available for composition');
      return '';
    }

    this.logger.log(`Composing supergraph from ${subgraphList.length} subgraphs...`);
    const startTime = Date.now();

    try {
      const composition = await this.composeServices(subgraphList);
      const supergraphSdl = composition.supergraphSdl;

      const hash = this.computeHash(supergraphSdl);

      this.currentSupergraph = {
        sdl: supergraphSdl,
        subgraphs: subgraphList,
        hash,
        composedAt: new Date(),
        compositionErrors: composition.hints.map((hint) => ({
          code: hint.definition.code,
          message: hint.message,
          subgraph: 'composition',
          severity: 'warning' as const,
        })),
      };

      // Cache the composed schema
      this.compositionCache.set(hash, supergraphSdl);

      // Persist to file for debugging
      await this.persistSupergraph(supergraphSdl, hash);

      const duration = Date.now() - startTime;
      this.logger.log(`Supergraph composed successfully in ${duration}ms (hash: ${hash})`);

      this.eventEmitter.emit('federation.composed', {
        subgraphCount: subgraphList.length,
        hash,
        duration,
      });

      return supergraphSdl;
    } catch (error) {
      this.logger.error(`Supergraph composition failed: ${error.message}`, error.stack);
      this.eventEmitter.emit('federation.composition_failed', { error: error.message });
      throw error;
    }
  }

  private async composeServices(subgraphs: SubgraphConfig[]) {
    const services = await Promise.all(subgraphs.map(async (subgraph) => ({
      name: subgraph.name,
      url: subgraph.routingUrl || subgraph.url,
      typeDefs: parse(await this.getSubgraphSchema(subgraph)),
    })));
    const result = composeServices(services);
    if (!('supergraphSdl' in result)) {
      throw new Error(result.errors.map((error) => error.message).join('\n'));
    }
    return result;
  }

  private async getSubgraphSchema(subgraph: SubgraphConfig): Promise<string> {
    if (subgraph.schema?.trim()) return subgraph.schema;

    const endpoint = subgraph.routingUrl || subgraph.url;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        ...subgraph.headers,
      },
      body: JSON.stringify({ query: 'query __ApolloGetServiceDefinition__ { _service { sdl } }' }),
      signal: AbortSignal.timeout(Math.max(1, Math.min(subgraph.timeout || 5000, 30000))),
    });

    if (!response.ok) {
      throw new Error(`Subgraph ${subgraph.name} schema request failed with HTTP ${response.status}`);
    }

    const payload = await response.json() as {
      data?: { _service?: { sdl?: string } };
      errors?: Array<{ message: string }>;
    };
    const schema = payload.data?._service?.sdl;
    if (!schema || payload.errors?.length) {
      const message = payload.errors?.map((error) => error.message).join('; ');
      throw new Error(`Subgraph ${subgraph.name} did not provide a federated schema${message ? `: ${message}` : ''}`);
    }
    return schema;
  }

  async validateComposition(subgraphs: SubgraphConfig[]): Promise<{
    valid: boolean;
    errors: CompositionError[];
    warnings: CompositionError[];
  }> {
    try {
      const composition = await this.composeServices(subgraphs);
      return {
        valid: true,
        errors: [],
        warnings: composition.hints.map((hint) => ({
          code: hint.definition.code,
          message: hint.message,
          subgraph: 'composition',
          severity: 'warning' as const,
        })),
      };
    } catch (error) {
      return {
        valid: false,
        errors: [{
          code: 'COMPOSITION_FAILED',
          message: error instanceof Error ? error.message : String(error),
          subgraph: 'composition',
          severity: 'error',
        }],
        warnings: [],
      };
    }
  }

  private hasFederationDirective(subgraphName: string, typeName: string, directive: string): boolean {
    // Would check actual schema
    return true; // Simplified
  }

  private extractTypeNames(schema: string): string[] {
    const types: string[] = [];
    const regex = /type\s+(\w+)/g;
    let match;
    while ((match = regex.exec(schema)) !== null) {
      types.push(match[1]);
    }
    return types;
  }

  private extractExternalFields(schema: string): Map<string, string[]> {
    const externals = new Map<string, string[]>();
    // Simplified - would use proper parser
    const regex = /type\s+(\w+)\s*{([^}]+)}/g;
    let match;
    while ((match = regex.exec(schema)) !== null) {
      const typeName = match[1];
      const fields = match[2];
      const externalFields: string[] = [];

      const fieldRegex = /(\w+)\s*:\s*[^@]*@external/g;
      let fieldMatch;
      while ((fieldMatch = fieldRegex.exec(fields)) !== null) {
        externalFields.push(fieldMatch[1]);
      }

      if (externalFields.length > 0) {
        externals.set(typeName, externalFields);
      }
    }
    return externals;
  }

  private findFieldProvider(subgraphs: SubgraphConfig[], typeName: string, fieldName: string): string | null {
    for (const subgraph of subgraphs) {
      if (!subgraph.schema) continue;

      // Check if this subgraph defines the field without @external
      const regex = new RegExp(`type\\s+${typeName}\\s*\\{[^}]*${fieldName}\\s*:[^@]*(@shareable|@key)?`);
      if (regex.test(subgraph.schema)) {
        return subgraph.name;
      }
    }
    return null;
  }

  async getSupergraph(): Promise<FederatedSchema | null> {
    if (!this.currentSupergraph) {
      await this.composeSupergraph();
    }
    return this.currentSupergraph;
  }

  async getSupergraphSDL(): Promise<string> {
    const supergraph = await this.getSupergraph();
    return supergraph?.sdl || '';
  }

  async getCompositionErrors(): Promise<CompositionError[]> {
    const supergraph = await this.getSupergraph();
    return supergraph?.compositionErrors || [];
  }

  async refresh(): Promise<void> {
    await this.composeSupergraph();
  }

  private async persistSupergraph(sdl: string, hash: string): Promise<void> {
    const dir = path.join(process.cwd(), 'supergraph');
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(
      path.join(dir, `supergraph-${hash}.graphql`),
      sdl
    );
  }

  private computeHash(data: string): string {
    return crypto.createHash('sha256').update(data).digest('hex').substring(0, 16);
  }

  async getFederationStats(): Promise<{
    subgraphCount: number;
    totalTypes: number;
    totalFields: number;
    federatedTypes: number;
    entities: number;
    lastComposed: Date | null;
  }> {
    const subgraphs = await this.subgraphManager.getActiveSubgraphs();
    let totalTypes = 0;
    let totalFields = 0;
    let federatedTypes = 0;
    let entities = 0;

    for (const subgraph of subgraphs) {
      if (subgraph.schema) {
        totalTypes += this.extractTypeNames(subgraph.schema).length;
        // Count fields, @key directives, etc.
      }
    }

    return {
      subgraphCount: subgraphs.length,
      totalTypes,
      totalFields,
      federatedTypes,
      entities,
      lastComposed: this.currentSupergraph?.composedAt || null,
    };
  }
}
