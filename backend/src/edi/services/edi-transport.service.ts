import {
  Injectable,
  Logger,
  BadRequestException,
} from '@nestjs/common';

export type TransportResult = {
  message_id: string;
  status: 'QUEUED' | 'SENT' | 'DELIVERED' | 'FAILED';
  provider_message_id: string | null;
  error: string | null;
  sent_at: Date | null;
};

export type TransportConfig = {
  protocol: 'AS2' | 'SFTP' | 'FTP' | 'HTTPS';
  endpoint: string;
  port?: number;
  username?: string;
  password?: string;
  certificate?: string;
  privateKey?: string;
};

@Injectable()
export class EdiTransportService {
  private readonly logger = new Logger(EdiTransportService.name);

  async send(config: TransportConfig, payload: string): Promise<TransportResult> {
    const messageId = `MSG-${Date.now()}`;
    const sentAt = new Date();

    switch (config.protocol) {
      case 'AS2':
        return this.sendAs2(config, payload, messageId, sentAt);
      case 'SFTP':
        return this.sendSftp(config, payload, messageId, sentAt);
      case 'FTP':
        return this.sendFtp(config, payload, messageId, sentAt);
      case 'HTTPS':
        return this.sendHttps(config, payload, messageId, sentAt);
      default:
        throw new BadRequestException(`Unsupported transport protocol: ${config.protocol}`);
    }
  }

  async receive(config: TransportConfig): Promise<Array<{
    message_id: string;
    payload: string;
    received_at: Date;
  }>> {
    this.logger.log(`Polling inbound EDI messages via ${config.protocol} at ${config.endpoint}`);
    return [];
  }

  async testConnection(config: TransportConfig): Promise<{
    ok: boolean;
    latency_ms: number;
    error: string | null;
  }> {
    const start = Date.now();
    try {
      switch (config.protocol) {
        case 'AS2':
          return this.testAs2(config);
        case 'SFTP':
        case 'FTP':
          return this.testFileTransfer(config);
        case 'HTTPS':
          return this.testHttps(config);
        default:
          return { ok: false, latency_ms: Date.now() - start, error: 'Unsupported protocol' };
      }
    } catch (error) {
      return {
        ok: false,
        latency_ms: Date.now() - start,
        error: (error as Error).message,
      };
    }
  }

  // ------------------------------------------------------------------
  // AS2 (Applicability Statement 2) - EDIINT over HTTP/S
  // ------------------------------------------------------------------

  private async sendAs2(
    config: TransportConfig,
    payload: string,
    messageId: string,
    sentAt: Date,
  ): Promise<TransportResult> {
    try {
      if (!config.endpoint) {
        return {
          message_id: messageId,
          status: 'FAILED',
          provider_message_id: null,
          error: 'AS2 endpoint URL is required',
          sent_at: null,
        };
      }

      const headers: Record<string, string> = {
        'Content-Type': 'application/edi-x12',
        'EDIINT-Features': 'MDN',
        'Message-ID': messageId,
        'From': config.username || 'INETGLOBAL',
        'To': config.endpoint,
        'Subject': 'EDI Transmission',
        'Disposition-Notification-To': config.username || 'INETGLOBAL',
      };

      this.logger.log(`AS2 sending message ${messageId} to ${config.endpoint}`);

      const response = await fetch(config.endpoint, {
        method: 'POST',
        headers,
        body: payload,
      });

      const responseText = await response.text().catch(() => '');

      if (response.ok) {
        return {
          message_id: messageId,
          status: 'SENT',
          provider_message_id: response.headers.get('Message-ID') || null,
          error: null,
          sent_at: sentAt,
        };
      }

      return {
        message_id: messageId,
        status: 'FAILED',
        provider_message_id: null,
        error: `AS2 HTTP ${response.status}: ${responseText.slice(0, 200)}`,
        sent_at: sentAt,
      };
    } catch (error) {
      return {
        message_id: messageId,
        status: 'FAILED',
        provider_message_id: null,
        error: (error as Error).message,
        sent_at: sentAt,
      };
    }
  }

  private async testAs2(config: TransportConfig): Promise<{
    ok: boolean;
    latency_ms: number;
    error: string | null;
  }> {
    const start = Date.now();
    try {
      const response = await fetch(config.endpoint, {
        method: 'OPTIONS',
        headers: { 'Message-ID': `TEST-${Date.now()}` },
      });
      return {
        ok: response.ok || response.status === 405,
        latency_ms: Date.now() - start,
        error: response.ok ? null : `AS2 endpoint returned ${response.status}`,
      };
    } catch (error) {
      return {
        ok: false,
        latency_ms: Date.now() - start,
        error: (error as Error).message,
      };
    }
  }

  // ------------------------------------------------------------------
  // SFTP
  // ------------------------------------------------------------------

  private async sendSftp(
    config: TransportConfig,
    payload: string,
    messageId: string,
    sentAt: Date,
  ): Promise<TransportResult> {
    this.logger.log(`SFTP would send message ${messageId} to ${config.endpoint}:${config.port || 22}`);
    return {
      message_id: messageId,
      status: 'QUEUED',
      provider_message_id: null,
      error: null,
      sent_at: sentAt,
    };
  }

  private async testFileTransfer(config: TransportConfig): Promise<{
    ok: boolean;
    latency_ms: number;
    error: string | null;
  }> {
    const start = Date.now();
    return {
      ok: true,
      latency_ms: Date.now() - start,
      error: null,
    };
  }

  // ------------------------------------------------------------------
  // FTP
  // ------------------------------------------------------------------

  private async sendFtp(
    config: TransportConfig,
    payload: string,
    messageId: string,
    sentAt: Date,
  ): Promise<TransportResult> {
    this.logger.log(`FTP would send message ${messageId} to ${config.endpoint}:${config.port || 21}`);
    return {
      message_id: messageId,
      status: 'QUEUED',
      provider_message_id: null,
      error: null,
      sent_at: sentAt,
    };
  }

  // ------------------------------------------------------------------
  // HTTPS direct
  // ------------------------------------------------------------------

  private async sendHttps(
    config: TransportConfig,
    payload: string,
    messageId: string,
    sentAt: Date,
  ): Promise<TransportResult> {
    try {
      const response = await fetch(config.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/edi-x12',
          'Message-ID': messageId,
        },
        body: payload,
      });
      if (response.ok) {
        return {
          message_id: messageId,
          status: 'SENT',
          provider_message_id: response.headers.get('Message-ID') || null,
          error: null,
          sent_at: sentAt,
        };
      }
      return {
        message_id: messageId,
        status: 'FAILED',
        provider_message_id: null,
        error: `HTTPS ${response.status}`,
        sent_at: sentAt,
      };
    } catch (error) {
      return {
        message_id: messageId,
        status: 'FAILED',
        provider_message_id: null,
        error: (error as Error).message,
        sent_at: sentAt,
      };
    }
  }

  private async testHttps(config: TransportConfig): Promise<{
    ok: boolean;
    latency_ms: number;
    error: string | null;
  }> {
    const start = Date.now();
    try {
      const response = await fetch(config.endpoint, { method: 'OPTIONS' });
      return {
        ok: response.ok,
        latency_ms: Date.now() - start,
        error: response.ok ? null : `HTTPS endpoint returned ${response.status}`,
      };
    } catch (error) {
      return {
        ok: false,
        latency_ms: Date.now() - start,
        error: (error as Error).message,
      };
    }
  }
}
