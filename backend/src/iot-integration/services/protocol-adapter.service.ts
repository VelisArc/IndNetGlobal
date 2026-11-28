import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';

import {
  DeviceEntity,
  ConnectivityType,
} from '../entities/device.entity';
import {
  GatewayEntity,
} from '../entities/gateway.entity';
import {
  DataStreamEntity,
  DataStreamType,
  DataStreamEncoding,
} from '../entities/data-stream.entity';
import { DeviceRegistryService } from './device-registry.service';
import { DataIngestionService } from './data-ingestion.service';

export interface ProtocolAdapter {
  name: string;
  protocol: string;
  version: string;
  initialize(config: Record<string, any>): Promise<void>;
  connect(device: DeviceEntity): Promise<void>;
  disconnect(device: DeviceEntity): Promise<void>;
  subscribe(device: DeviceEntity, stream: DataStreamEntity): Promise<void>;
  unsubscribe(device: DeviceEntity, stream: DataStreamEntity): Promise<void>;
  publish(device: DeviceEntity, stream: DataStreamEntity, payload: any): Promise<void>;
  handleIncomingMessage(device: DeviceEntity, topic: string, payload: Buffer): Promise<void>;
  getSupportedEncodings(): DataStreamEncoding[];
  getCapabilities(): ProtocolCapabilities;
}

export interface ProtocolCapabilities {
  qosLevels: number[];
  retainedMessages: boolean;
  wildcardSubscriptions: boolean;
  sharedSubscriptions: boolean;
  messageExpiry: boolean;
  sessionPersistence: boolean;
  maxMessageSize: number;
  maxTopicLength: number;
}

export interface NormalizedMessage {
  deviceId: string;
  streamName: string;
  timestamp: Date;
  payload: any;
  encoding: DataStreamEncoding;
  metadata: Record<string, any>;
}

@Injectable()
export class ProtocolAdapterService {
  private readonly logger = new Logger(ProtocolAdapterService.name);
  private adapters: Map<string, ProtocolAdapter> = new Map();
  private deviceConnections: Map<string, Set<string>> = new Map(); // deviceId -> adapter names

  constructor(
    @InjectRepository(DeviceEntity)
    private readonly deviceRepo: Repository<DeviceEntity>,
    @InjectRepository(GatewayEntity)
    private readonly gatewayRepo: Repository<GatewayEntity>,
    @InjectRepository(DataStreamEntity)
    private readonly streamRepo: Repository<DataStreamEntity>,
    private readonly config: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    @Inject(forwardRef(() => DeviceRegistryService))
    private readonly deviceRegistry: DeviceRegistryService,
    @Inject(forwardRef(() => DataIngestionService))
    private readonly dataIngestion: DataIngestionService,
  ) {
    this.initializeAdapters();
  }

  private initializeAdapters(): void {
    // Register built-in protocol adapters
    this.registerAdapter(new MQTTAdapter());
    this.registerAdapter(new CoAPAdapter());
    this.registerAdapter(new HTTPAdapter());
    this.registerAdapter(new WebSocketAdapter());
    this.registerAdapter(new ModbusAdapter());
    this.registerAdapter(new OPCUAAdapter());
    this.registerAdapter(new LoRaWANAdapter());
    this.registerAdapter(new SigfoxAdapter());
    this.registerAdapter(new NBloTAdapter());
    this.registerAdapter(new ZigbeeAdapter());
  }

  registerAdapter(adapter: ProtocolAdapter): void {
    this.adapters.set(adapter.protocol, adapter);
    this.logger.log(`Registered protocol adapter: ${adapter.protocol} v${adapter.version}`);
  }

  getAdapter(protocol: string): ProtocolAdapter | undefined {
    return this.adapters.get(protocol);
  }

  getSupportedProtocols(): string[] {
    return Array.from(this.adapters.keys());
  }

