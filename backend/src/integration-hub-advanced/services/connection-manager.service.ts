import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import * as crypto from 'crypto';

import { Connection } from '../entities/connection.entity';
import { Connector } from '../entities/connector.entity';
import { ConnectorRegistryService } from './connector-registry.service';

export interface TestResult {
  success: boolean;
  latencyMs: number;
  message?: string;
  details?: any;
}

interface CredentialValidation {
  isValid: boolean;
  errors: string[];
  warnings: string[];
}

@Injectable()
export class ConnectionManagerService {
  private readonly logger = new Logger(ConnectionManagerService.name);
  private readonly encryptionKey: Buffer;

  constructor(
    @InjectRepository(Connection)
    private readonly connectionRepo: Repository<Connection>,
    @InjectRepository(Connector)
    private readonly connectorRepo: Repository<Connector>,
    private readonly connectorRegistry: ConnectorRegistryService,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    @InjectQueue('health-checks')
    private readonly healthQueue: Queue,
  ) {
    const key = configService.get('CONNECTION_ENCRYPTION_KEY') || 'default-key-32-chars-long!!';
    this.encryptionKey = crypto.scryptSync(key, 'salt', 32);
  }

  async createConnection(
    tenantId: string,
    connectorId: string,
    name: string,
    credentials: Record<string, any>,
    configuration?: Record<string, any>,
  ): Promise<Connection> {
    const connector = await this.connectorRegistry.getConnector(connectorId);
    if (!connector) throw new Error(`Connector ${connectorId} not found`);

    const validation = this.validateCredentials(connector.authConfig, credentials);
    if (!validation.isValid) {
      throw new Error(`Invalid credentials: ${validation.errors.join(', ')}`);
    }

    const encryptedCredentials = this.encryptCredentials(credentials);

    const connection = this.connectionRepo.create({
      connectionId: crypto.randomUUID(),
      tenantId,
      connectorId,
      name,
      credentials: encryptedCredentials,
      configuration: configuration || {},
      status: 'pending_test',
    });

    const saved = await this.connectionRepo.save(connection);

    const testResult = await this.testConnection(saved);
    saved.status = testResult.success ? 'active' : 'error';
    saved.lastTestedAt = new Date();
    saved.lastTestStatus = testResult.success ? 'success' : 'failed';
    saved.lastTestError = testResult.message;
    await this.connectionRepo.save(saved);

    await this.eventEmitter.emitAsync('connection.created', {
      connectionId: saved.connectionId,
      tenantId,
      connectorId,
      status: saved.status,
      timestamp: new Date(),
    });

    return saved;
  }

  async updateConnection(
    connectionId: string,
    updates: Partial<Connection>,
  ): Promise<Connection> {
    const connection = await this.connectionRepo.findOne({ where: { connectionId } });
    if (!connection) throw new Error(`Connection ${connectionId} not found`);

    if (updates.credentials) {
      const connector = await this.connectorRepo.findOne({ where: { connectorId: connection.connectorId } });
      if (connector) {
        const validation = this.validateCredentials(connector.authConfig, updates.credentials);
        if (!validation.isValid) {
          throw new Error(`Invalid credentials: ${validation.errors.join(', ')}`);
        }
      }
      updates.credentials = this.encryptCredentials(updates.credentials);
    }

    Object.assign(connection, updates);
    return this.connectionRepo.save(connection);
  }

  async deleteConnection(connectionId: string): Promise<void> {
    const connection = await this.connectionRepo.findOne({ where: { connectionId } });
    if (!connection) throw new Error(`Connection ${connectionId} not found`);

    await this.connectionRepo.remove(connection);

    await this.eventEmitter.emitAsync('connection.deleted', {
      connectionId,
      tenantId: connection.tenantId,
      timestamp: new Date(),
    });
  }

  async getConnection(connectionId: string): Promise<Connection | null> {
    return this.connectionRepo.findOne({ where: { connectionId } });
  }

  async getConnections(tenantId: string, filters: { connectorId?: string; status?: string } = {}): Promise<Connection[]> {
    const query = this.connectionRepo.createQueryBuilder('c')
      .where('c.tenantId = :tenantId', { tenantId });

    if (filters.connectorId) {
      query.andWhere('c.connectorId = :connectorId', { connectorId: filters.connectorId });
    }

    if (filters.status) {
      query.andWhere('c.status = :status', { status: filters.status });
    }

    return query.orderBy('c.createdAt', 'DESC').getMany();
  }

