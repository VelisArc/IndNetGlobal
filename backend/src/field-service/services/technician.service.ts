import {
  Injectable,
  Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  Repository,
  In,
  Between,
} from 'typeorm';

import { EventEmitter2 } from '@nestjs/event-emitter';
import { Technician } from '../entities/technician.entity';
import { TechnicianSkill } from '../entities/technician-skill.entity';
import { WorkOrder } from '../entities/work-order.entity';
import { WorkOrderTask, WorkOrderTaskStatus } from '../entities/work-order-task.entity';
import { Dispatch } from '../entities/dispatch.entity';
import { Schedule } from '../entities/schedule.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { TechnicianStatus, TechnicianEmploymentType } from '../entities/technician.entity';
import { SkillLevel, SkillCategory } from '../entities/technician-skill.entity';
import { DispatchStatus } from '../entities/dispatch.entity';
import { WorkOrderStatus } from '../entities/work-order.entity';

export interface TechnicianPerformanceFilters {
  technicianId?: string;
  dateRange?: { start: Date; end: Date };
  metrics?: Array<'jobs_completed' | 'avg_completion_time' | 'first_time_fix_rate' | 'customer_satisfaction' | 'safety_incidents' | 'on_time_arrival' | 'utilization'>;
}

export interface SkillGapAnalysis {
  technicianId: string;
  technicianName: string;
  currentSkills: Array<{ skill: string; level: SkillLevel; category: SkillCategory }>;
  requiredSkills: Array<{ skill: string; level: SkillLevel; category: SkillCategory; priority: number }>;
  gaps: Array<{ skill: string; currentLevel: SkillLevel; requiredLevel: SkillLevel; gap: number; priority: number }>;
  recommendations: Array<{ skill: string; action: 'training' | 'certification' | 'mentoring' | 'experience'; estimatedTimeWeeks: number; cost?: number }>;
}

export interface WorkloadForecast {
  technicianId: string;
  period: { start: Date; end: Date };
  scheduledHours: number;
  availableHours: number;
  utilizationPercentage: number;
  predictedOvertime: boolean;
  conflicts: Array<{ date: Date; conflictType: 'overbooked' | 'skill_mismatch' | 'location_conflict' }>;
}

export interface CertificationTracker {
  technicianId: string;
  certifications: Array<{
    name: string;
    authority: string;
    number: string;
    issuedDate: Date;
    expiryDate: Date;
    daysUntilExpiry: number;
    status: 'valid' | 'expiring_soon' | 'expired';
    renewalRequired: boolean;
  }>;
  licenses: Array<{
    type: string;
    number: string;
    authority: string;
    expiryDate: Date;
    daysUntilExpiry: number;
    status: 'valid' | 'expiring_soon' | 'expired';
  }>;
  insurances: Array<{
    type: string;
    provider: string;
    policyNumber: string;
    expiryDate: Date;
    daysUntilExpiry: number;
    status: 'valid' | 'expiring_soon' | 'expired';
  }>;
  alerts: Array<{
    type: 'certification' | 'license' | 'insurance';
    item: string;
    daysUntilExpiry: number;
    severity: 'info' | 'warning' | 'critical';
  }>;
}

@Injectable()
export class TechnicianService {
  private readonly logger = new Logger(TechnicianService.name);

