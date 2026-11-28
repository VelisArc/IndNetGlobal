import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { BlockchainNetwork } from './blockchain-network.entity';
import { SmartContract } from './smart-contract.entity';
import { Transaction } from './transaction.entity';

export enum TraceabilityEventType {
  PRODUCT_CREATED = 'product_created',
  RAW_MATERIAL_SOURCED = 'raw_material_sourced',
  MANUFACTURING_STARTED = 'manufacturing_started',
  MANUFACTURING_COMPLETED = 'manufacturing_completed',
  QUALITY_INSPECTION = 'quality_inspection',
  CERTIFICATION_ISSUED = 'certification_issued',
  PACKAGING = 'packaging',
  SHIPPING_INITIATED = 'shipping_initiated',
  IN_TRANSIT = 'in_transit',
  CUSTOMS_CLEARANCE = 'customs_clearance',
  DELIVERY_COMPLETED = 'delivery_completed',
  OWNERSHIP_TRANSFERRED = 'ownership_transferred',
  CUSTODY_CHANGED = 'custody_changed',
  TEMPERATURE_EXCURSION = 'temperature_excursion',
  HUMIDITY_EXCURSION = 'humidity_excursion',
  SHOCK_DETECTED = 'shock_detected',
  LIGHT_EXPOSURE = 'light_exposure',
  TAMPER_DETECTED = 'tamper_detected',
  RECALL_INITIATED = 'recall_initiated',
  RECALL_COMPLETED = 'recall_completed',
  DISPOSAL = 'disposal',
  RECYCLING = 'recycling',
  CUSTOM = 'custom',
}

export enum TraceabilityStatus {
  PENDING = 'pending',
  RECORDED = 'recorded',
  CONFIRMED = 'confirmed',
  DISPUTED = 'disputed',
  INVALID = 'invalid',
}

@Entity('traceability_records')
@Index(['organizationId', 'status'])
@Index(['productId'])
@Index(['batchId'])
@Index(['eventType'])
@Index(['timestamp'])
@Index(['blockchainTxHash'])
export class TraceabilityRecord {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @Column('uuid', { nullable: true })
  networkId: string;

  @ManyToOne(() => BlockchainNetwork)
  @JoinColumn({ name: 'networkId' })
  network: BlockchainNetwork;

  @Column('uuid', { nullable: true })
  contractId: string;

  @ManyToOne(() => SmartContract)
  @JoinColumn({ name: 'contractId' })
  contract: SmartContract;

  @Column('uuid', { nullable: true })
  transactionId: string;

  @ManyToOne(() => Transaction)
  @JoinColumn({ name: 'transactionId' })
  transaction: Transaction;

  @Column({ type: 'varchar', length: 66, nullable: true })
  blockchainTxHash: string;

  @Column('int', { nullable: true })
  blockchainBlockNumber: number;

  @Column('varchar', { length: 100 })
  productId: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  batchId: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  serialNumber: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  gtin: string;

  @Column({ type: 'enum', enum: TraceabilityEventType })
  eventType: TraceabilityEventType;

  @Column({ type: 'enum', enum: TraceabilityStatus, default: TraceabilityStatus.PENDING })
  status: TraceabilityStatus;

  @Column('varchar', { length: 200 })
  eventName: string;

  @Column('text', { nullable: true })
  description: string;

  @Column('timestamp')
  timestamp: Date;

  @Column({ type: 'varchar', length: 100, nullable: true })
  locationId: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  locationName: string;

  @Column('decimal', { precision: 10, scale: 6, nullable: true })
  latitude: string;

  @Column('decimal', { precision: 10, scale: 6, nullable: true })
  longitude: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  facilityId: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  facilityName: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  actorId: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  actorName: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  actorRole: string;

  @Column('jsonb', { nullable: true })
  productData: ProductData;

  @Column('jsonb', { nullable: true })
  measurements: Measurement[];

  @Column('jsonb', { nullable: true })
  certifications: Certification[];

  @Column('jsonb', { nullable: true })
  documents: DocumentReference[];

  @Column('jsonb', { nullable: true })
  iotData: IoTData;

  @Column('jsonb', { nullable: true })
  environmentalConditions: EnvironmentalConditions;

  @Column('jsonb', { nullable: true })
  qualityMetrics: QualityMetrics;

  @Column('jsonb', { nullable: true })
  complianceData: ComplianceData;

  @Column('jsonb', { nullable: true })
  customData: Record<string, any>;

  @Column('jsonb', { nullable: true })
  previousRecordIds: string[];

  @Column('jsonb', { nullable: true })
  nextRecordIds: string[];

  @Column({ type: 'varchar', length: 66, nullable: true })
  merkleRoot: string;

  @Column('int', { default: 0 })
  merkleProofIndex: number;

  @Column('jsonb', { nullable: true })
  merkleProof: string[];

  @Column('boolean', { default: false })
  isImmutable: boolean;

  @Column('timestamp', { nullable: true })
  confirmedAt: Date;

  @Column({ type: 'varchar', length: 100, nullable: true })
  confirmedBy: string;

  @Column('text', { nullable: true })
  disputeReason: string;