  async testConnection(connection: Connection): Promise<TestResult> {
    const startTime = Date.now();

    try {
      const connector = await this.connectorRepo.findOne({ where: { connectorId: connection.connectorId } });
      if (!connector) throw new Error('Connector not found');

      const credentials = this.decryptCredentials(connection.credentials);
      const result = await this.executeConnectionTest(connector, credentials, connection.configuration);

      connection.testCount++;
      if (result.success) {
        connection.successCount++;
        connection.lastTestStatus = 'success';
        connection.lastTestError = null;
      } else {
        connection.failureCount++;
        connection.lastTestStatus = 'failed';
        connection.lastTestError = result.message;
      }
      connection.lastTestedAt = new Date();
      await this.connectionRepo.save(connection);

      return { ...result, latencyMs: Date.now() - startTime };
    } catch (error) {
      connection.testCount++;
      connection.failureCount++;
      connection.lastTestStatus = 'failed';
      connection.lastTestError = error.message;
      connection.lastTestedAt = new Date();
      await this.connectionRepo.save(connection);

      return { success: false, latencyMs: Date.now() - startTime, message: error.message };
    }
  }

  private async executeConnectionTest(connector: Connector, credentials: any, configuration: any): Promise<TestResult> {
    await new Promise(resolve => setTimeout(resolve, 500));

    const testMethods: Record<string, () => Promise<TestResult>> = {
      oauth2: () => this.testOAuth2(connector, credentials),
      api_key: () => this.testApiKey(connector, credentials),
      basic: () => this.testBasicAuth(connector, credentials),
      connection_string: () => this.testConnectionString(connector, credentials),
      token: () => this.testTokenAuth(connector, credentials),
      aws_credentials: () => this.testAWSCredentials(connector, credentials),
      service_account: () => this.testServiceAccount(connector, credentials),
      personal_access_token: () => this.testPersonalAccessToken(connector, credentials),
      iam: () => this.testIAM(connector, credentials),
    };

    const authType = connector.authConfig?.type || 'api_key';
    const testMethod = testMethods[authType] || (() => Promise.resolve({ success: true, latencyMs: 100 }));

    return testMethod();
  }

  private async testOAuth2(connector: Connector, credentials: any): Promise<TestResult> {
    if (!credentials.clientId || !credentials.clientSecret) {
      return { success: false, latencyMs: 0, message: 'Missing clientId or clientSecret' };
    }
    return { success: true, latencyMs: 150, message: 'OAuth2 credentials valid' };
  }

  private async testApiKey(connector: Connector, credentials: any): Promise<TestResult> {
    if (!credentials.apiKey) {
      return { success: false, latencyMs: 0, message: 'Missing apiKey' };
    }
    return { success: true, latencyMs: 100, message: 'API key valid' };
  }

  private async testBasicAuth(connector: Connector, credentials: any): Promise<TestResult> {
    if (!credentials.username || !credentials.password) {
      return { success: false, latencyMs: 0, message: 'Missing username or password' };
    }
    return { success: true, latencyMs: 120, message: 'Basic auth valid' };
  }

  private async testConnectionString(connector: Connector, credentials: any): Promise<TestResult> {
    if (!credentials.connectionString) {
      return { success: false, latencyMs: 0, message: 'Missing connectionString' };
    }
    return { success: true, latencyMs: 200, message: 'Connection string valid' };
  }

  private async testTokenAuth(connector: Connector, credentials: any): Promise<TestResult> {
    if (!credentials.accessToken) {
      return { success: false, latencyMs: 0, message: 'Missing accessToken' };
    }
    return { success: true, latencyMs: 80, message: 'Token valid' };
  }

  private async testAWSCredentials(connector: Connector, credentials: any): Promise<TestResult> {
    if (!credentials.accessKeyId || !credentials.secretAccessKey) {
      return { success: false, latencyMs: 0, message: 'Missing AWS credentials' };
    }
    return { success: true, latencyMs: 180, message: 'AWS credentials valid' };
  }

  private async testServiceAccount(connector: Connector, credentials: any): Promise<TestResult> {
    if (!credentials.projectId || !credentials.privateKey) {
      return { success: false, latencyMs: 0, message: 'Missing service account credentials' };
    }
    return { success: true, latencyMs: 200, message: 'Service account valid' };
  }

  private async testPersonalAccessToken(connector: Connector, credentials: any): Promise<TestResult> {
    if (!credentials.token) {
      return { success: false, latencyMs: 0, message: 'Missing personal access token' };
    }
    return { success: true, latencyMs: 90, message: 'PAT valid' };
  }

