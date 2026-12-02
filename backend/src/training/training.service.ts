import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';

import {
  TrainingAssignment,
  TrainingCertificate,
  TrainingCourse,
  TrainingEvent,
  TrainingRequirement,
  TrainingSkill,
} from './entities';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { WorkforceService } from '../workforce-management/services/workforce.service';
import {
  assignmentPriority,
  certificateNumber,
  competencyCoverage,
  complianceMatrix,
  expiryState,
  isPassing,
  recertificationDue,
  round2,
  seatAvailability,
  skillGap,
  trainingStats,
  weightedScore,
} from './training-math.util';

export interface TrainingActor {
  id: string;
  organization_id: string;
}

const MAX_ROWS = 500;
const MAX_WORKFORCE_ROSTER = 10_000;

function addMonths(value: Date, months: number): Date {
  const result = new Date(value.getTime());
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + Math.max(0, Math.trunc(months)));
  const lastDay = new Date(
    Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0),
  ).getUTCDate();
  result.setUTCDate(Math.min(day, lastDay));
  return result;
}

/**
 * Enterprise training, certification and competency engine. Courses are
 * governed, assignments are tenant-scoped, a passing score issues a dated
 * certificate, and compliance/competency views are derived from live data.
 */
@Injectable()
export class TrainingService {
  private readonly logger = new Logger(TrainingService.name);

  constructor(
    @InjectRepository(TrainingCourse)
    private readonly courses: Repository<TrainingCourse>,
    @InjectRepository(TrainingRequirement)
    private readonly requirements: Repository<TrainingRequirement>,
    @InjectRepository(TrainingAssignment)
    private readonly assignments: Repository<TrainingAssignment>,
    @InjectRepository(TrainingCertificate)
    private readonly certificates: Repository<TrainingCertificate>,
    @InjectRepository(TrainingSkill)
    private readonly skills: Repository<TrainingSkill>,
    @InjectRepository(TrainingEvent)
    private readonly events: Repository<TrainingEvent>,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
    private readonly workforce: WorkforceService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private actor(userId: string, organizationId: string): TrainingActor {
    return { id: userId, organization_id: organizationId };
  }

  private async log(
    actor: TrainingActor,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.audit.log({
        organization_id: actor.organization_id,
        actor_user_id: actor.id,
        action,
        resource_type: resourceType,
        resource_id: resourceId,
        metadata,
      });
    } catch (error) {
      this.logger.warn(`Training audit ${action} failed: ${String(error)}`);
    }
  }