  async connectDevice(deviceId: string): Promise<void> {
    const device = await this.deviceRepo.findOne({
      where: { id: deviceId },
      relations: ['gateway'],
    });
    if (!device) throw new NotFoundException('Device not found');

    const adapter = this.getAdapterForDevice(device);
    if (!adapter) {
      throw new BadRequestException(`No adapter found for device connectivity type: ${device.connectivityType}`);
    }

    try {
      await adapter.connect(device);
      this.trackConnection(deviceId, adapter.protocol);
      device.status = 'online' as any;
      device.lastSeenAt = new Date();
      await this.deviceRepo.save(device);
      this.eventEmitter.emit('iot.device.connected', { deviceId, protocol: adapter.protocol });
    } catch (error) {
      this.logger.error(`Failed to connect device ${deviceId} via ${adapter.protocol}:`, error);
      throw error;
    }
  }

  async disconnectDevice(deviceId: string): Promise<void> {
    const device = await this.deviceRepo.findOne({ where: { id: deviceId } });
    if (!device) throw new NotFoundException('Device not found');

    const adapters = this.deviceConnections.get(deviceId);
    if (adapters) {
      for (const protocol of adapters) {
        const adapter = this.adapters.get(protocol);
        if (adapter) {
          try {
            await adapter.disconnect(device);
          } catch (error) {
            this.logger.warn(`Error disconnecting device ${deviceId} from ${protocol}:`, error);
          }
        }
      }
      this.deviceConnections.delete(deviceId);
    }

    device.status = 'offline' as any;
    await this.deviceRepo.save(device);
    this.eventEmitter.emit('iot.device.disconnected', { deviceId });
  }

  async subscribeToStream(deviceId: string, streamName: string): Promise<void> {
    const device = await this.deviceRepo.findOne({ where: { id: deviceId } });
    if (!device) throw new NotFoundException('Device not found');

    const stream = await this.streamRepo.findOne({
      where: { deviceId, name: streamName }
    });
    if (!stream) throw new NotFoundException('Data stream not found');

    const adapter = this.getAdapterForDevice(device);
    if (!adapter) throw new BadRequestException('No protocol adapter available');

    await adapter.subscribe(device, stream);
    this.eventEmitter.emit('iot.stream.subscribed', { deviceId, streamName });
  }

  async unsubscribeFromStream(deviceId: string, streamName: string): Promise<void> {
    const device = await this.deviceRepo.findOne({ where: { id: deviceId } });
    if (!device) throw new NotFoundException('Device not found');

    const stream = await this.streamRepo.findOne({
      where: { deviceId, name: streamName }
    });
    if (!stream) throw new NotFoundException('Data stream not found');

    const adapter = this.getAdapterForDevice(device);
    if (!adapter) throw new BadRequestException('No protocol adapter available');

    await adapter.unsubscribe(device, stream);
    this.eventEmitter.emit('iot.stream.unsubscribed', { deviceId, streamName });
  }

  async publishToStream(deviceId: string, streamName: string, payload: any): Promise<void> {
    const device = await this.deviceRepo.findOne({ where: { id: deviceId } });
    if (!device) throw new NotFoundException('Device not found');

    const stream = await this.streamRepo.findOne({
      where: { deviceId, name: streamName }
    });
    if (!stream) throw new NotFoundException('Data stream not found');

    const adapter = this.getAdapterForDevice(device);
    if (!adapter) throw new BadRequestException('No protocol adapter available');

    await adapter.publish(device, stream, payload);
    this.eventEmitter.emit('iot.stream.published', { deviceId, streamName, payload });
  }

  async handleIncomingMessage(deviceId: string, topic: string, payload: Buffer): Promise<void> {
    const device = await this.deviceRepo.findOne({ where: { id: deviceId } });
    if (!device) {
      this.logger.warn(`Received message for unknown device: ${deviceId}`);
      return;
    }

    const adapter = this.getAdapterForDevice(device);
    if (!adapter) {
      this.logger.warn(`No adapter for device ${deviceId}`);
      return;
    }

    try {
      await adapter.handleIncomingMessage(device, topic, payload);
    } catch (error) {
      this.logger.error(`Error handling message for device ${deviceId}:`, error);
      throw error;
    }
  }

