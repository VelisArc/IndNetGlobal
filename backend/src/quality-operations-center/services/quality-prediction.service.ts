import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { QualityPrediction } from '../entities/quality-prediction.entity';
import { CreatePredictionDto } from '../dto/create-prediction.dto';
import { AuditService } from '../../audit/audit.service';
import { WebhooksService } from '../../webhooks/webhooks.service';
import { requireString, requireNumber } from '../../utils/validation.util';

@Injectable()
export class QualityPredictionService {
  private readonly logger = new Logger(QualityPredictionService.name);

  constructor(
    @InjectRepository(QualityPrediction)
    private readonly predictionRepo: Repository<QualityPrediction>,
    private readonly auditService: AuditService,
    private readonly webhooks: WebhooksService,
  ) {}

  async create(
    organizationId: string,
    user: any,
    dto: CreatePredictionDto,
  ): Promise<QualityPrediction> {
    const sku = requireString(dto.sku, 'sku', { min: 1, max: 120 });
    const itemName = requireString(dto.item_name, 'item_name', { min: 1, max: 300 });
    const supplierName = requireString(dto.supplier_name, 'supplier_name', { min: 1, max: 300 });

    const prediction = this.predictionRepo.create({
      organization_id: organizationId,
      sku,
      item_name: itemName,
      lot_number: dto.lot_number || null,
      supplier_id: dto.supplier_id || null,
      supplier_name: supplierName,
      factors: dto.factors || {},
      model_version: dto.model_version || null,
      expires_at: dto.expires_at || null,
      recommendations: dto.recommendations || '',
    });

    const saved = await this.predictionRepo.save(prediction);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: user.id,
      action: 'quality.prediction_create',
      resource_type: 'quality_prediction',
      resource_id: saved.id,
      metadata: { sku: saved.sku, predicted_defect_rate: saved.predicted_defect_rate },
    });

    await this.webhooks.dispatchEvent(organizationId, 'quality.prediction_created', {
      prediction_id: saved.id,
      sku: saved.sku,
      predictions: saved.predicted_defect_rate,
      confidence: saved.confidence_score,
    });

    return saved;
  }

  async calculatePrediction(
    organizationId: string,
    predictionId: string,
    user: any,
  ): Promise<QualityPrediction> {
    const prediction = await this.predictionRepo.findOne({
      where: { id: predictionId, organization_id: organizationId, prediction_status: 'pending' },
    });

    if (!prediction) {
      throw new NotFoundException('Prediction not found or already processed');
    }

    // Calculate predicted defect rate based on historical data and factors
    const predictedDefectRate = this.calculateDefectRate(prediction);
    const confidenceScore = this.calculateConfidence(prediction);

    prediction.predicted_defect_rate = predictedDefectRate;
    prediction.confidence_score = confidenceScore;
    prediction.prediction_status = 'completed';
    prediction.recommendations = this.generateRecommendations(prediction);

    const saved = await this.predictionRepo.save(prediction);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: user.id,
      action: 'quality.prediction_complete',
      resource_type: 'quality_prediction',
      resource_id: saved.id,
      metadata: {
        predicted_defect_rate: saved.predicted_defect_rate,
        confidence_score: saved.confidence_score,
      },
    });

    await this.webhooks.dispatchEvent(organizationId, 'quality.prediction_completed', {
      prediction_id: saved.id,
      sku: saved.sku,
      predicted_defect_rate: saved.predicted_defect_rate,
      confidence_score: saved.confidence_score,
      recommendations: saved.recommendations,
    });

    return saved;
  }

  private calculateDefectRate(prediction: QualityPrediction): number {
    // Base defect rate calculation based on factors
    let baseRate = 0.01; // 1% baseline

    const factors = prediction.factors as Record<string, any>;

    // Supplier reliability factor
    if (factors.supplier_relationship_score) {
      const relScore = Number(factors.supplier_relationship_score);
      if (relScore < 50) baseRate *= 2.0;
      else if (relScore < 70) baseRate *= 1.5;
      else if (relScore < 90) baseRate *= 1.2;
    }

    // Historical defect rate factor
    if (factors.historical_defect_rate) {
      const histRate = Number(factors.historical_defect_rate);
      baseRate = (baseRate + histRate) / 2;
    }

    // Material factor
    if (factors.material_type === 'suspect') baseRate *= 1.8;
    else if (factors.material_type === 'new') baseRate *= 1.4;
    else if (factors.material_type === 'standard') baseRate *= 1.0;

    // New supplier factor
    if (factors.supplier_tenure_days && Number(factors.supplier_tenure_days) < 180) {
      baseRate *= 1.3;
    }

    // Seasonal factor
    if (factors.seasonal_factor) {
      baseRate *= Number(factors.seasonal_factor);
    }

    return Math.min(0.5, Math.max(0, baseRate)); // Cap at 50%, minimum 0%
  }

  private calculateConfidence(prediction: QualityPrediction): number {
    let confidence = 0.75; // Base confidence

    const factors = prediction.factors as Record<string, any>;

    // More data points = higher confidence
    if (factors.historical_observations) {
      const obs = Number(factors.historical_observations);
      confidence += Math.min(0.2, obs / 100);
    }

    // Active supplier = higher confidence
    if (factors.is_active_supplier === true) {
      confidence += 0.05;
    }

    // Model version = confidence in algorithm
    if (factors.model_version) {
      confidence += 0.05;
    }

    // Recent performance indicator
    if (factors.recent_performance === 'stable') {
      confidence += 0.05;
    } else if (factors.recent_performance === 'degrading') {
      confidence -= 0.1;
    }

    return Math.min(0.98, Math.max(0.5, confidence));
  }

  private generateRecommendations(prediction: QualityPrediction): string {
    const recommendations: string[] = [];
    const defectRate = Number(prediction.predicted_defect_rate || 0);

    if (defectRate > 0.1) {
      recommendations.push('High-risk item: Consider alternative sources or enhanced inspection');
    }
    if (defectRate > 0.05) {
      recommendations.push('Medium risk: Increase sampling frequency for incoming inspection');
    }
    if (defectRate > 0.02) {
      recommendations.push('Low risk: Standard inspection protocol recommended');
    }

    if (prediction.factors && typeof prediction.factors === 'object') {
      const factors = prediction.factors as Record<string, any>;
      
      if (factors.material_type === 'new') {
        recommendations.push('New material type: Require additional certification before full production release');
      }
      
      if (factors.supplier_tenure_days && Number(factors.supplier_tenure_days) < 180) {
        recommendations.push('New supplier: Mandatory first-article inspection and extended trial period');
      }
      
      if (factors.seasonal_factor && Number(factors.seasonal_factor) > 1.2) {
        recommendations.push('Seasonal variation detected: Plan quality hold at beginning/end of season');
      }
    }

    return recommendations.join('. ') + '.';
  }

  async findAll(
    organizationId: string,
    filters: { status?: string; sku?: string; confidence_min?: number } = {},
  ): Promise<QualityPrediction[]> {
    const qb = this.predictionRepo
      .createQueryBuilder('qp')
      .where('qp.organization_id = :orgId', { orgId: organizationId });

    if (filters.status) {
      qb.andWhere('qp.prediction_status = :status', { status: filters.status });
    }
    if (filters.sku) {
      qb.andWhere('qp.sku ILIKE :sku', { sku: `%${filters.sku}%` });
    }
    if (filters.confidence_min) {
      qb.andWhere('qp.confidence_score >= :min', { min: filters.confidence_min });
    }

    return qb.orderBy('qp.created_at', 'DESC').take(50).getMany();
  }

  async findOne(organizationId: string, id: string): Promise<QualityPrediction> {
    const prediction = await this.predictionRepo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!prediction) {
      throw new NotFoundException('Prediction not found');
    }

    return prediction;
  }

  async update(
    organizationId: string,
    user: any,
    id: string,
    dto: Partial<CreatePredictionDto>,
  ): Promise<QualityPrediction> {
    const prediction = await this.predictionRepo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!prediction) {
      throw new NotFoundException('Prediction not found');
    }

    if (dto.sku) prediction.sku = dto.sku;
    if (dto.item_name) prediction.item_name = dto.item_name;
    if (dto.lot_number !== undefined) prediction.lot_number = dto.lot_number;
    if (dto.supplier_id !== undefined) prediction.supplier_id = dto.supplier_id;
    if (dto.supplier_name) prediction.supplier_name = dto.supplier_name;
    if (dto.factors) prediction.factors = dto.factors;
    if (dto.model_version !== undefined) prediction.model_version = dto.model_version;
    if (dto.recommendations) prediction.recommendations = dto.recommendations;

    const saved = await this.predictionRepo.save(prediction);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: user.id,
      action: 'quality.prediction_update',
      resource_type: 'quality_prediction',
      resource_id: saved.id,
    });

    return saved;
  }

  async delete(organizationId: string, id: string): Promise<void> {
    const prediction = await this.predictionRepo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!prediction) {
      throw new NotFoundException('Prediction not found');
    }

    await this.predictionRepo.remove(prediction);

    await this.auditService.log({
      organization_id: organizationId,
      action: 'quality.prediction_delete',
      resource_type: 'quality_prediction',
      resource_id: id,
    });
  }
}