import { Injectable, Logger, OnModuleInit, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Kafka, Admin, ConfigResourceTypes } from 'kafkajs';

class PulsarAdmin {
  constructor(
    private readonly baseUrl: string,
    private readonly token?: string,
  ) {}

  topics() {
    return {
      createPartitionedTopic: async (topic: string, partitions: number) =>
        this.request(topic, 'PUT', partitions),
      deleteTopic: async (topic: string, force = false) =>
        this.request(topic, 'DELETE', undefined, { force: String(force) }),
      getPartitionedTopicList: async (namespace: string) =>
        this.requestNamespace(namespace),
    };
  }

  private async requestNamespace(namespace: string): Promise<any> {
    const [tenant, nameSpace] = namespace.split('/');
    if (!tenant || !nameSpace) throw new Error(`Invalid Pulsar namespace: ${namespace}`);
    const path = `/admin/v2/persistent/${encodeURIComponent(tenant)}/${encodeURIComponent(nameSpace)}`;
    const url = new URL(path, this.baseUrl.endsWith('/') ? this.baseUrl : `${this.baseUrl}/`);
    const response = await fetch(url, {
      headers: this.token ? { Authorization: `Bearer ${this.token}` } : {},
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new Error(`Pulsar admin GET ${url.pathname} failed (${response.status}): ${detail}`);
    }
    return response.json();
  }

  private async request(
    topic: string,
    method: string,
    body?: unknown,
    query: Record<string, string> = {},
  ): Promise<any> {
    const match = topic.match(/^persistent:\/\/([^/]+)\/([^/]+)\/(.+)$/);
    if (!match) throw new Error(`Invalid persistent Pulsar topic: ${topic}`);
    const [, tenant, namespace, name] = match;
    const path = `/admin/v2/persistent/${encodeURIComponent(tenant)}/${encodeURIComponent(namespace)}/${name.split('/').map(encodeURIComponent).join('/')}`;
    const url = new URL(path, this.baseUrl.endsWith('/') ? this.baseUrl : `${this.baseUrl}/`);
    for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);
    const response = await fetch(url, {
      method,
      headers: {
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new Error(`Pulsar admin ${method} ${url.pathname} failed (${response.status}): ${detail}`);
    }
    return response.status === 204 ? undefined : response.json().catch(() => undefined);
  }
}

export interface CreateTopicOptions {
  name: string;
  partitions: number;
  replicationFactor: number;
  config?: Record<string, string>;
  retentionMs?: number;
  retentionBytes?: number;
  cleanupPolicy?: 'delete' | 'compact' | 'compact,delete';
}

export interface TopicMetadata {
  name: string;
  partitions: number;
  replicationFactor: number;
  configs: Record<string, string>;
  internal: boolean;
}

@Injectable()
export class TopicManagerService implements OnModuleInit {
  private readonly logger = new Logger(TopicManagerService.name);
  private kafkaAdmin: Admin;
  private pulsarAdmin: PulsarAdmin;
  private initialized = false;

  constructor(
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async onModuleInit() {
    await this.initializeAdmins();
    this.initialized = Boolean(this.kafkaAdmin || this.pulsarAdmin);
  }

  private async initializeAdmins(): Promise<void> {
    const brokersConfig = this.configService.get<string>('KAFKA_BROKERS');
    if (brokersConfig) {
      const kafka = new Kafka({
        clientId: 'indnetglobal-admin',
        brokers: brokersConfig.split(',').map((broker) => broker.trim()).filter(Boolean),
        ssl: this.configService.get('KAFKA_SSL') === 'true',
        sasl: this.configService.get('KAFKA_SASL_USERNAME') ? {
          mechanism: 'scram-sha-512',
          username: this.configService.get('KAFKA_SASL_USERNAME'),
          password: this.configService.get('KAFKA_SASL_PASSWORD'),
        } : undefined,
      });
      const admin = kafka.admin();
      try {
        await admin.connect();
        this.kafkaAdmin = admin;
      } catch (error) {
        this.logger.warn(`Kafka admin is unavailable: ${error instanceof Error ? error.message : String(error)}`);
        await admin.disconnect().catch(() => undefined);
      }
    }

    const pulsarUrl = this.configService.get<string>('PULSAR_ADMIN_URL');
    const authToken = this.configService.get<string>('PULSAR_AUTH_TOKEN');
    if (pulsarUrl) this.pulsarAdmin = new PulsarAdmin(pulsarUrl, authToken);

    if (this.kafkaAdmin || this.pulsarAdmin) {
      this.logger.log('Topic Manager initialized with configured broker admins');
    } else {
      this.logger.log('Topic Manager is idle; configure KAFKA_BROKERS or PULSAR_ADMIN_URL to enable it');
    }
  }

  async createTopic(options: CreateTopicOptions): Promise<void> {
    if (!this.kafkaAdmin && !this.pulsarAdmin) {
      throw new ServiceUnavailableException('Configure Kafka or Pulsar before creating a topic');
    }

    if (this.kafkaAdmin) try {
      const configs = {
        ...(options.config || {}),
        ...(options.retentionMs === undefined ? {} : { 'retention.ms': String(options.retentionMs) }),
        ...(options.retentionBytes === undefined ? {} : { 'retention.bytes': String(options.retentionBytes) }),
        ...(options.cleanupPolicy ? { 'cleanup.policy': options.cleanupPolicy } : {}),
      };
      await this.kafkaAdmin.createTopics({
        topics: [{
          topic: options.name,
          numPartitions: options.partitions,
          replicationFactor: options.replicationFactor,
          configEntries: Object.entries(configs).map(([key, value]) => ({
            name: key,
            value,
          })),
        }],
        waitForLeaders: true,
        timeout: 30000,
      });
      this.logger.log(`Created Kafka topic: ${options.name}`);
    } catch (error) {
      if (!error.message.includes('already exists')) {
        throw error;
      }
      this.logger.warn(`Kafka topic ${options.name} already exists`);
    }

    if (this.pulsarAdmin) try {
      await this.pulsarAdmin.topics().createPartitionedTopic(
        `persistent://public/default/${options.name}`,
        options.partitions
      );
      this.logger.log(`Created Pulsar topic: ${options.name}`);
    } catch (error) {
      if (!error.message.includes('already exists')) {
        this.logger.warn(`Pulsar topic creation warning: ${error.message}`);
      }
    }
  }

  async deleteTopic(name: string): Promise<void> {
    if (!this.kafkaAdmin && !this.pulsarAdmin) {
      throw new ServiceUnavailableException('Configure Kafka or Pulsar before deleting a topic');
    }
    if (this.kafkaAdmin) try {
      await this.kafkaAdmin.deleteTopics({
        topics: [name],
        timeout: 30000,
      });
      this.logger.log(`Deleted Kafka topic: ${name}`);
    } catch (error) {
      this.logger.warn(`Failed to delete Kafka topic ${name}: ${error.message}`);
    }

    if (this.pulsarAdmin) try {
      await this.pulsarAdmin.topics().deleteTopic(`persistent://public/default/${name}`, true);
      this.logger.log(`Deleted Pulsar topic: ${name}`);
    } catch (error) {
      this.logger.warn(`Failed to delete Pulsar topic ${name}: ${error.message}`);
    }
  }

  async getTopicMetadata(name: string): Promise<TopicMetadata> {
    // Get from Kafka
    const kafkaMetadata = await this.requireKafka().fetchTopicMetadata({ topics: [name] });

    const topic = kafkaMetadata.topics[0];
    if (!topic) throw new Error(`Topic ${name} not found`);

    return {
      name: topic.name,
      partitions: topic.partitions.length,
      replicationFactor: topic.partitions[0]?.replicas?.length || 0,
      configs: {}, // Would fetch from admin
      internal: topic.name.startsWith('__'),
    };
  }

  async listTopics(filter?: string): Promise<string[]> {
    let topics = await this.requireKafka().listTopics();

    if (filter) {
      topics = topics.filter(t => t.includes(filter));
    }

    return topics.filter(t => !t.startsWith('__')); // Filter internal topics
  }

  async getTopicConfigs(name: string): Promise<Record<string, string>> {
    const response = await this.requireKafka().describeConfigs({
      resources: [{ type: ConfigResourceTypes.TOPIC, name }],
      includeSynonyms: false,
    });
    const resource = response.resources.find((item) => item.resourceName === name);
    return Object.fromEntries(
      (resource?.configEntries ?? []).map((entry) => [entry.configName, entry.configValue ?? '']),
    );
  }

  async updateTopicConfig(name: string, configs: Record<string, string>): Promise<void> {
    const entries = Object.entries(configs).map(([name, value]) => ({
      name,
      value,
    }));

    await this.requireKafka().alterConfigs({
      validateOnly: false,
      resources: [{
        type: ConfigResourceTypes.TOPIC,
        name,
        configEntries: entries,
      }],
    });

    this.logger.log(`Updated config for topic: ${name}`);
  }

  async getPartitionLag(topic: string, groupId: string): Promise<{ partition: number; lag: number }[]> {
    const admin = this.requireKafka();
    const [offsets, highOffsets] = await Promise.all([admin.fetchOffsets({
      groupId,
      topics: [topic],
    }), admin.fetchTopicOffsets(topic)]);

    const topicOffsets = offsets.find((item) => item.topic === topic);
    if (!topicOffsets) return [];
    return topicOffsets.partitions.flatMap((partitionOffset) => {
      const high = highOffsets.find((item) => item.partition === partitionOffset.partition);
      if (!high || partitionOffset.offset === '-1') return [];
      return [{
        partition: partitionOffset.partition,
        lag: Math.max(0, Number(high.high) - Number(partitionOffset.offset)),
      }];
    });
  }

  async createPartitions(name: string, count: number): Promise<void> {
    await this.requireKafka().createPartitions({
      topicPartitions: [{
        topic: name,
        count,
      }],
    });

    this.logger.log(`Increased partitions for ${name} to ${count}`);
  }

  async setTopicRetention(name: string, retentionMs: number, retentionBytes: number = -1): Promise<void> {
    await this.requireKafka().alterConfigs({
      validateOnly: false,
      resources: [{
        type: ConfigResourceTypes.TOPIC,
        name,
        configEntries: [
          { name: 'retention.ms', value: retentionMs.toString() },
          { name: 'retention.bytes', value: retentionBytes.toString() },
        ],
      }],
    });

    this.logger.log(`Updated retention for ${name}: ${retentionMs}ms`);
  }

  async setTopicCleanupPolicy(name: string, policy: 'delete' | 'compact' | 'compact,delete'): Promise<void> {
    await this.requireKafka().alterConfigs({
      validateOnly: false,
      resources: [{
        type: ConfigResourceTypes.TOPIC,
        name,
        configEntries: [
          { name: 'cleanup.policy', value: policy },
        ],
      }],
    });

    this.logger.log(`Updated cleanup policy for ${name}: ${policy}`);
  }

  async getTopicOffsets(name: string): Promise<{ partition: number; earliest: string; latest: string }[]> {
    // Would use admin client to fetch offsets
    return [];
  }

  async healthCheck(): Promise<{ kafka: string; pulsar: string }> {
    const kafka = this.kafkaAdmin
      ? await this.kafkaAdmin.listTopics().then(() => 'healthy', () => 'unhealthy')
      : 'disabled';
    const pulsar = this.pulsarAdmin
      ? await this.pulsarAdmin.topics().getPartitionedTopicList('public/default').then(() => 'healthy', () => 'unhealthy')
      : 'disabled';
    return { kafka, pulsar };
  }

  private requireKafka(): Admin {
    if (!this.kafkaAdmin) throw new ServiceUnavailableException('Kafka is not configured');
    return this.kafkaAdmin;
  }
}