  getAdapterForDevice(device: DeviceEntity): ProtocolAdapter | undefined {
    // Try device's connectivity type first
    if (device.connectivityType) {
      const adapter = this.adapters.get(device.connectivityType);
      if (adapter) return adapter;
    }

    // Try gateway's protocol adapters
    if (device.gateway?.software?.protocolAdapters) {
      for (const pa of device.gateway.software.protocolAdapters) {
        const adapter = this.adapters.get(pa.protocol);
        if (adapter) return adapter;
      }
    }

    // Wi-Fi and Ethernet are network links, not application protocols.
    const configuredProtocol = device.connectivityConfig?.protocol;
    if (configuredProtocol && this.adapters.has(configuredProtocol)) {
      return this.adapters.get(configuredProtocol);
    }

    const typeMap: Partial<Record<ConnectivityType, string>> = {
      [ConnectivityType.LORAWAN]: 'lorawan',
      [ConnectivityType.SIGFOX]: 'sigfox',
      [ConnectivityType.NB_IOT]: 'nb_iot',
      [ConnectivityType.ZIGBEE]: 'zigbee',
      [ConnectivityType.THREAD]: 'thread',
      [ConnectivityType.BLE]: 'bluetooth',
    };

    return typeMap[device.connectivityType] ? this.adapters.get(typeMap[device.connectivityType]) : undefined;
  }

  private trackConnection(deviceId: string, protocol: string): void {
    if (!this.deviceConnections.has(deviceId)) {
      this.deviceConnections.set(deviceId, new Set());
    }
    this.deviceConnections.get(deviceId)!.add(protocol);
  }

  // Built-in Protocol Adapters
  // In production, these would be separate classes/files
}

// MQTT Adapter
class MQTTAdapter implements ProtocolAdapter {
  name = 'MQTT Adapter';
  protocol = 'mqtt';
  version = '5.0';

  async initialize(config: Record<string, any>): Promise<void> {
    // Initialize MQTT broker connection
  }

  async connect(device: DeviceEntity): Promise<void> {
    // Connect device to MQTT broker
  }

  async disconnect(device: DeviceEntity): Promise<void> {
    // Disconnect device from MQTT broker
  }

  async subscribe(device: DeviceEntity, stream: DataStreamEntity): Promise<void> {
    // Subscribe to MQTT topic
  }

  async unsubscribe(device: DeviceEntity, stream: DataStreamEntity): Promise<void> {
    // Unsubscribe from MQTT topic
  }

  async publish(device: DeviceEntity, stream: DataStreamEntity, payload: any): Promise<void> {
    // Publish to MQTT topic
  }

  async handleIncomingMessage(device: DeviceEntity, topic: string, payload: Buffer): Promise<void> {
    // Parse and normalize MQTT message
    const normalized = this.normalizeMessage(device, topic, payload);
    // Emit for data ingestion
  }

  getSupportedEncodings(): DataStreamEncoding[] {
    return [DataStreamEncoding.JSON, DataStreamEncoding.PROTOBUF, DataStreamEncoding.MSGPACK, DataStreamEncoding.BINARY];
  }

  getCapabilities(): ProtocolCapabilities {
    return {
      qosLevels: [0, 1, 2],
      retainedMessages: true,
      wildcardSubscriptions: true,
      sharedSubscriptions: true,
      messageExpiry: true,
      sessionPersistence: true,
      maxMessageSize: 268435456, // 256 MB
      maxTopicLength: 65535,
    };
  }

  private normalizeMessage(device: DeviceEntity, topic: string, payload: Buffer): any {
    // Normalize MQTT message to standard format
    return {
      deviceId: device.id,
      topic,
      payload: payload.toString(),
      timestamp: new Date(),
    };
  }
}