  @Column('timestamp', { nullable: true })
  disputedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export interface ProductData {
  name: string;
  description?: string;
  category?: string;
  subCategory?: string;
  brand?: string;
  model?: string;
  variant?: string;
  weight?: number;
  weightUnit?: string;
  dimensions?: Dimensions;
  composition?: MaterialComposition[];
  shelfLife?: number;
  shelfLifeUnit?: string;
  storageConditions?: StorageConditions;
  handlingInstructions?: string[];
}

export interface Dimensions {
  length: number;
  width: number;
  height: number;
  unit: string;
}

export interface MaterialComposition {
  materialId: string;
  materialName: string;
  percentage: number;
  source?: string;
  certifications?: string[];
}

export interface StorageConditions {
  minTemperature?: number;
  maxTemperature?: number;
  minHumidity?: number;
  maxHumidity?: number;
  lightSensitive?: boolean;
  specialRequirements?: string[];
}

export interface Measurement {
  parameter: string;
  value: number;
  unit: string;
  minThreshold?: number;
  maxThreshold?: number;
  passed: boolean;
  measuredAt: Date;
  measuredBy: string;
  deviceId?: string;
}

export interface Certification {
  id: string;
  type: string;
  issuer: string;
  issuedAt: Date;
  expiresAt?: Date;
  certificateNumber: string;
  documentId?: string;
  status: 'valid' | 'expired' | 'revoked' | 'pending';
  scope?: string[];
}

export interface DocumentReference {
  id: string;
  type: string;
  name: string;
  url: string;
  hash: string;
  mimeType: string;
  size: number;
  uploadedAt: Date;
  uploadedBy: string;
}

export interface IoTData {
  deviceId: string;
  deviceType: string;
  readings: IoTReading[];
  firmwareVersion?: string;
  lastCalibratedAt?: Date;
}

export interface IoTReading {
  sensorId: string;
  sensorType: string;
  value: number;
  unit: string;
  timestamp: Date;
  quality: 'good' | 'uncertain' | 'bad';
}

export interface EnvironmentalConditions {
  temperature?: TemperatureData;
  humidity?: HumidityData;
  pressure?: PressureData;
  light?: LightData;
  vibration?: VibrationData;
  gps?: GPSData;
}

export interface TemperatureData {
  current: number;
  min: number;
  max: number;
  avg: number;
  unit: 'C' | 'F';
  excursions: TemperatureExcursion[];
}

export interface TemperatureExcursion {
  startTime: Date;
  endTime: Date;
  minTemp: number;
  maxTemp: number;
  durationMinutes: number;
  severity: 'minor' | 'major' | 'critical';
}

export interface HumidityData {
  current: number;
  min: number;
  max: number;
  avg: number;
  excursions: HumidityExcursion[];
}

export interface HumidityExcursion {
  startTime: Date;
  endTime: Date;
  minHumidity: number;
  maxHumidity: number;
  durationMinutes: number;
}

export interface PressureData {
  current: number;
  min: number;
  max: number;
  avg: number;
  unit: string;
}

export interface LightData {
  current: number;
  min: number;
  max: number;
  avg: number;
  unit: string;
  cumulativeExposure: number;
}

export interface VibrationData {
  current: number;
  max: number;
  avg: number;
  unit: string;
  shocks: ShockEvent[];
}

export interface ShockEvent {
  timestamp: Date;
  magnitude: number;
  axis: 'x' | 'y' | 'z' | 'combined';
  duration: number;
}

export interface GPSData {
  latitude: number;
  longitude: number;
  altitude: number;
  accuracy: number;
  speed: number;
  heading: number;
  timestamp: Date;
  geofenceAlerts: GeofenceAlert[];
}

export interface GeofenceAlert {
  geofenceId: string;
  geofenceName: string;
  eventType: 'enter' | 'exit' | 'dwell';
  timestamp: Date;
  durationMinutes?: number;
}

export interface QualityMetrics {
  overallScore: number;
  defectRate: number;
  passRate: number;
  criticalDefects: number;
  majorDefects: number;
  minorDefects: number;
  inspectionResults: InspectionResult[];
}

export interface InspectionResult {
  inspectionId: string;
  inspectionType: string;
  result: 'pass' | 'fail' | 'conditional';
  score: number;
  defects: Defect[];
  inspectedAt: Date;
  inspectedBy: string;
}

export interface Defect {
  code: string;
  description: string;
  severity: 'critical' | 'major' | 'minor';
  location?: string;
  quantity: number;
}

export interface ComplianceData {
  regulations: RegulationCompliance[];
  audits: AuditRecord[];
  permits: PermitRecord[];
  restrictions: RestrictionRecord[];
}

export interface RegulationCompliance {
  regulationId: string;
  regulationName: string;
  jurisdiction: string;
  status: 'compliant' | 'non_compliant' | 'pending' | 'exempt';
  lastAssessedAt: Date;
  nextAssessmentDue: Date;
  evidence: string[];
}

export interface AuditRecord {
  auditId: string;
  auditor: string;
  type: 'internal' | 'external' | 'regulatory';
  result: 'pass' | 'fail' | 'conditional';
  findings: AuditFinding[];
  auditedAt: Date;
  reportUrl?: string;
}

export interface AuditFinding {
  id: string;
  severity: 'critical' | 'major' | 'minor' | 'observation';
  category: string;
  description: string;
  recommendation: string;
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  dueDate?: Date;
}

export interface PermitRecord {
  permitId: string;
  permitType: string;
  issuer: string;
  issuedAt: Date;
  expiresAt: Date;
  status: 'active' | 'expired' | 'revoked' | 'pending_renewal';
  conditions: string[];
}

export interface RestrictionRecord {
  restrictionId: string;
  type: 'import' | 'export' | 'transport' | 'storage' | 'usage' | 'disposal';
  description: string;
  applicableRegions: string[];
  effectiveFrom: Date;
  effectiveTo?: Date;
  authority: string;
}