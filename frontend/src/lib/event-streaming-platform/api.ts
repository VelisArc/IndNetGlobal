import { apiClient } from '@/lib/api-client';
import {
  EventStream,
  EventStreamStatus,
  EventStreamType,
  EventSerializationFormat,
  EventStreamListFilters,
  EventStreamTopic,
  EventStreamSchema,
  EventStreamConsumerGroup,
  EventStreamConnector,
  EventStreamConnectorType,
  EventStreamConnectorStatus,
  EventStreamProcessingJob,
  EventStreamProcessingJobStatus,
  EventStreamMessage,
  EventStreamDashboard,
  CreateEventStreamDto,
  CreateEventStreamTopicDto,
  CreateEventStreamSchemaDto,
  CreateEventStreamConsumerGroupDto,
  CreateEventStreamConnectorDto,
  CreateEventStreamProcessingJobDto,
} from './types';

export const eventStreamingApi = {
  // ==================== Event Streams ====================

  async createStream(dto: CreateEventStreamDto & { organizationId: string; userId: string }): Promise<EventStream> {
    const { organizationId, userId, ...streamData } = dto;
    return apiClient.post(`/event-streaming-platform/streams?orgId=${encodeURIComponent(organizationId)}`, {
      ...streamData,
      createdById: userId,
    });
  },

  async listStreams(
    organizationId: string,
    filters: EventStreamListFilters & { status?: EventStreamStatus; streamType?: EventStreamType; search?: string }
  ): Promise<{ data: EventStream[]; total: number }> {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        params.set(key, String(value));
      }
    });
    return apiClient.get(`/event-streaming-platform/streams?orgId=${encodeURIComponent(organizationId)}&${params.toString()}`);
  },

  async getStream(id: string, organizationId: string): Promise<EventStream> {
    return apiClient.get(`/event-streaming-platform/streams/${encodeURIComponent(id)}?orgId=${encodeURIComponent(organizationId)}`);
  },

  async updateStream(id: string, organizationId: string, updateData: Partial<EventStream>): Promise<EventStream> {
    return apiClient.put(`/event-streaming-platform/streams/${encodeURIComponent(id)}?orgId=${encodeURIComponent(organizationId)}`, updateData);
  },

  async deleteStream(id: string, organizationId: string): Promise<void> {
    return apiClient.delete(`/event-streaming-platform/streams/${encodeURIComponent(id)}?orgId=${encodeURIComponent(organizationId)}`);
  },

  async activateStream(id: string, organizationId: string): Promise<EventStream> {
    return apiClient.post(`/event-streaming-platform/streams/${encodeURIComponent(id)}/activate?orgId=${encodeURIComponent(organizationId)}`, {});
  },

  async pauseStream(id: string, organizationId: string): Promise<EventStream> {
    return apiClient.post(`/event-streaming-platform/streams/${encodeURIComponent(id)}/pause?orgId=${encodeURIComponent(organizationId)}`, {});
  },

  async updateStreamMetrics(
    id: string,
    organizationId: string,
    metrics: {
      messagesProduced?: number;
      messagesConsumed?: number;
      bytesProduced?: number;
      bytesConsumed?: number;
      produceLatencyP50Ms?: number;
      produceLatencyP99Ms?: number;
      consumeLatencyP50Ms?: number;
      consumeLatencyP99Ms?: number;
    }
  ): Promise<EventStream> {
    return apiClient.post(`/event-streaming-platform/streams/${encodeURIComponent(id)}/metrics?orgId=${encodeURIComponent(organizationId)}`, metrics);
  },

  async getStreamDashboard(organizationId: string): Promise<EventStreamDashboard> {
    return apiClient.get(`/event-streaming-platform/dashboard?orgId=${encodeURIComponent(organizationId)}`);
  },

  // ==================== Topics ====================

  async createTopic(dto: CreateEventStreamTopicDto & { organizationId: string; streamId: string }): Promise<EventStreamTopic> {
    const { organizationId, streamId, ...topicData } = dto;
    return apiClient.post(`/event-streaming-platform/streams/${encodeURIComponent(streamId)}/topics?orgId=${encodeURIComponent(organizationId)}`, topicData);
  },

  async listTopics(
    organizationId: string,
    streamId: string,
    filters: { status?: string; search?: string; page?: number; limit?: number } = {}
  ): Promise<{ data: EventStreamTopic[]; total: number }> {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        params.set(key, String(value));
      }
    });
    return apiClient.get(`/event-streaming-platform/streams/${encodeURIComponent(streamId)}/topics?orgId=${encodeURIComponent(organizationId)}&${params.toString()}`);
  },

  async getTopic(id: string): Promise<EventStreamTopic> {
    return apiClient.get(`/event-streaming-platform/topics/${encodeURIComponent(id)}`);
  },

  async updateTopicMetrics(id: string, metrics: { messageCount?: number; sizeBytes?: number }): Promise<EventStreamTopic> {
    return apiClient.post(`/event-streaming-platform/topics/${encodeURIComponent(id)}/metrics`, metrics);
  },

  // ==================== Schemas ====================

  async registerSchema(dto: CreateEventStreamSchemaDto & { organizationId: string; topicId: string }): Promise<EventStreamSchema> {
    const { organizationId, topicId, ...schemaData } = dto;
    return apiClient.post(`/event-streaming-platform/topics/${encodeURIComponent(topicId)}/schemas?orgId=${encodeURIComponent(organizationId)}`, schemaData);
  },

  async listSchemas(topicId: string, filters: { isLatest?: boolean; page?: number; limit?: number } = {}): Promise<{ data: EventStreamSchema[]; total: number }> {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        params.set(key, String(value));
      }
    });
    return apiClient.get(`/event-streaming-platform/topics/${encodeURIComponent(topicId)}/schemas?${params.toString()}`);
  },

  async getLatestSchema(topicId: string): Promise<EventStreamSchema> {
    return apiClient.get(`/event-streaming-platform/topics/${encodeURIComponent(topicId)}/schemas/latest`);
  },

  async checkSchemaCompatibility(topicId: string, schema: Record<string, any>): Promise<{ compatible: boolean; issues: string[] }> {
    return apiClient.post(`/event-streaming-platform/topics/${encodeURIComponent(topicId)}/schemas/compatibility`, { schema });
  },

  // ==================== Consumer Groups ====================

  async createConsumerGroup(dto: CreateEventStreamConsumerGroupDto & { organizationId: string; streamId: string }): Promise<EventStreamConsumerGroup> {
    const { organizationId, streamId, ...groupData } = dto;
    return apiClient.post(`/event-streaming-platform/streams/${encodeURIComponent(streamId)}/consumer-groups?orgId=${encodeURIComponent(organizationId)}`, groupData);
  },

  async listConsumerGroups(
    organizationId: string,
    streamId: string,
    filters: { status?: string; page?: number; limit?: number } = {}
  ): Promise<{ data: EventStreamConsumerGroup[]; total: number }> {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        params.set(key, String(value));
      }
    });
    return apiClient.get(`/event-streaming-platform/streams/${encodeURIComponent(streamId)}/consumer-groups?orgId=${encodeURIComponent(organizationId)}&${params.toString()}`);
  },

  async updateConsumerGroupMetrics(id: string, metrics: { memberCount?: number; lag?: number; consumeRatePerSec?: number }): Promise<EventStreamConsumerGroup> {
    return apiClient.post(`/event-streaming-platform/consumer-groups/${encodeURIComponent(id)}/metrics`, metrics);
  },

  // ==================== Connectors ====================

  async createConnector(dto: CreateEventStreamConnectorDto & { organizationId: string; userId: string }): Promise<EventStreamConnector> {
    const { organizationId, userId, ...connectorData } = dto;
    return apiClient.post(`/event-streaming-platform/connectors?orgId=${encodeURIComponent(organizationId)}`, {
      ...connectorData,
      createdById: userId,
    });
  },

  async listConnectors(
    organizationId: string,
    filters: {
      status?: EventStreamConnectorStatus;
      connectorType?: EventStreamConnectorType;
      streamId?: string;
      search?: string;
      page?: number;
      limit?: number;
    } = {}
  ): Promise<{ data: EventStreamConnector[]; total: number }> {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        params.set(key, String(value));
      }
    });
    return apiClient.get(`/event-streaming-platform/connectors?orgId=${encodeURIComponent(organizationId)}&${params.toString()}`);
  },

  async getConnector(id: string, organizationId: string): Promise<EventStreamConnector> {
    return apiClient.get(`/event-streaming-platform/connectors/${encodeURIComponent(id)}?orgId=${encodeURIComponent(organizationId)}`);
  },

  async startConnector(id: string, organizationId: string): Promise<EventStreamConnector> {
    return apiClient.post(`/event-streaming-platform/connectors/${encodeURIComponent(id)}/start?orgId=${encodeURIComponent(organizationId)}`, {});
  },

  async pauseConnector(id: string, organizationId: string): Promise<EventStreamConnector> {
    return apiClient.post(`/event-streaming-platform/connectors/${encodeURIComponent(id)}/pause?orgId=${encodeURIComponent(organizationId)}`, {});
  },

  async updateConnectorMetrics(id: string, metrics: { runningTasks?: number; messagesProcessed?: number; messagesFailed?: number; lastError?: string }): Promise<EventStreamConnector> {
    return apiClient.post(`/event-streaming-platform/connectors/${encodeURIComponent(id)}/metrics`, metrics);
  },

  // ==================== Processing Jobs ====================

  async createProcessingJob(dto: CreateEventStreamProcessingJobDto & { organizationId: string; userId: string }): Promise<EventStreamProcessingJob> {
    const { organizationId, userId, ...jobData } = dto;
    return apiClient.post(`/event-streaming-platform/processing-jobs?orgId=${encodeURIComponent(organizationId)}`, {
      ...jobData,
      createdById: userId,
      status: 'created',
    });
  },

  async listProcessingJobs(
    organizationId: string,
    filters: { status?: EventStreamProcessingJobStatus; streamId?: string; page?: number; limit?: number } = {}
  ): Promise<{ data: EventStreamProcessingJob[]; total: number }> {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        params.set(key, String(value));
      }
    });
    return apiClient.get(`/event-streaming-platform/processing-jobs?orgId=${encodeURIComponent(organizationId)}&${params.toString()}`);
  },

  async getProcessingJob(id: string, organizationId: string): Promise<EventStreamProcessingJob> {
    return apiClient.get(`/event-streaming-platform/processing-jobs/${encodeURIComponent(id)}?orgId=${encodeURIComponent(organizationId)}`);
  },

  async startProcessingJob(id: string, organizationId: string): Promise<EventStreamProcessingJob> {
    return apiClient.post(`/event-streaming-platform/processing-jobs/${encodeURIComponent(id)}/start?orgId=${encodeURIComponent(organizationId)}`, {});
  },

  async stopProcessingJob(id: string, organizationId: string): Promise<EventStreamProcessingJob> {
    return apiClient.post(`/event-streaming-platform/processing-jobs/${encodeURIComponent(id)}/stop?orgId=${encodeURIComponent(organizationId)}`, {});
  },

  // ==================== Message Publishing ====================

  async publishMessage(
    streamId: string,
    topicId: string,
    organizationId: string,
    message: {
      key?: string;
      value: Record<string, any>;
      headers?: Record<string, string>;
    }
  ): Promise<{ messageId: string; timestamp: Date }> {
    return apiClient.post(`/event-streaming-platform/publish?orgId=${encodeURIComponent(organizationId)}`, {
      streamId,
      topicId,
      ...message,
    });
  },

  // ==================== Schema Versions ====================

  async listSchemaVersions(topicId: string): Promise<{ data: EventStreamSchema[]; total: number }> {
    return apiClient.get(`/event-streaming-platform/topics/${encodeURIComponent(topicId)}/schemas/versions`);
  },

  async getSchemaVersion(topicId: string, version: number): Promise<EventStreamSchema> {
    return apiClient.get(`/event-streaming-platform/topics/${encodeURIComponent(topicId)}/schemas/version/${version}`);
  },

  // ==================== Advanced Features ====================

  async getConsumerLag(organizationId: string, consumerGroupId: string): Promise<{ lag: number; lastConsumedAt?: Date }> {
    return apiClient.get(`/event-streaming-platform/consumer-groups/${encodeURIComponent(consumerGroupId)}/lag?orgId=${encodeURIComponent(organizationId)}`);
  },

  async triggerConnectorSync(id: string, organizationId: string): Promise<{ synced: number; durationMs: number }> {
    return apiClient.post(`/event-streaming-platform/connectors/${encodeURIComponent(id)}/sync?orgId=${encodeURIComponent(organizationId)}`, {});
  },

  async testConnector(id: string, organizationId: string): Promise<{ success: boolean; errors?: string[] }> {
    return apiClient.post(`/event-streaming-platform/connectors/${encodeURIComponent(id)}/test?orgId=${encodeURIComponent(organizationId)}`, {});
  },

  async getProcessingJobLogs(id: string, organizationId: string, options: { lines?: number; tail?: boolean } = {}): Promise<string> {
    const params = new URLSearchParams();
    Object.entries(options).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        params.set(key, String(value));
      }
    });
    return apiClient.get(`/event-streaming-platform/processing-jobs/${encodeURIComponent(id)}/logs?orgId=${encodeURIComponent(organizationId)}&${params.toString()}`);
  },

  async resetConsumerOffset(organizationId: string, consumerGroupId: string, topicId: string, partition: number): Promise<void> {
    return apiClient.post(`/event-streaming-platform/consumer-groups/${encodeURIComponent(consumerGroupId)}/reset-offset?orgId=${encodeURIComponent(organizationId)}`, {
      topicId,
      partition,
    });
  },
};