// CoAP Adapter
class CoAPAdapter implements ProtocolAdapter {
  name = 'CoAP Adapter';
  protocol = 'coap';
  version = '1.0';

  async initialize(config: Record<string, any>): Promise<void> {}
  async connect(device: DeviceEntity): Promise<void> {}
  async disconnect(device: DeviceEntity): Promise<void> {}
  async subscribe(device: DeviceEntity, stream: DataStreamEntity): Promise<void> {}
  async unsubscribe(device: DeviceEntity, stream: DataStreamEntity): Promise<void> {}
  async publish(device: DeviceEntity, stream: DataStreamEntity, payload: any): Promise<void> {}
  async handleIncomingMessage(device: DeviceEntity, topic: string, payload: Buffer): Promise<void> {}

  getSupportedEncodings(): DataStreamEncoding[] {
    return [DataStreamEncoding.JSON, DataStreamEncoding.CBOR, DataStreamEncoding.BINARY];
  }

  getCapabilities(): ProtocolCapabilities {
    return {
      qosLevels: [0, 1],
      retainedMessages: false,
      wildcardSubscriptions: false,
      sharedSubscriptions: false,
      messageExpiry: true,
      sessionPersistence: false,
      maxMessageSize: 1024,
      maxTopicLength: 255,
    };
  }
}

// HTTP Adapter
class HTTPAdapter implements ProtocolAdapter {
  name = 'HTTP Adapter';
  protocol = 'http';
  version = '1.1';

  async initialize(config: Record<string, any>): Promise<void> {}
  async connect(device: DeviceEntity): Promise<void> {}
  async disconnect(device: DeviceEntity): Promise<void> {}
  async subscribe(device: DeviceEntity, stream: DataStreamEntity): Promise<void> {}
  async unsubscribe(device: DeviceEntity, stream: DataStreamEntity): Promise<void> {}
  async publish(device: DeviceEntity, stream: DataStreamEntity, payload: any): Promise<void> {}
  async handleIncomingMessage(device: DeviceEntity, topic: string, payload: Buffer): Promise<void> {}

  getSupportedEncodings(): DataStreamEncoding[] {
    return [DataStreamEncoding.JSON, DataStreamEncoding.PROTOBUF, DataStreamEncoding.MSGPACK, DataStreamEncoding.BINARY];
  }

  getCapabilities(): ProtocolCapabilities {
    return {
      qosLevels: [],
      retainedMessages: false,
      wildcardSubscriptions: false,
      sharedSubscriptions: false,
      messageExpiry: false,
      sessionPersistence: false,
      maxMessageSize: 10485760, // 10 MB
      maxTopicLength: 2048,
    };
  }
}

// WebSocket Adapter
class WebSocketAdapter implements ProtocolAdapter {
  name = 'WebSocket Adapter';
  protocol = 'websocket';
  version = '1.0';

  async initialize(config: Record<string, any>): Promise<void> {}
  async connect(device: DeviceEntity): Promise<void> {}
  async disconnect(device: DeviceEntity): Promise<void> {}
  async subscribe(device: DeviceEntity, stream: DataStreamEntity): Promise<void> {}
  async unsubscribe(device: DeviceEntity, stream: DataStreamEntity): Promise<void> {}
  async publish(device: DeviceEntity, stream: DataStreamEntity, payload: any): Promise<void> {}
  async handleIncomingMessage(device: DeviceEntity, topic: string, payload: Buffer): Promise<void> {}

  getSupportedEncodings(): DataStreamEncoding[] {
    return [DataStreamEncoding.JSON, DataStreamEncoding.PROTOBUF, DataStreamEncoding.MSGPACK];
  }

