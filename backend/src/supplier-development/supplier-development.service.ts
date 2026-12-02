import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  SupplierDevActionPlan,
  SupplierDevAssessment,
  SupplierDevEnrollment,
  SupplierDevProgram,
  SupplierDevTraining,
  SupplierDevTrainingAttendance,
} from './entities/supplier-development.entity';

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const round2 = (n: number) => Math.round(n * 100) / 100;
const todayIso = () => new Date().toISOString().slice(0, 10);

@Injectable()
export class SupplierDevelopmentService {
  private readonly logger = new Logger(SupplierDevelopmentService.name);

  constructor(
    @InjectRepository(SupplierDevProgram)
    private readonly programRepo: Repository<SupplierDevProgram>,
    @InjectRepository(SupplierDevEnrollment)
    private readonly enrollmentRepo: Repository<SupplierDevEnrollment>,
    @InjectRepository(SupplierDevAssessment)
    private readonly assessmentRepo: Repository<SupplierDevAssessment>,
    @InjectRepository(SupplierDevActionPlan)
    private readonly actionRepo: Repository<SupplierDevActionPlan>,
    @InjectRepository(SupplierDevTraining)
    private readonly trainingRepo: Repository<SupplierDevTraining>,
    @InjectRepository(SupplierDevTrainingAttendance)
    private readonly attendanceRepo: Repository<SupplierDevTrainingAttendance>,
  ) {}

  // ── Programs ────────────────────────────────────────────────────────────────

  async createProgram(orgId: string, userId: string, dto: any): Promise<SupplierDevProgram> {
    if (!dto?.program_name?.trim()) throw new BadRequestException('program_name is required');
    const program = this.programRepo.create({
      organization_id: orgId,
      program_name: String(dto.program_name).trim().slice(0, 300),
      description: dto.description ? String(dto.description).trim() : null,
      status: dto.status ?? 'active',
      start_date: dto.start_date ?? null,
      end_date: dto.end_date ?? null,
      goals: Array.isArray(dto.goals) ? dto.goals : [],
      budget_allocated: dto.budget_allocated ?? null,
      currency: dto.currency ?? 'INR',
      created_by: userId,
    });
    return this.programRepo.save(program);
  }