  constructor(
    @InjectRepository(Technician)
    private readonly technicianRepo: Repository<Technician>,
    @InjectRepository(TechnicianSkill)
    private readonly skillRepo: Repository<TechnicianSkill>,
    @InjectRepository(WorkOrder)
    private readonly workOrderRepo: Repository<WorkOrder>,
    @InjectRepository(WorkOrderTask)
    private readonly workOrderTaskRepo: Repository<WorkOrderTask>,
    @InjectRepository(Dispatch)
    private readonly dispatchRepo: Repository<Dispatch>,
    @InjectRepository(Schedule)
    private readonly scheduleRepo: Repository<Schedule>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ==================== Performance Analytics ====================

  async getTechnicianPerformance(
    organizationId: string,
    filters: TechnicianPerformanceFilters = {},
  ): Promise<Array<{
    technicianId: string;
    technicianName: string;
    employeeId: string;
    metrics: {
      jobs_completed: number;
      avg_completion_time_minutes: number;
      first_time_fix_rate: number;
      customer_satisfaction_score: number;
      safety_incidents: number;
      on_time_arrival_rate: number;
      utilization_rate: number;
      revenue_generated: number;
      cost_per_job: number;
    };
    trend: Array<{ date: Date; jobs: number; utilization: number; satisfaction: number }>;
    ranking: number;
  }>> {
    const technicians = await this.technicianRepo.find({
      where: {
        organization_id: organizationId,
        ...(filters.technicianId ? { id: filters.technicianId } : {}),
        status: TechnicianStatus.ACTIVE,
      },
      relations: ['user', 'skills'],
    });

    const results = [];
    const dateRange = filters.dateRange || { start: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000), end: new Date() };

    for (const tech of technicians) {
      // Get completed work orders in period
      const dispatches = await this.dispatchRepo.find({
        where: {
          technician_id: tech.id,
          status: DispatchStatus.COMPLETED,
          completed_at: Between(dateRange.start, dateRange.end),
        },
        relations: ['work_order'],
      });

      const workOrderIds = dispatches.map(d => d.work_order_id);
      const workOrders = await this.workOrderRepo.findBy({ id: In(workOrderIds) });

      // Calculate metrics
      const jobsCompleted = dispatches.length;
      const totalTime = dispatches.reduce((sum, d) => {
        if (d.started_at && d.completed_at) {
          return sum + (d.completed_at.getTime() - d.started_at.getTime()) / (1000 * 60);
        }
        return sum;
      }, 0);
      const avgCompletionTime = jobsCompleted > 0 ? totalTime / jobsCompleted : 0;

      // First time fix rate
      let firstTimeFix = 0;
      for (const wo of workOrders) {
        const tasks = await this.workOrderTaskRepo.findBy({ work_order_id: wo.id });
        const failedTasks = tasks.filter(t => t.status === WorkOrderTaskStatus.FAILED).length;
        if (failedTasks === 0) firstTimeFix++;
      }
      const firstTimeFixRate = jobsCompleted > 0 ? (firstTimeFix / jobsCompleted) * 100 : 0;

      // Customer satisfaction (would come from feedback system)
      const customerSatisfactionScore = tech.performance_metrics?.customer_satisfaction_score || 0;

      // Safety incidents
      const safetyIncidents = tech.performance_metrics?.safety_incidents || 0;

      // On-time arrival
      let onTimeArrivals = 0;
      let totalArrivals = 0;
      for (const d of dispatches) {
        if (d.scheduled_at && d.on_site_at) {
          totalArrivals++;
          if (d.on_site_at <= d.scheduled_at) onTimeArrivals++;
        }
      }
      const onTimeArrivalRate = totalArrivals > 0 ? (onTimeArrivals / totalArrivals) * 100 : 0;

      // Utilization
      const utilizationRate = tech.performance_metrics?.utilization_rate || 0;

      // Revenue (simplified)
      const revenueGenerated = workOrders.reduce((sum, wo) => sum + (wo.actual_cost || wo.estimated_cost || 0), 0);
      const costPerJob = jobsCompleted > 0 ? revenueGenerated / jobsCompleted : 0;

      // Generate trend data (weekly buckets)
      const trend = this.generateTrendData(dispatches, dateRange);

      results.push({
        technicianId: tech.id,
        technicianName: tech.user
          ? `${tech.user.first_name} ${tech.user.last_name}`.trim()
          : tech.employee_id,
        employeeId: tech.employee_id,
        metrics: {
          jobs_completed: jobsCompleted,
          avg_completion_time_minutes: Math.round(avgCompletionTime),
          first_time_fix_rate: Math.round(firstTimeFixRate * 100) / 100,
          customer_satisfaction_score: Math.round(customerSatisfactionScore * 100) / 100,
          safety_incidents: safetyIncidents,
          on_time_arrival_rate: Math.round(onTimeArrivalRate * 100) / 100,
          utilization_rate: Math.round(utilizationRate * 100) / 100,
          revenue_generated: Math.round(revenueGenerated * 100) / 100,
          cost_per_job: Math.round(costPerJob * 100) / 100,
        },
        trend,
        ranking: 0, // Will be calculated after sorting
      });
    }

    // Sort by composite score and assign rankings
    results.sort((a, b) => {
      const scoreA = this.calculateCompositeScore(a.metrics);
      const scoreB = this.calculateCompositeScore(b.metrics);
      return scoreB - scoreA;
    });

    results.forEach((r, i) => { r.ranking = i + 1; });

    return results;
  }

