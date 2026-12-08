import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import * as crypto from 'crypto';

import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import {
  MftConnection,
  MftTransfer,
  MftMessage,
  MftProtocol,
  MftConnectionStatus,
  MftTransferDirection,
  MftTransferStatus,
  MftMessageDisposition,
} from './entities';
import { AuditService } from '../audit/audit.service';

interface CreateConnectionDto {
  endpoint_name: string;
  protocol: MftProtocol;
  host: string;
  port?: number;
  username?: string;
  password?: string;
  private_key_ref?: string;
  certificate_ref?: string;
  as2_config?: Record<string, any>;
  sftp_config?: Record<string, any>;
  remote_directories?: Record<string, any>;
  is_active?: boolean;
  metadata?: Record<string, any>;
}

interface CreateTransferDto {
  connection_id?: string;
  direction: MftTransferDirection;
  remote_path: string;
  local_path?: string;
  file_name: string;
  file_size: number;
  mime_type?: string;
  max_retries?: number;
  metadata?: Record<string, any>;
}

interface CreateMessageDto {
  connection_id?: string;
  message_id: string;
  protocol: MftProtocol;
  subject: string;
  headers?: string;
  body?: string;
  attachments?: Array<{ name: string; size: number; path: string; checksum: string }>;
  disposition?: MftMessageDisposition;
  metadata?: Record<string, any>;
}

@Injectable()
export class MftService {
  private readonly logger = new Logger(MftService.name);

  constructor(
    @InjectRepository(MftConnection)
    private readonly connectionRepo: Repository<MftConnection>,
    @InjectRepository(MftTransfer)
    private readonly transferRepo: Repository<MftTransfer>,
    @InjectRepository(MftMessage)
    private readonly messageRepo: Repository<MftMessage>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly auditService: AuditService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async getConnections(organizationId: string): Promise<MftConnection[]> {
    return this.connectionRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
  }

  async createConnection(organizationId: string, userId: string, data: CreateConnectionDto): Promise<MftConnection> {
    await this.orgRepo.findOneByOrFail({ id: organizationId });

    const encryptedPassword = data.password ? this.encrypt(data.password) : null;

    const connection = this.connectionRepo.create({
      organization_id: organizationId,
      ...data,
      port: data.port ?? (data.protocol === MftProtocol.SFTP ? 22 : data.protocol === MftProtocol.FTPS ? 990 : 443),
      encrypted_password: encryptedPassword,
      status: MftConnectionStatus.DISCONNECTED,
    });

    const saved = await this.connectionRepo.save(connection);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'mft_connection_created',
      resource_type: 'mft_connection',
      resource_id: saved.id,
      metadata: { endpoint_name: data.endpoint_name, protocol: data.protocol },
    });