  async listPrograms(orgId: string, query: { status?: string; page?: number; limit?: number }) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const qb = this.programRepo
      .createQueryBuilder('p')
      .where('p.organization_id = :orgId', { orgId })
      .orderBy('p.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);
    if (query.status) qb.andWhere('p.status = :status', { status: query.status });
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  async getProgram(orgId: string, program_id: string) {
    const program = await this.programRepo.findOne({ where: { id: program_id, organization_id: orgId } });
    if (!program) throw new NotFoundException('Program not found');
    const enrollmentCount = await this.enrollmentRepo.count({ where: { program_id: program_id } });
    const enrollments = await this.enrollmentRepo.find({ where: { program_id: program_id } });
    const avgImprovement = enrollments.length
      ? round2(enrollments.reduce((s, e) => s + num(e.improvement_pct), 0) / enrollments.length)
      : 0;
    return { ...program, enrollment_count: enrollmentCount, avg_improvement_pct: avgImprovement };
  }

  // ── Enrollments ─────────────────────────────────────────────────────────────

  async enrollSupplier(
    orgId: string,
    programId: string,
    userId: string,
    dto: {
      supplier_id: string;
      supplierName: string;
      expectedGraduation?: string;
      mentorId?: string;
      baselineScore?: number;
    },
  ): Promise<SupplierDevEnrollment> {
    const program = await this.programRepo.findOne({ where: { id: programId, organization_id: orgId } });
    if (!program) throw new NotFoundException('Program not found');
    if (!dto.supplier_id?.trim()) throw new BadRequestException('supplierId is required');
    if (!dto.supplierName?.trim()) throw new BadRequestException('supplierName is required');

    const existing = await this.enrollmentRepo.findOne({
      where: { program_id: programId, supplier_id: dto.supplier_id.trim() },
    });
    if (existing) throw new ConflictException('Supplier already enrolled in this program');

    const enrollment = this.enrollmentRepo.create({
      program_id: programId,
      supplier_id: dto.supplier_id.trim().slice(0, 100),
      supplier_name: dto.supplierName.trim().slice(0, 300),
      enrollment_status: 'enrolled',
      enrollment_date: todayIso(),
      expected_graduation: dto.expectedGraduation ?? null,
      assigned_mentor_id: dto.mentorId ?? null,
      baseline_score: dto.baselineScore != null ? String(round2(dto.baselineScore)) : null,
      current_score: dto.baselineScore != null ? String(round2(dto.baselineScore)) : null,
      improvement_pct: '0',
    });
    return this.enrollmentRepo.save(enrollment);
  }

  async listEnrollments(
    orgId: string,
    programId: string,
    query: { status?: string; page?: number; limit?: number },
  ) {
    const program = await this.programRepo.findOne({ where: { id: programId, organization_id: orgId } });
    if (!program) throw new NotFoundException('Program not found');
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const qb = this.enrollmentRepo
      .createQueryBuilder('e')
      .where('e.program_id = :programId', { programId })
      .orderBy('e.enrollment_date', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);
    if (query.status) qb.andWhere('e.enrollment_status = :status', { status: query.status });
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  private async getEnrollmentScoped(orgId: string, enrollment_id: string): Promise<SupplierDevEnrollment> {
    const enrollment = await this.enrollmentRepo.findOne({ where: { id: enrollment_id } });
    if (!enrollment) throw new NotFoundException('Enrollment not found');
    const program = await this.programRepo.findOne({
      where: { id: enrollment.program_id, organization_id: orgId },
    });
    if (!program) throw new NotFoundException('Enrollment not found');
    return enrollment;
  }

  // ── Assessments ─────────────────────────────────────────────────────────────

  async createAssessment(orgId: string, enrollment_id: string, userId: string, dto: any) {
    const enrollment = await this.getEnrollmentScoped(orgId, enrollment_id);
    if (!dto?.assessment_type) throw new BadRequestException('assessment_type is required');
    if (!dto?.assessment_date) throw new BadRequestException('assessment_date is required');

    const dimensions: Array<{ dimension: string; score: number; max_score: number; remarks?: string }> =
      Array.isArray(dto.dimensions) ? dto.dimensions : [];
    const totalScore = dimensions.reduce((s, d) => s + num(d.score), 0);
    const maxPossible = dimensions.reduce((s, d) => s + num(d.max_score), 0);
    const pctScore = maxPossible > 0 ? round2((totalScore / maxPossible) * 100) : 0;

    const assessment = this.assessmentRepo.create({
      enrollment_id: enrollment_id,
      assessment_type: dto.assessment_type,
      assessment_date: dto.assessment_date,
      assessor_id: userId,
      dimensions,
      total_score: String(round2(totalScore)),
      max_possible: String(round2(maxPossible)),
      pct_score: String(pctScore),
      recommendations: dto.recommendations ?? null,
      next_assessment_date: dto.next_assessment_date ?? null,
    });
    const saved = await this.assessmentRepo.save(assessment);

    // Update enrollment current_score and improvement_pct
    const prevCurrent = num(enrollment.current_score);
    const baseline = num(enrollment.baseline_score);
    enrollment.current_score = String(round2(pctScore));
    enrollment.improvement_pct =
      baseline > 0 ? String(round2(((pctScore - baseline) / baseline) * 100)) : '0';
    await this.enrollmentRepo.save(enrollment);

    return saved;
  }

  async listAssessments(orgId: string, enrollment_id: string) {
    await this.getEnrollmentScoped(orgId, enrollment_id);
    return this.assessmentRepo.find({
      where: { enrollment_id: enrollment_id },
      order: { assessment_date: 'DESC' },
    });
  }

  // ── Action Plans ─────────────────────────────────────────────────────────────

  async createActionPlan(orgId: string, enrollment_id: string, userId: string, dto: any) {
    await this.getEnrollmentScoped(orgId, enrollment_id);
    if (!dto?.action_title?.trim()) throw new BadRequestException('action_title is required');
    const action = this.actionRepo.create({
      enrollment_id: enrollment_id,
      action_title: String(dto.action_title).trim().slice(0, 300),
      action_description: dto.action_description ?? null,
      priority: dto.priority ?? 'medium',
      due_date: dto.due_date ?? null,
      status: 'open',
      owner_name: dto.owner_name ? String(dto.owner_name).slice(0, 200) : null,
      created_by: userId,
    });
    return this.actionRepo.save(action);
  }

  async updateActionPlan(orgId: string, actionId: string, userId: string, dto: { status: string; completionNotes?: string }) {
    const action = await this.actionRepo.findOne({ where: { id: actionId } });
    if (!action) throw new NotFoundException('Action plan not found');
    await this.getEnrollmentScoped(orgId, action.enrollment_id);

    const validStatuses = ['open', 'in_progress', 'completed', 'overdue', 'cancelled'];
    if (!validStatuses.includes(dto.status)) {
      throw new BadRequestException(`status must be one of: ${validStatuses.join(', ')}`);
    }

    action.status = dto.status as any;
    if (dto.completionNotes) action.completion_notes = dto.completionNotes;
    if (dto.status === 'completed') action.completed_at = new Date();

    // Auto-mark overdue if due_date past and not done
    if (
      action.due_date &&
      new Date(action.due_date) < new Date() &&
      !['completed', 'cancelled'].includes(action.status)
    ) {
      action.status = 'overdue';
    }

    return this.actionRepo.save(action);
  }

  async listActionPlans(orgId: string, enrollment_id: string, query: { status?: string }) {
    await this.getEnrollmentScoped(orgId, enrollment_id);
    const qb = this.actionRepo
      .createQueryBuilder('a')
      .where('a.enrollment_id = :enrollment_id', { enrollment_id })
      .orderBy('a.due_date', 'ASC');
    if (query.status) qb.andWhere('a.status = :status', { status: query.status });
    return qb.getMany();
  }

  // ── Trainings ────────────────────────────────────────────────────────────────

  async addTraining(orgId: string, program_id: string, userId: string, dto: any) {
    const program = await this.programRepo.findOne({ where: { id: program_id, organization_id: orgId } });
    if (!program) throw new NotFoundException('Program not found');
    if (!dto?.training_title?.trim()) throw new BadRequestException('training_title is required');
    if (!dto?.training_type) throw new BadRequestException('training_type is required');
    const training = this.trainingRepo.create({
      program_id: program_id,
      training_title: String(dto.training_title).trim().slice(0, 300),
      training_type: dto.training_type,
      delivery_date: dto.delivery_date ?? null,
      duration_hours: dto.duration_hours != null ? String(dto.duration_hours) : null,
      trainer_name: dto.trainer_name ? String(dto.trainer_name).slice(0, 200) : null,
      materials_url: dto.materials_url ?? null,
      max_participants: dto.max_participants ?? null,
      created_by: userId,
    });
    return this.trainingRepo.save(training);
  }

  async listTrainings(orgId: string, program_id: string) {
    const program = await this.programRepo.findOne({ where: { id: program_id, organization_id: orgId } });
    if (!program) throw new NotFoundException('Program not found');
    return this.trainingRepo.find({ where: { program_id: program_id }, order: { delivery_date: 'ASC' } });
  }

  // ── Attendance ────────────────────────────────────────────────────────────────

  async registerAttendance(orgId: string, training_id: string, enrollment_id: string, userId: string) {
    const training = await this.trainingRepo.findOne({ where: { id: training_id } });
    if (!training) throw new NotFoundException('Training not found');
    const program = await this.programRepo.findOne({ where: { id: training.program_id, organization_id: orgId } });
    if (!program) throw new NotFoundException('Training not found');
    await this.getEnrollmentScoped(orgId, enrollment_id);

    const existing = await this.attendanceRepo.findOne({ where: { training_id: training_id, enrollment_id: enrollment_id } });
    if (existing) throw new ConflictException('Already registered for this training');

    const attendance = this.attendanceRepo.create({
      training_id: training_id,
      enrollment_id: enrollment_id,
      attendance_status: 'registered',
    });
    return this.attendanceRepo.save(attendance);
  }

  async recordAttendanceResult(
    orgId: string,
    attendanceId: string,
    userId: string,
    dto: { status: string; score?: number; certificateUrl?: string },
  ) {
    const attendance = await this.attendanceRepo.findOne({ where: { id: attendanceId } });
    if (!attendance) throw new NotFoundException('Attendance record not found');
    const training = await this.trainingRepo.findOne({ where: { id: attendance.training_id } });
    if (!training) throw new NotFoundException('Training not found');
    await this.programRepo.findOne({ where: { id: training.program_id, organization_id: orgId } });

    const validStatuses = ['registered', 'attended', 'absent', 'completed'];
    if (!validStatuses.includes(dto.status)) {
      throw new BadRequestException(`status must be one of: ${validStatuses.join(', ')}`);
    }
    attendance.attendance_status = dto.status as any;
    if (dto.score != null) attendance.completion_score = String(round2(dto.score));
    if (dto.certificateUrl) attendance.certificate_url = dto.certificateUrl;
    if (dto.status === 'attended' || dto.status === 'completed') attendance.attended_at = new Date();
    return this.attendanceRepo.save(attendance);
  }

  // ── Dashboard ────────────────────────────────────────────────────────────────

  async getProgramDashboard(orgId: string, program_id: string) {
    const program = await this.programRepo.findOne({ where: { id: program_id, organization_id: orgId } });
    if (!program) throw new NotFoundException('Program not found');

    const enrollments = await this.enrollmentRepo.find({ where: { program_id: program_id } });
    const totalEnrolled = enrollments.length;
    const graduated = enrollments.filter(e => e.enrollment_status === 'graduated').length;
    const avgImprovement =
      totalEnrolled > 0
        ? round2(enrollments.reduce((s, e) => s + num(e.improvement_pct), 0) / totalEnrolled)
        : 0;

    const enrollmentIds = enrollments.map(e => e.id);
    let actionPlanCompletionRate = 0;
    if (enrollmentIds.length > 0) {
      const actions = await this.actionRepo
        .createQueryBuilder('a')
        .where('a.enrollment_id IN (:...ids)', { ids: enrollmentIds })
        .getMany();
      const totalActions = actions.length;
      const completedActions = actions.filter(a => a.status === 'completed').length;
      actionPlanCompletionRate = totalActions > 0 ? round2((completedActions / totalActions) * 100) : 0;
    }

    const upcomingTrainings = await this.trainingRepo
      .createQueryBuilder('t')
      .where('t.program_id = :program_id', { program_id })
      .andWhere('t.delivery_date >= :today', { today: todayIso() })
      .orderBy('t.delivery_date', 'ASC')
      .take(5)
      .getMany();

    return {
      program_id: program_id,
      program_name: program.program_name,
      enrollment_count: totalEnrolled,
      graduated_count: graduated,
      avg_improvement_pct: avgImprovement,
      action_plan_completion_rate: actionPlanCompletionRate,
      upcoming_trainings: upcomingTrainings,
    };
  }

  // ── Graduate ────────────────────────────────────────────────────────────────

  async graduateEnrollment(orgId: string, enrollment_id: string, userId: string) {
    const enrollment = await this.getEnrollmentScoped(orgId, enrollment_id);
    if (enrollment.enrollment_status === 'graduated') {
      throw new ConflictException('Enrollment is already graduated');
    }
    if (enrollment.enrollment_status === 'dropped') {
      throw new ConflictException('Cannot graduate a dropped enrollment');
    }
    enrollment.enrollment_status = 'graduated';
    enrollment.actual_graduation = todayIso();
    return this.enrollmentRepo.save(enrollment);
  }

  async updateProgram(orgId: string, program_id: string, dto: any) {
    const program = await this.programRepo.findOne({ where: { id: program_id, organization_id: orgId } });
    if (!program) throw new NotFoundException('Program not found');
    if (dto.program_name !== undefined) program.program_name = String(dto.program_name).trim().slice(0, 300);
    if (dto.description !== undefined) program.description = dto.description ? String(dto.description).trim() : null;
    if (dto.status !== undefined) program.status = dto.status;
    if (dto.start_date !== undefined) program.start_date = dto.start_date || null;
    if (dto.end_date !== undefined) program.end_date = dto.end_date || null;
    if (dto.budget_allocated !== undefined) program.budget_allocated = dto.budget_allocated || null;
    if (dto.currency !== undefined) program.currency = dto.currency || program.currency;
    if (Array.isArray(dto.goals)) program.goals = dto.goals;
    return this.programRepo.save(program);
  }

  async updateEnrollment(orgId: string, enrollment_id: string, dto: any) {
    const enrollment = await this.getEnrollmentScoped(orgId, enrollment_id);
    if (dto.supplier_id !== undefined) enrollment.supplier_id = String(dto.supplier_id).trim().slice(0, 100);
    if (dto.supplier_name !== undefined) enrollment.supplier_name = String(dto.supplier_name).trim().slice(0, 300);
    if (dto.expected_graduation !== undefined) enrollment.expected_graduation = dto.expected_graduation || null;
    if (dto.assigned_mentor_id !== undefined) enrollment.assigned_mentor_id = dto.assigned_mentor_id || null;
    if (dto.baseline_score !== undefined) {
      const bs = dto.baseline_score === '' || dto.baseline_score == null ? null : String(round2(Number(dto.baseline_score)));
      enrollment.baseline_score = bs;
      if (bs != null && (enrollment.current_score == null || enrollment.current_score === '')) {
        enrollment.current_score = bs;
      }
    }
    if (dto.status !== undefined) enrollment.enrollment_status = dto.status;
    if (dto.enrollment_status !== undefined) enrollment.enrollment_status = dto.enrollment_status;
    return this.enrollmentRepo.save(enrollment);
  }
}