  getCapabilities(): ProtocolCapabilities {
    return {
      qosLevels: [],
      retainedMessages: false,
      wildcardSubscriptions: true,
      sharedSubscriptions: true,
      messageExpiry: false,
      sessionPersistence: true,
      maxMessageSize: 16777216, // 16 MB
      maxTopicLength: 255,
    };
  }
}

// Modbus Adapter
class ModbusAdapter implements ProtocolAdapter {
  name = 'Modbus Adapter';
  protocol = 'modbus';
  version = '1.0';

  async initialize(config: Record<string, any>): Promise<void> {}
  async connect(device: DeviceEntity): Promise<void> {}
  async disconnect(device: DeviceEntity): Promise<void> {}
  async subscribe(device: DeviceEntity, stream: DataStreamEntity): Promise<void> {}
  async unsubscribe(device: DeviceEntity, stream: DataStreamEntity): Promise<void> {}
  async publish(device: DeviceEntity, stream: DataStreamEntity, payload: any): Promise<void> {}
  async handleIncomingMessage(device: DeviceEntity, topic: string, payload: Buffer): Promise<void> {}

  getSupportedEncodings(): DataStreamEncoding[] {
    return [DataStreamEncoding.BINARY];
  }

  getCapabilities(): ProtocolCapabilities {
    return {
      qosLevels: [],
      retainedMessages: false,
      wildcardSubscriptions: false,
      sharedSubscriptions: false,
      messageExpiry: false,
      sessionPersistence: false,
      maxMessageSize: 256,
      maxTopicLength: 10,
    };
  }
}

// OPC UA Adapter
class OPCUAAdapter implements ProtocolAdapter {
  name = 'OPC UA Adapter';
  protocol = 'opcua';
  version = '1.04';

  async initialize(config: Record<string, any>): Promise<void> {}
  async connect(device: DeviceEntity): Promise<void> {}
  async disconnect(device: DeviceEntity): Promise<void> {}
  async subscribe(device: DeviceEntity, stream: DataStreamEntity): Promise<void> {}
  async unsubscribe(device: DeviceEntity, stream: DataStreamEntity): Promise<void> {}
  async publish(device: DeviceEntity, stream: DataStreamEntity, payload: any): Promise<void> {}
  async handleIncomingMessage(device: DeviceEntity, topic: string, payload: Buffer): Promise<void> {}

  getSupportedEncodings(): DataStreamEncoding[] {
    return [DataStreamEncoding.JSON, DataStreamEncoding.BINARY];
  }

  getCapabilities(): ProtocolCapabilities {
    return {
      qosLevels: [],
      retainedMessages: false,
      wildcardSubscriptions: true,
      sharedSubscriptions: true,
      messageExpiry: false,
      sessionPersistence: true,
      maxMessageSize: 1048576, // 1 MB
      maxTopicLength: 4096,
    };
  }
}

// LoRaWAN Adapter
class LoRaWANAdapter implements ProtocolAdapter {
  name = 'LoRaWAN Adapter';
  protocol = 'lorawan';
  version = '1.1';

  async initialize(config: Record<string, any>): Promise<void> {}
  async connect(device: DeviceEntity): Promise<void> {}
  async disconnect(device: DeviceEntity): Promise<void> {}
  async subscribe(device: DeviceEntity, stream: DataStreamEntity): Promise<void> {}
  async unsubscribe(device: DeviceEntity, stream: DataStreamEntity): Promise<void> {}
  async publish(device: DeviceEntity, stream: DataStreamEntity, payload: any): Promise<void> {}
  async handleIncomingMessage(device: DeviceEntity, topic: string, payload: Buffer): Promise<void> {}

  getSupportedEncodings(): DataStreamEncoding[] {
    return [DataStreamEncoding.BINARY, DataStreamEncoding.BASE64];
  }

  getCapabilities(): ProtocolCapabilities {
    return {
      qosLevels: [0],
      retainedMessages: false,
      wildcardSubscriptions: false,
      sharedSubscriptions: false,
      messageExpiry: false,
      sessionPersistence: false,
      maxMessageSize: 51,
      maxTopicLength: 32,
    };
  }
}