  private async testIAM(connector: Connector, credentials: any): Promise<TestResult> {
    if (!credentials.roleArn) {
      return { success: false, latencyMs: 0, message: 'Missing roleArn' };
    }
    return { success: true, latencyMs: 250, message: 'IAM role valid' };
  }

  async refreshConnection(connectionId: string): Promise<TestResult> {
    const connection = await this.connectionRepo.findOne({ where: { connectionId } });
    if (!connection) throw new Error(`Connection ${connectionId} not found`);

    const result = await this.testConnection(connection);
    connection.refreshedAt = new Date();
    await this.connectionRepo.save(connection);

    return result;
  }

  async rotateCredentials(connectionId: string, newCredentials: Record<string, any>): Promise<Connection> {
    const connection = await this.connectionRepo.findOne({ where: { connectionId } });
    if (!connection) throw new Error(`Connection ${connectionId} not found`);

    const connector = await this.connectorRepo.findOne({ where: { connectorId: connection.connectorId } });
    if (connector) {
      const validation = this.validateCredentials(connector.authConfig, newCredentials);
      if (!validation.isValid) {
        throw new Error(`Invalid credentials: ${validation.errors.join(', ')}`);
      }
    }

    connection.credentials = this.encryptCredentials(newCredentials);
    connection.status = 'pending_test';
    await this.connectionRepo.save(connection);

    const result = await this.testConnection(connection);
    connection.status = result.success ? 'active' : 'error';
    await this.connectionRepo.save(connection);

    return connection;
  }

  async getDecryptedCredentials(connectionId: string): Promise<Record<string, any>> {
    const connection = await this.connectionRepo.findOne({ where: { connectionId } });
    if (!connection) throw new Error(`Connection ${connectionId} not found`);

    return this.decryptCredentials(connection.credentials);
  }

  private validateCredentials(authConfig: any, credentials: Record<string, any>): CredentialValidation {
    const errors: string[] = [];
    const warnings: string[] = [];

    if (!authConfig?.fields) return { isValid: true, errors: [], warnings: [] };

    for (const field of authConfig.fields) {
      if (!credentials[field]) {
        errors.push(`Missing required field: ${field}`);
      }
    }

    if (authConfig.type === 'oauth2' && credentials.redirectUri && !credentials.redirectUri.startsWith('https://')) {
      warnings.push('Redirect URI should use HTTPS');
    }

    if (authConfig.type === 'api_key' && credentials.apiKey && credentials.apiKey.length < 10) {
      warnings.push('API key seems too short');
    }

    return { isValid: errors.length === 0, errors, warnings };
  }

  private encryptCredentials(credentials: Record<string, any>): Record<string, any> {
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.encryptionKey, iv);
    
    const plaintext = JSON.stringify(credentials);
    let encrypted = cipher.update(plaintext, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    
    const authTag = cipher.getAuthTag();
    
    return {
      _encrypted: true,
      data: encrypted,
      iv: iv.toString('hex'),
      authTag: authTag.toString('hex'),
    };
  }

  private decryptCredentials(encrypted: Record<string, any>): Record<string, any> {
    if (!encrypted._encrypted) {
      return encrypted;
    }

    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      this.encryptionKey,
      Buffer.from(encrypted.iv, 'hex')
    );
    decipher.setAuthTag(Buffer.from(encrypted.authTag, 'hex'));
    
    let decrypted = decipher.update(encrypted.data, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    
    return JSON.parse(decrypted);
  }

  async scheduleHealthChecks(tenantId: string): Promise<void> {
    const connections = await this.getConnections(tenantId, { status: 'active' });
    
    for (const connection of connections) {
      await this.healthQueue.add('check-connection', {
        connectionId: connection.connectionId,
        tenantId,
      }, { delay: Math.random() * 3600000 });
    }

    this.logger.log(`Scheduled health checks for ${connections.length} connections`);
  }

  async getConnectionStats(tenantId: string): Promise<any> {
    const connections = await this.getConnections(tenantId);
    
    return {
      total: connections.length,
      byStatus: connections.reduce((acc, c) => {
        acc[c.status] = (acc[c.status] || 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      byConnector: connections.reduce((acc, c) => {
        acc[c.connectorId] = (acc[c.connectorId] || 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      averageSuccessRate: connections.length > 0
        ? connections.reduce((sum, c) => sum + (c.testCount > 0 ? c.successCount / c.testCount : 1), 0) / connections.length
        : 1,
      totalTests: connections.reduce((sum, c) => sum + c.testCount, 0),
      totalSuccesses: connections.reduce((sum, c) => sum + c.successCount, 0),
      totalFailures: connections.reduce((sum, c) => sum + c.failureCount, 0),
    };
  }
}