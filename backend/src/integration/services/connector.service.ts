import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { ConnectorEntity, ConnectorType, AuthType, ConnectorStatus } from '../entities/connector.entity';
import { CredentialEntity } from '../entities/credential.entity';
import { CredentialService } from './credential.service';

export interface ConnectorCallOptions {
  method: string;
  path: string;
  query?: Record<string, any>;
  body?: any;
  headers?: Record<string, string>;
  credentials?: CredentialEntity;
  timeout?: number;
}

export interface ConnectorCallResult {
  status: number;
  data: any;
  headers: Record<string, string>;
  duration_ms: number;
}

@Injectable()
export class ConnectorService {
  private readonly logger = new Logger(ConnectorService.name);

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @InjectRepository(ConnectorEntity)
    private readonly connectorRepo: Repository<ConnectorEntity>,
    private readonly credentialService: CredentialService,
  ) {}

  async callConnector(
    connector: ConnectorEntity,
    options: ConnectorCallOptions,
  ): Promise<ConnectorCallResult> {
    const startTime = Date.now();

    // Build URL
    const baseUrl = connector.base_config?.base_url || '';
    const url = `${baseUrl}${options.path}`.replace(/\/+/g, '/').replace(':/', '://');

    // Prepare headers
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'User-Agent': 'IndNetGlobal-Integration/1.0',
      ...connector.base_config?.default_headers,
      ...options.headers,
    };

    // Apply authentication
    await this.applyAuthentication(connector, options.credentials, headers);

    // Prepare request options
    const requestOptions: RequestInit = {
      method: options.method,
      headers,
      signal: AbortSignal.timeout(options.timeout || connector.base_config?.timeout || 30000),
    };

    if (options.body && ['POST', 'PUT', 'PATCH'].includes(options.method.toUpperCase())) {
      requestOptions.body = JSON.stringify(options.body);
    }

    // Add query parameters
    let finalUrl = url;
    if (options.query && Object.keys(options.query).length > 0) {
      const params = new URLSearchParams();
      for (const [key, value] of Object.entries(options.query)) {
        if (value !== undefined && value !== null) {
          params.append(key, String(value));
        }
      }
      finalUrl += (finalUrl.includes('?') ? '&' : '?') + params.toString();
    }

    try {
      const response = await fetch(finalUrl, requestOptions);
      const responseHeaders: Record<string, string> = {};
      response.headers.forEach((value, key) => {
        responseHeaders[key] = value;
      });

      let data: any;
      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        data = await response.json();
      } else if (contentType.includes('text/')) {
        data = await response.text();
      } else {
        data = await response.arrayBuffer();
      }

      return {
        status: response.status,
        data,
        headers: responseHeaders,
        duration_ms: Date.now() - startTime,
      };
    } catch (error) {
      this.logger.error(`Connector call failed: ${error.message}`);
      throw error;
    }
  }

  private async applyAuthentication(
    connector: ConnectorEntity,
    credentials: CredentialEntity | undefined,
    headers: Record<string, string>,
  ): Promise<void> {
    const authType = connector.auth_type || AuthType.NONE;

    if (authType === AuthType.NONE) return;

    // Get credentials - either passed directly or from connector config
    let creds = credentials;
    if (!creds && connector.auth_config?.credential_id) {
      creds = await this.credentialService.getCredentialById(connector.auth_config.credential_id);
    }

    if (!creds) {
      this.logger.warn('No credentials available for authenticated connector');
      return;
    }

    const decrypted = await this.credentialService.decrypt(creds.encrypted_data);

    switch (authType) {
      case AuthType.API_KEY:
        const apiKeyHeader = connector.auth_config?.header_name || 'X-API-Key';
        headers[apiKeyHeader] = decrypted.api_key || decrypted.key;
        break;

      case AuthType.BASIC:
        const username = decrypted.username;
        const password = decrypted.password;
        if (username && password) {
          headers['Authorization'] = `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`;
        }
        break;

      case AuthType.BEARER:
        const token = decrypted.access_token || decrypted.token;
        if (token) {
          headers['Authorization'] = `Bearer ${token}`;
        }
        break;

      case AuthType.OAUTH2:
        // Would handle OAuth2 token refresh
        const accessToken = decrypted.access_token;
        if (accessToken) {
          headers['Authorization'] = `Bearer ${accessToken}`;
        }
        break;

      case AuthType.JWT:
        const jwt = decrypted.jwt || decrypted.token;
        if (jwt) {
          headers['Authorization'] = `Bearer ${jwt}`;
        }
        break;

      case AuthType.CUSTOM:
        // Custom auth logic would go here
        break;
    }
  }

  async testConnector(connectorId: string, credentials?: CredentialEntity): Promise<{ success: boolean; message: string; details?: any }> {
    const connector = await this.getConnector(connectorId);
    if (!connector) {
      return { success: false, message: 'Connector not found' };
    }

    try {
      // Try a simple health check endpoint if configured
      const healthPath = connector.base_config?.health_path || '/health';
      const result = await this.callConnector(connector, {
        method: 'GET',
        path: healthPath,
        credentials,
      });

      if (result.status >= 200 && result.status < 300) {
        return { success: true, message: 'Connector test successful', details: result.data };
      } else {
        return { success: false, message: `Health check failed with status ${result.status}`, details: result.data };
      }
    } catch (error) {
      return { success: false, message: `Connection failed: ${error.message}` };
    }
  }

  async getConnector(id: string): Promise<ConnectorEntity | null> {
    return this.connectorRepo.findOne({ where: { id } });
  }

  async getConnectorBySlug(slug: string, version?: string): Promise<ConnectorEntity | null> {
    const where: any = { slug };
    if (version) where.version = version;
    return this.connectorRepo.findOne({ where });
  }

  async listOfficialConnectors(): Promise<ConnectorEntity[]> {
    return this.connectorRepo.find({
      where: { is_official: true, status: ConnectorStatus.ACTIVE },
      order: { type: 'ASC', name: 'ASC' },
    });
  }

  async getConnectorSchema(connectorId: string): Promise<Record<string, any>> {
    const connector = await this.getConnector(connectorId);
    if (!connector) throw new Error('Connector not found');

    return {
      request_schemas: connector.schemas?.request || {},
      response_schemas: connector.schemas?.response || {},
      endpoints: connector.endpoints || {},
      auth_type: connector.auth_type,
      auth_config_schema: this.getAuthConfigSchema(connector.auth_type),
    };
  }

  private getAuthConfigSchema(authType: AuthType): Record<string, any> {
    const schemas: Record<AuthType, Record<string, any>> = {
      [AuthType.API_KEY]: {
        type: 'object',
        properties: {
          api_key: { type: 'string', description: 'API Key' },
          header_name: { type: 'string', default: 'X-API-Key' },
        },
        required: ['api_key'],
      },
      [AuthType.BASIC]: {
        type: 'object',
        properties: {
          username: { type: 'string' },
          password: { type: 'string', format: 'password' },
        },
        required: ['username', 'password'],
      },
      [AuthType.BEARER]: {
        type: 'object',
        properties: {
          token: { type: 'string', description: 'Bearer Token' },
        },
        required: ['token'],
      },
      [AuthType.OAUTH2]: {
        type: 'object',
        properties: {
          client_id: { type: 'string' },
          client_secret: { type: 'string', format: 'password' },
          token_url: { type: 'string', format: 'uri' },
          scope: { type: 'string' },
        },
        required: ['client_id', 'client_secret', 'token_url'],
      },
      [AuthType.JWT]: {
        type: 'object',
        properties: {
          jwt: { type: 'string', description: 'JWT Token' },
        },
        required: ['jwt'],
      },
      [AuthType.CERTIFICATE]: {
        type: 'object',
        properties: {
          cert: { type: 'string', format: 'binary' },
          key: { type: 'string', format: 'binary' },
          passphrase: { type: 'string', format: 'password' },
        },
        required: ['cert', 'key'],
      },
      [AuthType.NONE]: {},
      [AuthType.CUSTOM]: {},
    };

    return schemas[authType] || {};
  }
}