// Sigfox Adapter
class SigfoxAdapter implements ProtocolAdapter {
  name = 'Sigfox Adapter';
  protocol = 'sigfox';
  version = '1.0';

  async initialize(config: Record<string, any>): Promise<void> {}
  async connect(device: DeviceEntity): Promise<void> {}
  async disconnect(device: DeviceEntity): Promise<void> {}
  async subscribe(device: DeviceEntity, stream: DataStreamEntity): Promise<void> {}
  async unsubscribe(device: DeviceEntity, stream: DataStreamEntity): Promise<void> {}
  async publish(device: DeviceEntity, stream: DataStreamEntity, payload: any): Promise<void> {}
  async handleIncomingMessage(device: DeviceEntity, topic: string, payload: Buffer): Promise<void> {}

  getSupportedEncodings(): DataStreamEncoding[] {
    return [DataStreamEncoding.BINARY, DataStreamEncoding.BASE64];
  }

  getCapabilities(): ProtocolCapabilities {
    return {
      qosLevels: [0],
      retainedMessages: false,
      wildcardSubscriptions: false,
      sharedSubscriptions: false,
      messageExpiry: false,
      sessionPersistence: false,
      maxMessageSize: 12,
      maxTopicLength: 8,
    };
  }
}

// NB-IoT Adapter
class NBloTAdapter implements ProtocolAdapter {
  name = 'NB-IoT Adapter';
  protocol = 'nb_iot';
  version = '1.0';

  async initialize(config: Record<string, any>): Promise<void> {}
  async connect(device: DeviceEntity): Promise<void> {}
  async disconnect(device: DeviceEntity): Promise<void> {}
  async subscribe(device: DeviceEntity, stream: DataStreamEntity): Promise<void> {}
  async unsubscribe(device: DeviceEntity, stream: DataStreamEntity): Promise<void> {}
  async publish(device: DeviceEntity, stream: DataStreamEntity, payload: any): Promise<void> {}
  async handleIncomingMessage(device: DeviceEntity, topic: string, payload: Buffer): Promise<void> {}

  getSupportedEncodings(): DataStreamEncoding[] {
    return [DataStreamEncoding.JSON, DataStreamEncoding.BINARY];
  }

  getCapabilities(): ProtocolCapabilities {
    return {
      qosLevels: [],
      retainedMessages: false,
      wildcardSubscriptions: false,
      sharedSubscriptions: false,
      messageExpiry: false,
      sessionPersistence: false,
      maxMessageSize: 1600,
      maxTopicLength: 255,
    };
  }
}

// Zigbee Adapter
class ZigbeeAdapter implements ProtocolAdapter {
  name = 'Zigbee Adapter';
  protocol = 'zigbee';
  version = '3.0';

  async initialize(config: Record<string, any>): Promise<void> {}
  async connect(device: DeviceEntity): Promise<void> {}
  async disconnect(device: DeviceEntity): Promise<void> {}
  async subscribe(device: DeviceEntity, stream: DataStreamEntity): Promise<void> {}
  async unsubscribe(device: DeviceEntity, stream: DataStreamEntity): Promise<void> {}
  async publish(device: DeviceEntity, stream: DataStreamEntity, payload: any): Promise<void> {}
  async handleIncomingMessage(device: DeviceEntity, topic: string, payload: Buffer): Promise<void> {}

  getSupportedEncodings(): DataStreamEncoding[] {
    return [DataStreamEncoding.BINARY, DataStreamEncoding.JSON];
  }

  getCapabilities(): ProtocolCapabilities {
    return {
      qosLevels: [0],
      retainedMessages: false,
      wildcardSubscriptions: false,
      sharedSubscriptions: false,
      messageExpiry: false,
      sessionPersistence: false,
      maxMessageSize: 100,
      maxTopicLength: 16,
    };
  }
}