  private async emit(
    organizationId: string,
    topic: string,
    data: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.webhooks?.dispatchEvent(organizationId, topic, data);
    } catch (error) {
      this.logger.warn(`Training event ${topic} failed: ${String(error)}`);
    }
  }

  private async recordEvent(
    organizationId: string,
    actorId: string,
    entityType: string,
    entityId: string,
    action: string,
    detail?: string,
  ): Promise<void> {
    const event = this.events.create({
      organizationId,
      entityType,
      entityId,
      action,
      detail: detail || null,
      actorId,
    });
    await this.events.save(event);
  }

  private async courseOrThrow(organizationId: string, id: string) {
    const course = await this.courses.findOne({ where: { id, organizationId } });
    if (!course) throw new NotFoundException('Training course not found');
    return course;
  }

  private async assignmentOrThrow(organizationId: string, id: string) {
    const assignment = await this.assignments.findOne({
      where: { id, organizationId },
    });
    if (!assignment) throw new NotFoundException('Training assignment not found');
    return assignment;
  }

  // ------------------------------------------------------------------ Courses

  async createCourse(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const code = String(input.code || '').trim().toUpperCase();
    const title = String(input.title || '').trim();
    if (!code) throw new BadRequestException('code is required');
    if (!title) throw new BadRequestException('title is required');
    const duplicate = await this.courses.findOne({ where: { organizationId, code } });
    if (duplicate) throw new ConflictException(`Course code ${code} already exists`);
    const course = this.courses.create({
      organizationId,
      code,
      title,
      category: input.category || null,
      description: input.description || null,
      deliveryMode: input.delivery_mode || 'online',
      durationMinutes: Number(input.duration_minutes) || 60,
      validityMonths: Number(input.validity_months) ?? 12,
      passingScore: Number(input.passing_score) ?? 70,
      mandatory: Boolean(input.mandatory),
      status: 'draft',
      version: 1,
      department: input.department || null,
      notes: input.notes || null,
    });
    const saved = await this.courses.save(course);
    await this.recordEvent(organizationId, actor.id, 'course', saved.id, 'created', code);
    await this.log(actor, 'training.course.created', 'training_course', saved.id, { code });
    return saved;
  }

  async listCourses(
    organizationId: string,
    filters: { status?: string; category?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.courses
      .createQueryBuilder('c')
      .where('c.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('c.status = :status', { status: filters.status });
    }
    if (filters.category) {
      qb.andWhere('c.category = :category', { category: filters.category });
    }
    const [items, total] = await qb
      .orderBy('c.code', 'ASC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async getCourse(organizationId: string, id: string) {
    return this.courseOrThrow(organizationId, id);
  }

  async updateCourse(userId: string, organizationId: string, id: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const course = await this.courseOrThrow(organizationId, id);
    if (course.status === 'retired') {
      throw new BadRequestException('A retired course is read-only');
    }
    const whitelist: string[] = [
      'title', 'category', 'description', 'delivery_mode', 'duration_minutes',
      'validity_months', 'passing_score', 'mandatory', 'department', 'notes',
    ];
    const changed: string[] = [];
    for (const key of whitelist) {
      if (input[key] !== undefined) {
        (course as any)[key] = input[key];
        changed.push(key);
      }
    }
    if (changed.length > 0) course.version += 1;
    const saved = await this.courses.save(course);
    await this.recordEvent(organizationId, actor.id, 'course', id, 'updated', changed.join(','));
    await this.log(actor, 'training.course.updated', 'training_course', id, { changed });
    return saved;
  }

  async setCourseStatus(userId: string, organizationId: string, id: string, status: string) {
    const actor = this.actor(userId, organizationId);
    const course = await this.courseOrThrow(organizationId, id);
    if (!['draft', 'active', 'retired'].includes(status)) {
      throw new BadRequestException('Invalid course status');
    }
    if (course.status === 'retired') {
      throw new BadRequestException('A retired course cannot be reopened');
    }
    if (course.status === status) return course;
    course.status = status as any;
    const saved = await this.courses.save(course);
    await this.recordEvent(organizationId, actor.id, 'course', id, 'status', status);
    await this.log(actor, 'training.course.status_changed', 'training_course', id, { status });
    await this.emit(organizationId, 'training.course.status_changed', {
      course_id: id,
      status,
    });
    return saved;
  }

  // ------------------------------------------------------------- Requirements

  async createRequirement(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const course = await this.courseOrThrow(organizationId, input.course_id);
    if (course.status !== 'active') {
      throw new BadRequestException('Requirements can only reference an active course');
    }
    const role = String(input.role || '').trim();
    if (!role) throw new BadRequestException('role is required');
    const duplicate = await this.requirements.findOne({
      where: {
        organizationId,
        courseId: input.course_id,
        role,
        department: input.department || null,
      },
    });
    if (duplicate) {
      throw new ConflictException('A requirement already exists for this scope');
    }
    const requirement = this.requirements.create({
      organizationId,
      courseId: input.course_id,
      role,
      department: input.department || null,
      mandatory: input.mandatory === undefined ? true : Boolean(input.mandatory),
      recurrenceMonths: Number(input.recurrence_months) || 12,
      effectiveFrom: input.effective_from || null,
      status: 'active',
    });
    const saved = await this.requirements.save(requirement);
    await this.log(actor, 'training.requirement.created', 'training_requirement', saved.id, {
      course_id: saved.courseId,
      role: saved.role,
    });
    return saved;
  }

  async listRequirements(organizationId: string, status?: string) {
    const qb = this.requirements
      .createQueryBuilder('r')
      .where('r.organization_id = :organizationId', { organizationId });
    if (status && status !== 'all') qb.andWhere('r.status = :status', { status });
    const rows = await qb.orderBy('r.created_at', 'DESC').getMany();
    const courses = await this.courses.find({ where: { organizationId } });
    const byId = new Map(courses.map((course) => [course.id, course]));
    return rows.map((row) => ({
      ...row,
      course: byId.get(row.courseId) || null,
    }));
  }

  async setRequirementStatus(
    userId: string,
    organizationId: string,
    id: string,
    status: string,
  ) {
    const actor = this.actor(userId, organizationId);
    const requirement = await this.requirements.findOne({
      where: { id, organizationId },
    });
    if (!requirement) throw new NotFoundException('Training requirement not found');
    if (!['active', 'inactive'].includes(status)) {
      throw new BadRequestException('status must be active or inactive');
    }
    requirement.status = status as any;
    const saved = await this.requirements.save(requirement);
    await this.log(actor, 'training.requirement.status_changed', 'training_requirement', id, {
      status,
    });
    return saved;
  }

  // -------------------------------------------------------------- Assignments

  async createAssignment(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const course = await this.courseOrThrow(organizationId, input.course_id);
    if (course.status !== 'active') {
      throw new BadRequestException('Only an active course can be assigned');
    }
    const ref = String(input.assignee_ref || '').trim();
    if (!ref) throw new BadRequestException('assignee_ref is required');
    const open = await this.assignments.findOne({
      where: {
        organizationId,
        courseId: input.course_id,
        assigneeRef: ref,
      },
    });
    if (open && ['assigned', 'in_progress'].includes(open.status)) {
      throw new ConflictException('An active assignment already exists for this person');
    }
    const priority = assignmentPriority(
      input.due_date || null,
      Boolean(input.priority === 'critical' || input.priority === 'high' || course.mandatory),
    );
    const assignment = this.assignments.create({
      organizationId,
      courseId: input.course_id,
      assigneeType: input.assignee_type || 'employee',
      assigneeRef: ref,
      assigneeName: input.assignee_name || null,
      dueDate: input.due_date || null,
      priority: input.priority || priority,
      status: 'assigned',
      score: 0,
      attempts: 0,
      notes: input.notes || null,
    });
    const saved = await this.assignments.save(assignment);
    await this.recordEvent(organizationId, actor.id, 'assignment', saved.id, 'assigned', ref);
    await this.log(actor, 'training.assignment.created', 'training_assignment', saved.id, {
      course_id: saved.courseId,
      assignee_ref: ref,
    });
    await this.emit(organizationId, 'training.assignment.created', {
      assignment_id: saved.id,
      course_id: saved.courseId,
      assignee_ref: ref,
    });
    return saved;
  }

  async generateAssignments(
    userId: string,
    organizationId: string,
    input: { people: any[]; due_date?: string },
  ) {
    const actor = this.actor(userId, organizationId);
    const people = input.people || [];
    if (!Array.isArray(people) || people.length === 0) {
      throw new BadRequestException('At least one person is required');
    }
    const requirements = (await this.listRequirements(organizationId, 'active')).filter(
      (row) => row.mandatory && row.course?.status === 'active',
    );
    if (requirements.length === 0) {
      throw new BadRequestException('No active mandatory requirements to generate from');
    }
    let created = 0;
    let skipped = 0;
    for (const requirement of requirements) {
      for (const person of people) {
        const ref = String(person.ref || '').trim();
        if (!ref) continue;
        const inScope =
          String(person.role || '').toLowerCase() === String(requirement.role).toLowerCase() &&
          (!requirement.department ||
            String(person.department || '').toLowerCase() ===
              String(requirement.department).toLowerCase());
        if (!inScope) continue;
        const existing = await this.assignments.find({
          where: {
            organizationId,
            courseId: requirement.courseId,
            assigneeRef: ref,
          },
        });
        let alreadySatisfied = existing.some((assignment) =>
          ['assigned', 'in_progress'].includes(assignment.status),
        );
        if (!alreadySatisfied) {
          for (const completed of existing.filter((assignment) => assignment.status === 'completed')) {
            const certificate = completed.certificateId
              ? await this.certificates.findOne({
                  where: { id: completed.certificateId, organizationId },
                })
              : null;
            const completionDate = completed.completedAt || certificate?.issuedAt;
            const recurrenceMonths = Number(requirement.recurrenceMonths) || 0;
            const recurrenceDue = Boolean(
              completionDate &&
              recurrenceMonths > 0 &&
              addMonths(new Date(completionDate), recurrenceMonths).getTime() <= Date.now(),
            );
            const certificateCurrent =
              !certificate ||
              (certificate.status !== 'revoked' &&
                certificate.status !== 'expired' &&
                expiryState(certificate.expiresAt) !== 'expired');
            if (certificateCurrent && !recurrenceDue) {
              alreadySatisfied = true;
              break;
            }
          }
        }
        if (alreadySatisfied) {
          skipped += 1;
          continue;
        }
        await this.createAssignment(userId, organizationId, {
          course_id: requirement.courseId,
          assignee_ref: ref,
          assignee_name: person.name,
          due_date: input.due_date,
        });
        created += 1;
      }
    }
    await this.log(actor, 'training.assignments.generated', 'training_assignment', 'bulk', {
      created,
      skipped,
      people: people.length,
    });
    return { created, skipped, requirements: requirements.length };
  }

  private async workforceRoster(organizationId: string, department?: string) {
    const people: Array<{ ref: string; name: string; role: string; department: string }> = [];
    let page = 1;
    let total = 0;
    do {
      const result = await this.workforce.listTrainingRoster(organizationId, {
        department,
        page,
        limit: MAX_ROWS,
      });
      total = result.total;
      if (total > MAX_WORKFORCE_ROSTER) {
        throw new BadRequestException(
          `Workforce roster exceeds ${MAX_WORKFORCE_ROSTER} employees; filter by department`,
        );
      }
      if (result.items.length === 0) break;
      people.push(
        ...result.items.map((employee) => ({
          ref: employee.id,
          name: employee.full_name,
          role: employee.designation?.trim() || '',
          department: employee.department?.trim() || '',
        })),
      );
      page += 1;
    } while (people.length < total);
    return people;
  }

  /** Generate obligations using the tenant-scoped HR employee master. */
  async generateAssignmentsFromWorkforce(
    userId: string,
    organizationId: string,
    input: { due_date?: string; department?: string },
  ) {
    const actor = this.actor(userId, organizationId);
    const people = await this.workforceRoster(organizationId, input.department);
    if (people.length === 0) {
      throw new BadRequestException('No active or on-leave workforce employees match this scope');
    }
    const withDesignation = people.filter((person) => person.role.trim().length > 0);
    const result = withDesignation.length
      ? await this.generateAssignments(userId, organizationId, {
          people: withDesignation,
          due_date: input.due_date,
        })
      : { created: 0, skipped: 0, requirements: 0 };
    const summary = {
      ...result,
      source: 'workforce_management',
      roster_count: people.length,
      matched_people: withDesignation.length,
      missing_designation: people.length - withDesignation.length,
    };
    await this.log(actor, 'training.assignments.generated_from_workforce', 'training_assignment', 'bulk', {
      created: summary.created,
      skipped: summary.skipped,
      roster_count: summary.roster_count,
      matched_people: summary.matched_people,
      missing_designation: summary.missing_designation,
      department: input.department || null,
    });
    await this.emit(organizationId, 'training.assignments.generated_from_workforce', summary);
    return summary;
  }

  async listAssignments(
    organizationId: string,
    filters: {
      status?: string;
      courseId?: string;
      assigneeRef?: string;
      page?: number;
      limit?: number;
    } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.assignments
      .createQueryBuilder('a')
      .where('a.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('a.status = :status', { status: filters.status });
    }
    if (filters.courseId) qb.andWhere('a.course_id = :courseId', { courseId: filters.courseId });
    if (filters.assigneeRef) {
      qb.andWhere('a.assignee_ref = :assigneeRef', { assigneeRef: filters.assigneeRef });
    }
    const [items, total] = await qb
      .orderBy('a.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async getAssignment(organizationId: string, id: string) {
    const assignment = await this.assignmentOrThrow(organizationId, id);
    const certificate = assignment.certificateId
      ? await this.certificates.findOne({
          where: { id: assignment.certificateId, organizationId },
        })
      : null;
    const timeline = await this.events.find({
      where: {
        organizationId,
        entityType: 'assignment',
        entityId: id,
      },
      order: { createdAt: 'ASC' },
    });
    return { ...assignment, course: await this.courseOrThrow(organizationId, assignment.courseId), certificate, timeline };
  }

  async startAssignment(userId: string, organizationId: string, id: string, notes?: string) {
    const actor = this.actor(userId, organizationId);
    const assignment = await this.assignmentOrThrow(organizationId, id);
    if (!['assigned', 'in_progress'].includes(assignment.status)) {
      throw new BadRequestException('Only an assigned or in-progress assignment can be started');
    }
    assignment.status = 'in_progress';
    assignment.startedAt = assignment.startedAt || new Date();
    if (notes !== undefined) assignment.notes = notes || null;
    const saved = await this.assignments.save(assignment);
    await this.recordEvent(organizationId, actor.id, 'assignment', id, 'started', notes);
    await this.log(actor, 'training.assignment.started', 'training_assignment', id);
    return saved;
  }

  async completeAssignment(userId: string, organizationId: string, id: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const assignment = await this.assignmentOrThrow(organizationId, id);
    if (!['assigned', 'in_progress'].includes(assignment.status)) {
      throw new BadRequestException('This assignment is already closed');
    }
    const course = await this.courseOrThrow(organizationId, assignment.courseId);
    const components = Array.isArray(input.components) ? input.components : [];
    const score = components.length > 0
      ? weightedScore(components)
      : round2(Number(input.score) || 0);
    const passed = isPassing(score, Number(course.passingScore));
    let certificateId: string | null = null;

    await this.dataSource.transaction(async (manager) => {
      assignment.status = passed ? 'completed' : 'failed';
      assignment.score = score;
      assignment.attempts = Number(assignment.attempts || 0) + 1;
      assignment.completedAt = new Date();
      if (input.notes !== undefined) assignment.notes = input.notes || null;
      if (passed) {
        const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
        const count = await manager.count(TrainingCertificate, {
          where: { organizationId },
        });
        const certificate = manager.create(TrainingCertificate, {
          organizationId,
          courseId: course.id,
          assignmentId: assignment.id,
          holderRef: assignment.assigneeRef,
          holderName: assignment.assigneeName,
          certificateNumber: certificateNumber('TRN', count + 1, new Date()),
          issuedAt: new Date(),
          expiresAt:
            Number(course.validityMonths) > 0
              ? addMonths(new Date(), Number(course.validityMonths))
              : null,
          status: 'valid',
          score,
          issuer: actor.id,
        });
        const savedCertificate = await manager.save(TrainingCertificate, certificate);
        certificateId = savedCertificate.id;
        assignment.certificateId = savedCertificate.id;
      }
      await manager.save(TrainingAssignment, assignment);
      const event = manager.create(TrainingEvent, {
        organizationId,
        entityType: 'assignment',
        entityId: assignment.id,
        action: passed ? 'completed' : 'failed',
        detail: `score ${score}`,
        actorId: actor.id,
      });
      await manager.save(event);
    });

    await this.log(actor, passed ? 'training.assignment.completed' : 'training.assignment.failed', 'training_assignment', id, {
      score,
      course_id: course.id,
    });
    await this.emit(organizationId, passed ? 'training.assignment.completed' : 'training.assignment.failed', {
      assignment_id: id,
      course_id: course.id,
      assignee_ref: assignment.assigneeRef,
      score,
      certificate_id: certificateId,
    });
    return this.getAssignment(organizationId, id);
  }

  async setAssignmentStatus(
    userId: string,
    organizationId: string,
    id: string,
    status: string,
    notes?: string,
  ) {
    const actor = this.actor(userId, organizationId);
    const assignment = await this.assignmentOrThrow(organizationId, id);
    if (!['waived', 'failed'].includes(status)) {
      throw new BadRequestException('status must be waived or failed');
    }
    if (!['assigned', 'in_progress'].includes(assignment.status)) {
      throw new BadRequestException('This assignment is already closed');
    }
    assignment.status = status as any;
    if (notes !== undefined) assignment.notes = notes || null;
    assignment.completedAt = new Date();
    const saved = await this.assignments.save(assignment);
    await this.recordEvent(organizationId, actor.id, 'assignment', id, status, notes);
    await this.log(actor, 'training.assignment.status_changed', 'training_assignment', id, { status });
    return saved;
  }

  // ------------------------------------------------------------- Certificates

  async listCertificates(
    organizationId: string,
    filters: { status?: string; holderRef?: string; courseId?: string } = {},
  ) {
    const qb = this.certificates
      .createQueryBuilder('cert')
      .where('cert.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('cert.status = :status', { status: filters.status });
    }
    if (filters.holderRef) {
      qb.andWhere('cert.holder_ref = :holderRef', { holderRef: filters.holderRef });
    }
    if (filters.courseId) qb.andWhere('cert.course_id = :courseId', { courseId: filters.courseId });
    const rows = await qb.orderBy('cert.issued_at', 'DESC').getMany();
    return rows.map((row) => ({
      ...row,
      expiry_state: expiryState(row.expiresAt),
    }));
  }

  async revokeCertificate(
    userId: string,
    organizationId: string,
    id: string,
    reason: string,
  ) {
    const actor = this.actor(userId, organizationId);
    const certificate = await this.certificates.findOne({ where: { id, organizationId } });
    if (!certificate) throw new NotFoundException('Certificate not found');
    if (certificate.status === 'revoked') {
      throw new BadRequestException('Certificate is already revoked');
    }
    if (!String(reason || '').trim()) {
      throw new BadRequestException('A revocation reason is required');
    }
    certificate.status = 'revoked';
    certificate.revokedAt = new Date();
    certificate.revokeReason = String(reason).trim();
    const saved = await this.certificates.save(certificate);
    await this.recordEvent(organizationId, actor.id, 'certificate', id, 'revoked', reason);
    await this.log(actor, 'training.certificate.revoked', 'training_certificate', id, { reason });
    await this.emit(organizationId, 'training.certificate.revoked', {
      certificate_id: id,
      holder_ref: certificate.holderRef,
    });
    return saved;
  }

  async expiringCertificates(organizationId: string, noticeDays = 30) {
    const certificates = await this.certificates.find({
      where: { organizationId, status: 'valid' },
    });
    return recertificationDue(
      certificates.map((certificate) => ({
        status: certificate.status,
        expires_at: certificate.expiresAt,
        holder_ref: certificate.holderRef,
      })),
      new Date(),
      noticeDays,
    );
  }

  // ------------------------------------------------------------------- Skills

  async upsertSkill(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const holderRef = String(input.holder_ref || '').trim();
    const skillCode = String(input.skill_code || '').trim().toUpperCase();
    if (!holderRef || !skillCode) {
      throw new BadRequestException('holder_ref and skill_code are required');
    }
    const required = Number(input.required_level);
    const current = Number(input.current_level);
    if (!Number.isInteger(required) || required < 0 || required > 5) {
      throw new BadRequestException('required_level must be 0-5');
    }
    if (!Number.isInteger(current) || current < 0 || current > 5) {
      throw new BadRequestException('current_level must be 0-5');
    }
    let skill = await this.skills.findOne({
      where: { organizationId, holderRef, skillCode },
    });
    if (!skill) {
      skill = this.skills.create({
        organizationId,
        holderRef,
        skillCode,
      });
    }
    skill.holderName = input.holder_name || null;
    skill.skillName = String(input.skill_name || skillCode).trim();
    skill.requiredLevel = required;
    skill.currentLevel = current;
    skill.assessedAt = input.assessed_at || new Date().toISOString().slice(0, 10);
    skill.assessor = input.assessor || null;
    skill.evidence = input.evidence || null;
    const saved = await this.skills.save(skill);
    await this.log(actor, 'training.skill.upserted', 'training_skill', saved.id, {
      skill_code: saved.skillCode,
      holder_ref: saved.holderRef,
    });
    return saved;
  }

  async listSkills(organizationId: string, holderRef?: string) {
    const qb = this.skills
      .createQueryBuilder('s')
      .where('s.organization_id = :organizationId', { organizationId });
    if (holderRef) qb.andWhere('s.holder_ref = :holderRef', { holderRef });
    return qb.orderBy('s.skill_code', 'ASC').getMany();
  }

  async skillGaps(organizationId: string, holderRef?: string) {
    const skills = await this.listSkills(organizationId, holderRef);
    return {
      gaps: skillGap(
        skills.map((skill) => ({
          holder_ref: skill.holderRef,
          skill_code: skill.skillCode,
          required_level: skill.requiredLevel,
          current_level: skill.currentLevel,
        })),
      ),
      coverage_pct: competencyCoverage(
        skills.map((skill) => ({
          holder_ref: skill.holderRef,
          skill_code: skill.skillCode,
          required_level: skill.requiredLevel,
          current_level: skill.currentLevel,
        })),
      ),
    };
  }

  // ------------------------------------------------------------- Compliance & dashboard

  async complianceMatrixFor(
    organizationId: string,
    people: any[],
    asOf: string = new Date().toISOString().slice(0, 10),
  ) {
    const requirements = (await this.listRequirements(organizationId, 'active')).map((row) => ({
      id: row.id,
      course_id: row.courseId,
      role: row.role,
      department: row.department,
      mandatory: row.mandatory,
    }));
    const assignments = await this.assignments.find({ where: { organizationId } });
    const certificates = await this.certificates.find({ where: { organizationId } });
    const certByAssignment = new Map(
      certificates.map((certificate) => [certificate.assignmentId, certificate]),
    );
    return complianceMatrix(
      requirements,
      people.map((person) => ({
        ref: String(person.ref || ''),
        role: person.role,
        department: person.department,
      })),
      assignments.map((assignment) => ({
        course_id: assignment.courseId,
        assignee_ref: assignment.assigneeRef,
        status: assignment.status,
        expires_at: certByAssignment.get(assignment.id)?.expiresAt || null,
      })),
      asOf,
    );
  }

  async workforceComplianceMatrix(
    organizationId: string,
    options: { as_of?: string; department?: string } = {},
  ) {
    const asOf = options.as_of || new Date().toISOString().slice(0, 10);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(asOf) ||
      Number.isNaN(Date.parse(`${asOf}T00:00:00.000Z`)) ||
      new Date(`${asOf}T00:00:00.000Z`).toISOString().slice(0, 10) !== asOf
    ) {
      throw new BadRequestException('as_of must be a valid YYYY-MM-DD date');
    }
    const people = await this.workforceRoster(organizationId, options.department);
    const matrix = await this.complianceMatrixFor(organizationId, people, asOf);
    return {
      source: 'workforce_management',
      as_of: asOf,
      roster_count: people.length,
      missing_designation: people.filter((person) => !person.role.trim()).length,
      department: options.department || null,
      matrix,
    };
  }

  async complianceOverview(organizationId: string) {
    const requirements = await this.listRequirements(organizationId, 'active');
    const assignments = await this.assignments.find({ where: { organizationId } });
    const certificates = await this.certificates.find({ where: { organizationId } });
    const certByAssignment = new Map(
      certificates.map((certificate) => [certificate.assignmentId, certificate]),
    );
    return requirements.map((requirement) => {
      const scoped = assignments.filter(
        (assignment) => assignment.courseId === requirement.courseId,
      );
      const completed = scoped.filter((assignment) => assignment.status === 'completed');
      const failed = scoped.filter((assignment) => assignment.status === 'failed');
      const expired = completed.filter((assignment) => {
        const certificate = certByAssignment.get(assignment.id);
        return certificate && expiryState(certificate.expiresAt) === 'expired';
      });
      const open = scoped.filter((assignment) =>
        ['assigned', 'in_progress'].includes(assignment.status),
      );
      return {
        requirement_id: requirement.id,
        course_id: requirement.courseId,
        course_title: requirement.course?.title || '',
        role: requirement.role,
        department: requirement.department,
        mandatory: requirement.mandatory,
        assigned: scoped.length,
        completed: completed.length - expired.length,
        failed: failed.length,
        expired: expired.length,
        open: open.length,
        compliance_pct:
          scoped.length > 0
            ? round2(((completed.length - expired.length) / scoped.length) * 100)
            : 0,
      };
    });
  }

  async listEvents(
    organizationId: string,
    filters: { entityType?: string; entityId?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 50));
    const qb = this.events
      .createQueryBuilder('e')
      .where('e.organization_id = :organizationId', { organizationId });
    if (filters.entityType) {
      qb.andWhere('e.entity_type = :entityType', { entityType: filters.entityType });
    }
    if (filters.entityId) qb.andWhere('e.entity_id = :entityId', { entityId: filters.entityId });
    const [items, total] = await qb
      .orderBy('e.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async getDashboard(organizationId: string) {
    const [courses, assignments, certificates, skills] = await Promise.all([
      this.courses.find({ where: { organizationId } }),
      this.assignments.find({ where: { organizationId } }),
      this.certificates.find({ where: { organizationId } }),
      this.skills.find({ where: { organizationId } }),
    ]);
    const stats = trainingStats(
      assignments.map((assignment) => ({
        status: assignment.status,
        score: Number(assignment.score),
      })),
    );
    return {
      courses: {
        total: courses.length,
        active: courses.filter((course) => course.status === 'active').length,
        draft: courses.filter((course) => course.status === 'draft').length,
      },
      assignments: stats,
      certificates: {
        total: certificates.length,
        valid: certificates.filter((certificate) => certificate.status === 'valid').length,
        expiring: certificates.filter(
          (certificate) =>
            certificate.status === 'valid' &&
            expiryState(certificate.expiresAt, new Date(), 30) === 'expiring',
        ).length,
        expired: certificates.filter(
          (certificate) =>
            certificate.status === 'valid' &&
            expiryState(certificate.expiresAt, new Date(), 0) === 'expired',
        ).length,
        revoked: certificates.filter((certificate) => certificate.status === 'revoked').length,
      },
      skills: {
        total: skills.length,
        coverage_pct: competencyCoverage(
          skills.map((skill) => ({
            holder_ref: skill.holderRef,
            skill_code: skill.skillCode,
            required_level: skill.requiredLevel,
            current_level: skill.currentLevel,
          })),
        ),
      },
    };
  }

  /** Enrolment feasibility check for classroom sessions or capped cohorts. */
  async checkSeats(capacity: number, enrolled: number, requested: number) {
    return seatAvailability(capacity, enrolled, requested);
  }

  async exportAssignmentsCsv(organizationId: string) {
    const assignments = await this.assignments.find({ where: { organizationId } });
    const courses = await this.courses.find({ where: { organizationId } });
    const byId = new Map(courses.map((course) => [course.id, course]));
    const escape = (value: any) => {
      const text = value == null ? '' : String(value);
      return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };
    const rows = [
      ['Assignment', 'Course', 'Assignee', 'Status', 'Score', 'Due date'],
      ...assignments.map((assignment) => [
        assignment.id,
        byId.get(assignment.courseId)?.code || assignment.courseId,
        assignment.assigneeRef,
        assignment.status,
        Number(assignment.score),
        assignment.dueDate || '',
      ]),
    ];
    return {
      filename: `training-assignments-${new Date().toISOString().slice(0, 10)}.csv`,
      mime_type: 'text/csv',
      content: rows.map((row) => row.map(escape).join(',')).join('\n'),
    };
  }
}