    return saved;
  }

  async getConnection(organizationId: string, connectionId: string): Promise<MftConnection> {
    const connection = await this.connectionRepo.findOne({
      where: { id: connectionId, organization_id: organizationId },
    });
    if (!connection) throw new NotFoundException('MFT connection not found');
    return connection;
  }

  async updateConnection(
    organizationId: string,
    connectionId: string,
    userId: string,
    data: Partial<CreateConnectionDto>,
  ): Promise<MftConnection> {
    const connection = await this.getConnection(organizationId, connectionId);

    const { password, ...rest } = data;
    Object.assign(connection, rest);

    if (password) {
      connection.encrypted_password = this.encrypt(password);
    }
    const saved = await this.connectionRepo.save(connection);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'mft_connection_updated',
      resource_type: 'mft_connection',
      resource_id: connectionId,
      metadata: { fields_updated: Object.keys(data) },
    });

    return saved;
  }

  async deleteConnection(organizationId: string, connectionId: string, userId: string): Promise<void> {
    const connection = await this.getConnection(organizationId, connectionId);
    await this.connectionRepo.remove(connection);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'mft_connection_deleted',
      resource_type: 'mft_connection',
      resource_id: connectionId,
    });
  }

  async testConnection(organizationId: string, connectionId: string, userId: string): Promise<{ success: boolean; message: string; latency_ms: number }> {
    const connection = await this.getConnection(organizationId, connectionId);
    const start = Date.now();

    try {
      await this.simulateConnectionTest(connection);
      const latency = Date.now() - start;

      connection.status = MftConnectionStatus.CONNECTED;
      connection.last_error = null;
      connection.last_connected_at = new Date();
      await this.connectionRepo.save(connection);

      await this.auditService.log({
        organization_id: organizationId,
        actor_user_id: userId,
        action: 'mft_connection_tested',
        resource_type: 'mft_connection',
        resource_id: connectionId,
        metadata: { success: true, latency_ms: latency },
      });

      return { success: true, message: 'Connection test successful', latency_ms: latency };
    } catch (error) {
      const latency = Date.now() - start;

      connection.status = MftConnectionStatus.ERROR;
      connection.last_error = error.message;
      await this.connectionRepo.save(connection);

      await this.auditService.log({
        organization_id: organizationId,
        actor_user_id: userId,
        action: 'mft_connection_tested',
        resource_type: 'mft_connection',
        resource_id: connectionId,
        metadata: { success: false, latency_ms: latency, error: error.message },
      });

      return { success: false, message: error.message, latency_ms: latency };
    }
  }

  async getTransfers(
    organizationId: string,
    filters?: {
      status?: MftTransferStatus;
      direction?: MftTransferDirection;
      connection_id?: string;
      limit?: number;
      offset?: number;
    },
  ): Promise<{ data: MftTransfer[]; total: number }> {
    const qb = this.transferRepo
      .createQueryBuilder('t')
      .leftJoinAndSelect('t.connection', 'c')
      .where('t.organization_id = :orgId', { org_id: organizationId });

    if (filters?.status) qb.andWhere('t.status = :status', { status: filters.status });
    if (filters?.direction) qb.andWhere('t.direction = :direction', { direction: filters.direction });
    if (filters?.connection_id) qb.andWhere('t.connection_id = :connectionId', { connectionId: filters.connection_id });

    const total = await qb.getCount();
    qb.orderBy('t.created_at', 'DESC');
    if (filters?.limit) qb.limit(filters.limit);
    if (filters?.offset) qb.offset(filters.offset);

    const data = await qb.getMany();
    return { data, total };
  }

  async createTransfer(organizationId: string, userId: string, data: CreateTransferDto): Promise<MftTransfer> {
    if (data.connection_id) {
      const connection = await this.connectionRepo.findOne({
        where: { id: data.connection_id, organization_id: organizationId },
      });
      if (!connection) throw new NotFoundException('MFT connection not found');
    }

    const transfer = this.transferRepo.create({
      organization_id: organizationId,
      connection_id: data.connection_id ?? null,
      direction: data.direction,
      remote_path: data.remote_path,
      local_path: data.local_path ?? null,
      file_name: data.file_name,
      file_size: data.file_size,
      mime_type: data.mime_type ?? null,
      checksum_md5: data.metadata?.checksum_md5 ?? null,
      checksum_sha256: data.metadata?.checksum_sha256 ?? null,
      max_retries: data.max_retries ?? 3,
      status: MftTransferStatus.QUEUED,
      transfer_log: [{ timestamp: new Date().toISOString(), level: 'info', message: 'Transfer queued' }],
      metadata: data.metadata,
    });

    const saved = await this.transferRepo.save(transfer);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'mft_transfer_created',
      resource_type: 'mft_transfer',
      resource_id: saved.id,
      metadata: { file_name: data.file_name, direction: data.direction, connection_id: data.connection_id },
    });

    this.eventEmitter.emit('mft.transfer.created', { transfer: saved, organizationId });

    return saved;
  }

  async processTransfer(organizationId: string, transferId: string): Promise<MftTransfer> {
    const transfer = await this.transferRepo.findOne({
      where: { id: transferId, organization_id: organizationId },
      relations: ['connection'],
    });
    if (!transfer) throw new NotFoundException('MFT transfer not found');

    transfer.status = MftTransferStatus.TRANSFERRING;
    transfer.transfer_log = [
      ...(transfer.transfer_log || []),
      { timestamp: new Date().toISOString(), level: 'info', message: 'Transfer started' },
    ];
    await this.transferRepo.save(transfer);

    try {
      await this.simulateTransfer(transfer);

      transfer.status = MftTransferStatus.COMPLETED;
      transfer.completed_at = new Date();
      transfer.transfer_log = [
        ...(transfer.transfer_log || []),
        { timestamp: new Date().toISOString(), level: 'info', message: 'Transfer completed successfully' },
      ];

      if (transfer.connection) {
        transfer.connection.total_transfers += 1;
        await this.connectionRepo.save(transfer.connection);
      }

      await this.transferRepo.save(transfer);
      this.eventEmitter.emit('mft.transfer.completed', { transfer, organizationId });
      return transfer;
    } catch (error) {
      transfer.retry_count += 1;
      transfer.status = transfer.retry_count < transfer.max_retries ? MftTransferStatus.RETRYING : MftTransferStatus.FAILED;
      transfer.error_message = error.message;
      transfer.transfer_log = [
        ...(transfer.transfer_log || []),
        { timestamp: new Date().toISOString(), level: 'error', message: error.message },
      ];

      if (transfer.connection) {
        transfer.connection.failed_transfers += 1;
        await this.connectionRepo.save(transfer.connection);
      }

      await this.transferRepo.save(transfer);
      this.eventEmitter.emit('mft.transfer.failed', { transfer, error: error.message, organizationId });
      return transfer;
    }
  }

  async getMessages(
    organizationId: string,
    filters?: {
      disposition?: MftMessageDisposition;
      connection_id?: string;
      protocol?: MftProtocol;
      limit?: number;
      offset?: number;
    },
  ): Promise<{ data: MftMessage[]; total: number }> {
    const qb = this.messageRepo
      .createQueryBuilder('m')
      .leftJoinAndSelect('m.connection', 'c')
      .where('m.organization_id = :orgId', { org_id: organizationId });

    if (filters?.disposition) qb.andWhere('m.disposition = :disposition', { disposition: filters.disposition });
    if (filters?.connection_id) qb.andWhere('m.connection_id = :connectionId', { connectionId: filters.connection_id });
    if (filters?.protocol) qb.andWhere('m.protocol = :protocol', { protocol: filters.protocol });

    const total = await qb.getCount();
    qb.orderBy('m.created_at', 'DESC');
    if (filters?.limit) qb.limit(filters.limit);
    if (filters?.offset) qb.offset(filters.offset);

    const data = await qb.getMany();
    return { data, total };
  }

  async createMessage(organizationId: string, userId: string, data: CreateMessageDto): Promise<MftMessage> {
    if (data.connection_id) {
      const connection = await this.connectionRepo.findOne({
        where: { id: data.connection_id, organization_id: organizationId },
      });
      if (!connection) throw new NotFoundException('MFT connection not found');
    }

    const message = this.messageRepo.create({
      organization_id: organizationId,
      connection_id: data.connection_id ?? null,
      message_id: data.message_id,
      protocol: data.protocol,
      subject: data.subject,
      headers: data.headers ?? null,
      body: data.body ?? null,
      attachments: data.attachments ?? [],
      disposition: data.disposition ?? MftMessageDisposition.PENDING,
      metadata: data.metadata,
    });

    const saved = await this.messageRepo.save(message);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'mft_message_created',
      resource_type: 'mft_message',
      resource_id: saved.id,
      metadata: { message_id: data.message_id, protocol: data.protocol, subject: data.subject },
    });

    return saved;
  }

  async getDashboard(organizationId: string): Promise<any> {
    const [connections, transfers, messages] = await Promise.all([
      this.connectionRepo.find({ where: { organization_id: organizationId } }),
      this.transferRepo.find({ where: { organization_id: organizationId } }),
      this.messageRepo.find({ where: { organization_id: organizationId } }),
    ]);

    const byStatus: Record<string, number> = {};
    for (const t of transfers) {
      byStatus[t.status] = (byStatus[t.status] || 0) + 1;
    }

    const byDirection: Record<string, number> = {};
    for (const t of transfers) {
      byDirection[t.direction] = (byDirection[t.direction] || 0) + 1;
    }

    const byProtocol: Record<string, number> = {};
    for (const c of connections) {
      byProtocol[c.protocol] = (byProtocol[c.protocol] || 0) + 1;
    }

    const connectedCount = connections.filter((c) => c.status === MftConnectionStatus.CONNECTED).length;
    const failedTransfers = transfers.filter((t) => t.status === MftTransferStatus.FAILED).length;
    const pendingMessages = messages.filter((m) => m.disposition === MftMessageDisposition.PENDING).length;

    const totalBytes = transfers.reduce((sum, t) => sum + Number(t.file_size), 0);

    return {
      total_connections: connections.length,
      connected_connections: connectedCount,
      by_protocol: byProtocol,
      total_transfers: transfers.length,
      completed_transfers: transfers.filter((t) => t.status === MftTransferStatus.COMPLETED).length,
      failed_transfers: failedTransfers,
      queued_transfers: transfers.filter((t) => t.status === MftTransferStatus.QUEUED).length,
      inbound: byDirection[MftTransferDirection.INBOUND] || 0,
      outbound: byDirection[MftTransferDirection.OUTBOUND] || 0,
      total_bytes_transferred: totalBytes,
      pending_messages: pendingMessages,
      by_status: byStatus,
    };
  }

  private encrypt(value: string): string {
    const key = crypto
      .createHash('sha256')
      .update(process.env.MFT_ENCRYPTION_KEY || 'default-key-change-me')
      .digest();
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    let encrypted = cipher.update(value, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    return `${iv.toString('hex')}:${encrypted}`;
  }

  private async simulateConnectionTest(connection: MftConnection): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 500));
    if (connection.host.includes('fail')) {
      throw new Error('Connection refused: host unreachable');
    }
  }

  private async simulateTransfer(transfer: MftTransfer): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 800));
    if (transfer.file_name.includes('fail')) {
      throw new Error('Remote server rejected file');
    }
  }
}