  private calculateCompositeScore(metrics: any): number {
    return (
      metrics.jobs_completed * 0.2 +
      metrics.first_time_fix_rate * 0.25 +
      metrics.customer_satisfaction_score * 10 * 0.2 +
      metrics.on_time_arrival_rate * 0.15 +
      metrics.utilization_rate * 0.1 +
      (100 - metrics.safety_incidents * 10) * 0.1
    );
  }

  private generateTrendData(dispatches: Dispatch[], dateRange: { start: Date; end: Date }): Array<{ date: Date; jobs: number; utilization: number; satisfaction: number }> {
    const weeklyData = new Map<string, { jobs: number; hours: number; satisfaction: number }>();
    const weeks = Math.ceil((dateRange.end.getTime() - dateRange.start.getTime()) / (7 * 24 * 60 * 60 * 1000));

    for (let i = 0; i < weeks; i++) {
      const weekStart = new Date(dateRange.start.getTime() + i * 7 * 24 * 60 * 60 * 1000);
      const key = weekStart.toISOString().split('T')[0];
      weeklyData.set(key, { jobs: 0, hours: 0, satisfaction: 0 });
    }

    for (const d of dispatches) {
      if (d.completed_at && d.started_at) {
        const weekKey = new Date(d.completed_at.getTime() - d.completed_at.getDay() * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
        const data = weeklyData.get(weekKey);
        if (data) {
          data.jobs++;
          data.hours += (d.completed_at.getTime() - d.started_at.getTime()) / (1000 * 60 * 60);
        }
      }
    }

    return Array.from(weeklyData.entries())
      .map(([date, data]) => ({
        date: new Date(date),
        jobs: data.jobs,
        utilization: data.hours / 40, // Assuming 40h work week
        satisfaction: 4.5, // Placeholder
      }))
      .sort((a, b) => a.date.getTime() - b.date.getTime());
  }

  // ==================== Skill Gap Analysis ====================

  async analyzeSkillGaps(organizationId: string, technicianId?: string): Promise<SkillGapAnalysis[]> {
    const technicians = await this.technicianRepo.find({
      where: {
        organization_id: organizationId,
        ...(technicianId ? { id: technicianId } : {}),
        status: TechnicianStatus.ACTIVE,
      },
      relations: ['skills', 'user'],
    });

    const analyses: SkillGapAnalysis[] = [];

    for (const tech of technicians) {
      // Get work orders handled by technician to determine required skills
      const dispatches = await this.dispatchRepo.find({
        where: { technician_id: tech.id, status: DispatchStatus.COMPLETED },
        take: 50,
      });

      const workOrderIds = dispatches.map(d => d.work_order_id);
      const workOrders = await this.workOrderRepo.findBy({ id: In(workOrderIds) });

      // Extract required skills from work orders
      const requiredSkillsMap = new Map<string, { count: number; maxLevel: SkillLevel; category: SkillCategory }>();
      for (const wo of workOrders) {
        if (wo.required_skills) {
          for (const skill of wo.required_skills) {
            const existing = requiredSkillsMap.get(skill);
            if (!existing || this.skillLevelToNumber(existing.maxLevel) < this.skillLevelToNumber(SkillLevel.ADVANCED)) {
              requiredSkillsMap.set(skill, {
                count: (existing?.count || 0) + 1,
                maxLevel: SkillLevel.ADVANCED, // Would determine from work order complexity
                category: this.categorizeSkill(skill),
              });
            }
          }
        }
      }

      const requiredSkills = Array.from(requiredSkillsMap.entries())
        .map(([skill, data]) => ({
          skill,
          level: data.maxLevel,
          category: data.category,
          priority: data.count,
        }))
        .sort((a, b) => b.priority - a.priority);

      // Current skills
      const currentSkills = tech.skills?.map(s => ({
        skill: s.skill_name,
        level: s.level,
        category: s.category,
      })) || [];

      // Identify gaps
      const gaps: SkillGapAnalysis['gaps'] = [];
      for (const req of requiredSkills) {
        const current = currentSkills.find(cs => cs.skill.toLowerCase() === req.skill.toLowerCase());
        const currentLevel = current ? this.skillLevelToNumber(current.level) : 0;
        const requiredLevel = this.skillLevelToNumber(req.level);
        const gap = requiredLevel - currentLevel;

        if (gap > 0) {
          gaps.push({
            skill: req.skill,
            currentLevel: current?.level || SkillLevel.BEGINNER,
            requiredLevel: req.level,
            gap,
            priority: req.priority,
          });
        }
      }

      // Generate recommendations
      const recommendations: SkillGapAnalysis['recommendations'] = gaps.map(g => {
        const action: SkillGapAnalysis['recommendations'][number]['action'] =
          g.gap >= 3 ? 'training' : g.gap >= 2 ? 'certification' : 'mentoring';
        const estimatedTime = g.gap >= 3 ? 8 : g.gap >= 2 ? 4 : 2;
        return {
          skill: g.skill,
          action,
          estimatedTimeWeeks: estimatedTime,
          cost: action === 'training' ? 2000 : action === 'certification' ? 500 : 100,
        };
      });

      analyses.push({
        technicianId: tech.id,
        technicianName: tech.user
          ? `${tech.user.first_name} ${tech.user.last_name}`.trim()
          : tech.employee_id,
        currentSkills,
        requiredSkills,
        gaps: gaps.sort((a, b) => b.priority - a.priority || b.gap - a.gap),
        recommendations,
      });
    }

    return analyses;
  }

  private skillLevelToNumber(level: SkillLevel): number {
    const levels = { beginner: 1, intermediate: 2, advanced: 3, expert: 4, master: 5 };
    return levels[level] || 1;
  }

  private categorizeSkill(skill: string): SkillCategory {
    const skillLower = skill.toLowerCase();
    if (skillLower.includes('electrical') || skillLower.includes('wiring') || skillLower.includes('circuit')) return SkillCategory.ELECTRICAL;
    if (skillLower.includes('mechanical') || skillLower.includes('hydraulic') || skillLower.includes('pneumatic')) return SkillCategory.MECHANICAL;
    if (skillLower.includes('hvac') || skillLower.includes('heating') || skillLower.includes('cooling') || skillLower.includes('refrigeration')) return SkillCategory.HVAC;
    if (skillLower.includes('plumbing') || skillLower.includes('pipe') || skillLower.includes('water')) return SkillCategory.PLUMBING;
    if (skillLower.includes('network') || skillLower.includes('wifi') || skillLower.includes('ethernet') || skillLower.includes('fiber')) return SkillCategory.NETWORKING;
    if (skillLower.includes('software') || skillLower.includes('programming') || skillLower.includes('code') || skillLower.includes('script')) return SkillCategory.SOFTWARE;
    if (skillLower.includes('instrument') || skillLower.includes('calibrat') || skillLower.includes('sensor')) return SkillCategory.INSTRUMENTATION;
    if (skillLower.includes('safety') || skillLower.includes('hazard') || skillLower.includes('osha') || skillLower.includes('pPE')) return SkillCategory.SAFETY;
    if (skillLower.includes('customer') || skillLower.includes('service') || skillLower.includes('communicat')) return SkillCategory.CUSTOMER_SERVICE;
    if (skillLower.includes('manage') || skillLower.includes('lead') || skillLower.includes('supervis')) return SkillCategory.MANAGEMENT;
    return SkillCategory.CUSTOM;
  }

  // ==================== Workload Forecast ====================

  async forecastWorkload(organizationId: string, period: { start: Date; end: Date }): Promise<WorkloadForecast[]> {
    const technicians = await this.technicianRepo.find({
      where: { organization_id: organizationId, status: TechnicianStatus.ACTIVE },
      relations: ['skills'],
    });

    const forecasts: WorkloadForecast[] = [];

    for (const tech of technicians) {
      // Get scheduled work orders
      const dispatches = await this.dispatchRepo.find({
        where: {
          technician_id: tech.id,
          status: In([DispatchStatus.ASSIGNED, DispatchStatus.ACKNOWLEDGED, DispatchStatus.EN_ROUTE, DispatchStatus.ON_SITE, DispatchStatus.IN_PROGRESS]),
          scheduled_at: Between(period.start, period.end),
        },
        relations: ['work_order'],
      });

      const scheduledHours = dispatches.reduce((sum, d) => sum + (d.work_order?.estimated_duration_hours || 1), 0);

      // Get scheduled shifts
      const schedules = await this.scheduleRepo.find({
        where: {
          technician_id: tech.id,
          date: Between(period.start, period.end),
          status: In(['published', 'in_progress']),
        },
      });

      const shiftHours = schedules.reduce((sum, s) => sum + s.total_scheduled_hours, 0);

      const totalScheduledHours = Math.max(scheduledHours, shiftHours);
      const daysInPeriod = Math.ceil((period.end.getTime() - period.start.getTime()) / (24 * 60 * 60 * 1000));
      const availableHours = (tech.working_hours?.max_hours_per_day || 8) * daysInPeriod * 0.8; // 80% available

      const utilizationPercentage = availableHours > 0 ? (totalScheduledHours / availableHours) * 100 : 0;
      const predictedOvertime = totalScheduledHours > availableHours;

      // Detect conflicts
      const conflicts: WorkloadForecast['conflicts'] = [];
      if (predictedOvertime) {
        conflicts.push({
          date: new Date(),
          conflictType: 'overbooked',
        });
      }

      // Check for skill mismatches
      for (const d of dispatches) {
        if (d.work_order?.required_skills?.length && tech.skills?.length) {
          const techSkills = tech.skills.map(s => s.skill_name.toLowerCase());
          const missingSkills = d.work_order.required_skills.filter(rs => !techSkills.some(ts => ts.includes(rs.toLowerCase())));
          if (missingSkills.length > 0) {
            conflicts.push({
              date: d.scheduled_at || period.start,
              conflictType: 'skill_mismatch',
            });
          }
        }
      }

      forecasts.push({
        technicianId: tech.id,
        period,
        scheduledHours: Math.round(totalScheduledHours * 100) / 100,
        availableHours: Math.round(availableHours * 100) / 100,
        utilizationPercentage: Math.round(utilizationPercentage * 100) / 100,
        predictedOvertime,
        conflicts,
      });
    }

    return forecasts.sort((a, b) => b.utilizationPercentage - a.utilizationPercentage);
  }

  // ==================== Certification Tracker ====================

  async getCertificationTracker(organizationId: string): Promise<CertificationTracker[]> {
    const technicians = await this.technicianRepo.find({
      where: { organization_id: organizationId, status: TechnicianStatus.ACTIVE },
    });

    const trackers: CertificationTracker[] = [];
    const now = new Date();
    const warningThreshold = 30; // days
    const criticalThreshold = 7; // days

    for (const tech of technicians) {
      const certAlerts: CertificationTracker['alerts'] = [];

      // Process certifications
      const certifications = (tech.certifications || []).map(cert => {
        const daysUntilExpiry = cert.expiry_date ? Math.ceil((new Date(cert.expiry_date).getTime() - now.getTime()) / (24 * 60 * 60 * 1000)) : -1;
        let status: 'valid' | 'expiring_soon' | 'expired' = 'valid';
        if (daysUntilExpiry < 0) status = 'expired';
        else if (daysUntilExpiry <= criticalThreshold) status = 'expired';
        else if (daysUntilExpiry <= warningThreshold) status = 'expiring_soon';

        if (status === 'expiring_soon') {
          certAlerts.push({ type: 'certification', item: cert.name, daysUntilExpiry, severity: daysUntilExpiry <= criticalThreshold ? 'critical' : 'warning' });
        } else if (status === 'expired') {
          certAlerts.push({ type: 'certification', item: cert.name, daysUntilExpiry, severity: 'critical' });
        }

        return {
          name: cert.name,
          authority: cert.issuing_body,
          number: cert.certificate_number,
          issuedDate: cert.issued_date,
          expiryDate: cert.expiry_date,
          daysUntilExpiry,
          status,
          renewalRequired: status !== 'valid',
        };
      });

      // Process licenses
      const licenses = (tech.licenses || []).map(lic => {
        const daysUntilExpiry = lic.expiry_date ? Math.ceil((new Date(lic.expiry_date).getTime() - now.getTime()) / (24 * 60 * 60 * 1000)) : -1;
        let status: 'valid' | 'expiring_soon' | 'expired' = 'valid';
        if (daysUntilExpiry < 0) status = 'expired';
        else if (daysUntilExpiry <= criticalThreshold) status = 'expired';
        else if (daysUntilExpiry <= warningThreshold) status = 'expiring_soon';

        if (status !== 'valid') {
          certAlerts.push({ type: 'license', item: lic.type, daysUntilExpiry, severity: status === 'expired' ? 'critical' : 'warning' });
        }

        return {
          type: lic.type,
          number: lic.number,
          authority: lic.issuing_authority,
          expiryDate: lic.expiry_date,
          daysUntilExpiry,
          status,
        };
      });

      // Process insurances
      const insurances = (tech.insurances || []).map(ins => {
        const daysUntilExpiry = ins.expiry_date ? Math.ceil((new Date(ins.expiry_date).getTime() - now.getTime()) / (24 * 60 * 60 * 1000)) : -1;
        let status: 'valid' | 'expiring_soon' | 'expired' = 'valid';
        if (daysUntilExpiry < 0) status = 'expired';
        else if (daysUntilExpiry <= criticalThreshold) status = 'expired';
        else if (daysUntilExpiry <= warningThreshold) status = 'expiring_soon';

        if (status !== 'valid') {
          certAlerts.push({ type: 'insurance', item: ins.type, daysUntilExpiry, severity: status === 'expired' ? 'critical' : 'warning' });
        }

        return {
          type: ins.type,
          provider: ins.provider,
          policyNumber: ins.policy_number,
          expiryDate: ins.expiry_date,
          daysUntilExpiry,
          status,
        };
      });

      trackers.push({
        technicianId: tech.id,
        certifications,
        licenses,
        insurances,
        alerts: certAlerts,
      });
    }

    return trackers.sort((a, b) => {
      const aCritical = a.alerts.filter(x => x.severity === 'critical').length;
      const bCritical = b.alerts.filter(x => x.severity === 'critical').length;
      return bCritical - aCritical;
    });
  }

  // ==================== Availability Management ====================

  async setTechnicianAvailability(
    organizationId: string,
    technicianId: string,
    availability: Partial<Technician['availability']>,
  ): Promise<Technician> {
    const technician = await this.technicianRepo.findOneBy({ id: technicianId, organization_id: organizationId });
    if (!technician) throw new Error('Technician not found');

    technician.availability = {
      ...technician.availability,
      ...availability,
      last_updated: new Date(),
    };

    const saved = await this.technicianRepo.save(technician);
    this.eventEmitter.emit('field-service.technician.availability_updated', { technician: saved });
    return saved;
  }

  async getAvailableTechnicians(
    organizationId: string,
    date: Date,
    requiredSkills?: string[],
    location?: { latitude: number; longitude: number; radiusKm?: number },
  ): Promise<Technician[]> {
    const technicians = await this.technicianRepo.find({
      where: {
        organization_id: organizationId,
        status: TechnicianStatus.ACTIVE,
        availability: { status: 'available' }, // This would need custom query
      },
      relations: ['skills'],
    });

    // Filter by availability status
    let available = technicians.filter(t => t.availability?.status === 'available');

    // Filter by skills
    if (requiredSkills?.length) {
      available = available.filter(t =>
        t.skills?.some(s => requiredSkills.some(rs => s.skill_name.toLowerCase().includes(rs.toLowerCase())))
      );
    }

    // Filter by location
    if (location) {
      available = available.filter(t => {
        if (!t.address?.latitude || !t.address?.longitude) return false;
        if (!t.service_area) return true; // No restriction

        // Check service area
        if (t.service_area.type === 'radius') {
          const R = 6371;
          const lat1 = t.service_area.center_latitude! * Math.PI / 180;
          const lat2 = location.latitude * Math.PI / 180;
          const dLat = (location.latitude - t.service_area.center_latitude!) * Math.PI / 180;
          const dLon = (location.longitude - t.service_area.center_longitude!) * Math.PI / 180;
          const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
          const distance = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
          return distance <= (t.service_area.radius_km || location.radiusKm || 50);
        }
        return true;
      });
    }

    return available;
  }
}
