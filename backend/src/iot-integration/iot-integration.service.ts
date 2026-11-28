import {
  Injectable,
  Logger,
} from '@nestjs/common';
import { DeviceRegistryService } from './services/device-registry.service';
import { ProtocolAdapterService } from './services/protocol-adapter.service';
import { DataIngestionService } from './services/data-ingestion.service';
import { CommandDispatcherService } from './services/command-dispatcher.service';
import { FirmwareManagementService } from './services/firmware-management.service';

@Injectable()
export class IotIntegrationService {
  private readonly logger = new Logger(IotIntegrationService.name);

  constructor(
    private readonly deviceRegistry: DeviceRegistryService,
    private readonly protocolAdapter: ProtocolAdapterService,
    private readonly dataIngestion: DataIngestionService,
    private readonly commandDispatcher: CommandDispatcherService,
    private readonly firmwareManagement: FirmwareManagementService,
  ) {}

  // ============================================================
  // Device Registry Delegation
  // ============================================================

  async createDevice(dto: any) {
    return this.deviceRegistry.createDevice(dto);
  }

  async getDevice(organizationId: string, deviceId: string) {
    return this.deviceRegistry.getDevice(organizationId, deviceId);
  }

  async listDevices(organizationId: string, filters: any) {
    return this.deviceRegistry.listDevices(organizationId, filters);
  }

  async updateDevice(organizationId: string, deviceId: string, dto: any) {
    return this.deviceRegistry.updateDevice(organizationId, deviceId, dto);
  }

  async deleteDevice(organizationId: string, deviceId: string) {
    return this.deviceRegistry.deleteDevice(organizationId, deviceId);
  }

  async provisionDevice(organizationId: string, deviceId: string, userId: string) {
    return this.deviceRegistry.provisionDevice(organizationId, deviceId, userId);
  }

  async activateDevice(organizationId: string, deviceId: string) {
    return this.deviceRegistry.activateDevice(organizationId, deviceId);
  }

  async deactivateDevice(organizationId: string, deviceId: string) {
    return this.deviceRegistry.deactivateDevice(organizationId, deviceId);
  }

  async bulkProvision(dto: any) {
    return this.deviceRegistry.bulkProvision(dto);
  }

  async getDeviceHealth(organizationId: string, deviceId: string) {
    return this.deviceRegistry.getDeviceHealth(organizationId, deviceId);
  }

  // ============================================================
  // Protocol Adapter Delegation
  // ============================================================

  getSupportedProtocols() {
    return this.protocolAdapter.getSupportedProtocols();
  }

  getAdapter(protocol: string) {
    return this.protocolAdapter.getAdapter(protocol);
  }

  async connectDevice(deviceId: string) {
    return this.protocolAdapter.connectDevice(deviceId);
  }

  async disconnectDevice(deviceId: string) {
    return this.protocolAdapter.disconnectDevice(deviceId);
  }

  async subscribeToStream(deviceId: string, streamName: string) {
    return this.protocolAdapter.subscribeToStream(deviceId, streamName);
  }

  async unsubscribeFromStream(deviceId: string, streamName: string) {
    return this.protocolAdapter.unsubscribeFromStream(deviceId, streamName);
  }

  async publishToStream(deviceId: string, streamName: string, payload: any) {
    return this.protocolAdapter.publishToStream(deviceId, streamName, payload);
  }

  async handleIncomingMessage(deviceId: string, topic: string, payload: Buffer) {
    return this.protocolAdapter.handleIncomingMessage(deviceId, topic, payload);
  }

  // ============================================================
  // Data Ingestion Delegation
  // ============================================================

  async ingestDataPoint(dataPoint: any) {
    return this.dataIngestion.ingestDataPoint(dataPoint);
  }

  async ingestBatch(dataPoints: any[]) {
    return this.dataIngestion.ingestBatch(dataPoints);
  }

  async queryData(deviceId: string, streamName: string, from: Date, to: Date, options?: any) {
    return this.dataIngestion.queryData(deviceId, streamName, from, to, options);
  }

  async getLatestValue(deviceId: string, streamName: string) {
    return this.dataIngestion.getLatestValue(deviceId, streamName);
  }

  async getStatistics(deviceId: string, streamName: string, from: Date, to: Date) {
    return this.dataIngestion.getStatistics(deviceId, streamName, from, to);
  }

  // ============================================================
  // Command Dispatcher Delegation
  // ============================================================

  async sendCommand(options: any) {
    return this.commandDispatcher.sendCommand(options);
  }

  async sendBulkCommand(options: any) {
    return this.commandDispatcher.sendBulkCommand(options);
  }

  async getCommand(deviceId: string, commandId: string) {
    return this.commandDispatcher.getCommand(deviceId, commandId);
  }

  async listCommands(deviceId: string, filters: any) {
    return this.commandDispatcher.listCommands(deviceId, filters);
  }

  async cancelCommand(deviceId: string, commandId: string) {
    return this.commandDispatcher.cancelCommand(deviceId, commandId);
  }

  async retryCommand(deviceId: string, commandId: string) {
    return this.commandDispatcher.retryCommand(deviceId, commandId);
  }

  async getCommandStats(deviceId: string, from?: Date, to?: Date) {
    return this.commandDispatcher.getCommandStats(deviceId, from, to);
  }

  // ============================================================
  // Firmware Management Delegation
  // ============================================================

  async createFirmware(dto: any) {
    return this.firmwareManagement.createFirmware(dto);
  }

  async getFirmware(organizationId: string, firmwareId: string) {
    return this.firmwareManagement.getFirmware(organizationId, firmwareId);
  }

  async listFirmware(organizationId: string, filters: any) {
    return this.firmwareManagement.listFirmware(organizationId, filters);
  }

  async updateFirmware(dto: any) {
    return this.firmwareManagement.updateFirmware(dto);
  }

  async deleteFirmware(organizationId: string, firmwareId: string) {
    return this.firmwareManagement.deleteFirmware(organizationId, firmwareId);
  }

  async publishFirmware(dto: any) {
    return this.firmwareManagement.publishFirmware(dto);
  }

  async deprecateFirmware(organizationId: string, firmwareId: string, replacementId?: string) {
    return this.firmwareManagement.deprecateFirmware(organizationId, firmwareId, replacementId);
  }

  async reportUpdateProgress(deviceId: string, update: any) {
    return this.firmwareManagement.reportUpdateProgress(deviceId, update);
  }

  async getCampaignProgress(firmwareId: string) {
    return this.firmwareManagement.getCampaignProgress(firmwareId);
  }

  async getTemplateFirmwareVersions(templateId: string) {
    return this.firmwareManagement.getTemplateFirmwareVersions(templateId);
  }

  async checkDeviceNeedsUpdate(deviceId: string) {
    return this.firmwareManagement.checkDeviceNeedsUpdate(deviceId);
  }

  // ============================================================
  // Health Check
  // ============================================================

  async healthCheck() {
    return {
      status: 'ok',
      module: 'iot-integration',
      timestamp: new Date().toISOString(),
      services: {
        device_registry: 'available',
        protocol_adapters: this.protocolAdapter.getSupportedProtocols().length,
        data_ingestion: 'available',
        command_dispatcher: 'available',
        firmware_management: 'available',
      },
    };
  }
}