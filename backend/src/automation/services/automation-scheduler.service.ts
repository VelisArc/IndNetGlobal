import { forwardRef, Inject, Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { CronJob } from 'cron';
import { AutomationEntity, AutomationStatus } from '../entities/automation.entity';
import { AutomationTriggerEntity, TriggerType } from '../entities/automation-trigger.entity';
import { AutomationExecutionEntity, ExecutionStatus, ExecutionTrigger } from '../entities/automation-execution.entity';
import { AutomationService } from '../automation.service';
import { EventEmitter2 } from '@nestjs/event-emitter';

interface ScheduledAutomation {
  automation: AutomationEntity;
  trigger: AutomationTriggerEntity;
  job: CronJob;
}

@Injectable()
export class AutomationSchedulerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AutomationSchedulerService.name);
  private scheduledJobs = new Map<string, ScheduledAutomation>();

  constructor(
    @InjectRepository(AutomationEntity)
    private readonly automationRepo: Repository<AutomationEntity>,
    @InjectRepository(AutomationTriggerEntity)
    private readonly triggerRepo: Repository<AutomationTriggerEntity>,
    @InjectRepository(AutomationExecutionEntity)
    private readonly executionRepo: Repository<AutomationExecutionEntity>,
    @Inject(forwardRef(() => AutomationService))
    private readonly automationService: AutomationService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async onModuleInit() {
    await this.scheduleActiveAutomations();
  }

  async onModuleDestroy() {
    this.stopAllJobs();
  }

  private async scheduleActiveAutomations(): Promise<void> {
    const triggers = await this.triggerRepo
      .createQueryBuilder('trigger')
      .innerJoin('trigger.automation', 'automation')
      .where('trigger.is_active = :active', { active: true })
      .andWhere('automation.status = :status', { status: AutomationStatus.ACTIVE })
      .andWhere('trigger.trigger_type IN (:...types)', { types: [TriggerType.SCHEDULE, TriggerType.RECURRING] })
      .andWhere('trigger.schedule_cron IS NOT NULL')
      .getMany();

    for (const trigger of triggers) {
      await this.scheduleTrigger(trigger);
    }

    this.logger.log(`Scheduled ${triggers.length} automations on startup`);
  }

  async scheduleTrigger(trigger: AutomationTriggerEntity): Promise<void> {
    if (!trigger.schedule_cron) {
      this.logger.warn(`Trigger ${trigger.id} has no cron expression`);
      return;
    }

    const automation = await this.automationRepo.findOne({
      where: { id: trigger.automation_id },
    });

    if (!automation) {
      this.logger.warn(`Automation ${trigger.automation_id} not found for trigger ${trigger.id}`);
      return;
    }

    if (automation.status !== AutomationStatus.ACTIVE) {
      this.logger.debug(`Automation ${automation.id} not active, skipping schedule`);
      return;
    }

    // Stop existing job if any
    this.stopJob(trigger.id);

    try {
      const timezone = trigger.schedule_timezone || 'UTC';

      const job = new CronJob(
        trigger.schedule_cron,
        async () => {
          await this.executeScheduledAutomation(trigger, automation);
        },
        null,
        true,
        timezone,
      );

      this.scheduledJobs.set(trigger.id, { automation, trigger, job });

      // Update next fire time
      const nextFire = job.nextDate();
      if (nextFire) {
        await this.triggerRepo.update(trigger.id, { next_fire_at: nextFire.toJSDate() });
      }

      this.logger.debug(`Scheduled trigger ${trigger.id} with cron: ${trigger.schedule_cron} (${timezone})`);
    } catch (error) {
      this.logger.error(`Failed to schedule trigger ${trigger.id}:`, error);
    }
  }

  async unscheduleTrigger(triggerId: string): Promise<void> {
    this.stopJob(triggerId);
  }

  private stopJob(triggerId: string): void {
    const scheduled = this.scheduledJobs.get(triggerId);
    if (scheduled?.job) {
      scheduled.job.stop();
      this.scheduledJobs.delete(triggerId);
      this.logger.debug(`Stopped scheduled job for trigger ${triggerId}`);
    }
  }

  private stopAllJobs(): void {
    for (const [triggerId, scheduled] of this.scheduledJobs) {
      scheduled.job.stop();
    }
    this.scheduledJobs.clear();
    this.logger.log('Stopped all scheduled jobs');
  }

  private async executeScheduledAutomation(
    trigger: AutomationTriggerEntity,
    automation: AutomationEntity,
  ): Promise<void> {
    this.logger.debug(`Executing scheduled automation ${automation.id} via trigger ${trigger.id}`);

    try {
      // Create execution record
      const execution = await this.executionRepo.save(
        this.executionRepo.create({
          automation_id: automation.id,
          trigger_source: ExecutionTrigger.SCHEDULED,
          trigger_data: {
            trigger_id: trigger.id,
            scheduled_at: new Date(),
          },
          input_variables: {},
          status: ExecutionStatus.PENDING,
        }),
      );

      // Execute via automation service
      await this.automationService.executeAutomation(
        automation.organization_id,
        automation.id,
        {},
        undefined, // triggered_by (system)
        ExecutionTrigger.SCHEDULED,
        { trigger_id: trigger.id, scheduled_at: new Date() },
      );

      this.logger.debug(`Scheduled execution completed for automation ${automation.id}`);
    } catch (error) {
      this.logger.error(`Scheduled execution failed for automation ${automation.id}:`, error);
    }
  }

  async rescheduleAutomation(automationId: string): Promise<void> {
    // Stop existing jobs for this automation
    for (const [triggerId, scheduled] of this.scheduledJobs) {
      if (scheduled.automation.id === automationId) {
        scheduled.job.stop();
        this.scheduledJobs.delete(triggerId);
      }
    }

    // Re-schedule active triggers
    const triggers = await this.triggerRepo.find({
      where: {
        automation_id: automationId,
        is_active: true,
        trigger_type: In([TriggerType.SCHEDULE, TriggerType.RECURRING]),
      },
    });

    for (const trigger of triggers) {
      await this.scheduleTrigger(trigger);
    }
  }

  async pauseAutomationScheduling(automationId: string): Promise<void> {
    for (const [triggerId, scheduled] of this.scheduledJobs) {
      if (scheduled.automation.id === automationId) {
        scheduled.job.stop();
        this.scheduledJobs.delete(triggerId);
      }
    }
  }

  async resumeAutomationScheduling(automationId: string): Promise<void> {
    const triggers = await this.triggerRepo.find({
      where: {
        automation_id: automationId,
        is_active: true,
        trigger_type: In([TriggerType.SCHEDULE, TriggerType.RECURRING]),
      },
    });

    for (const trigger of triggers) {
      await this.scheduleTrigger(trigger);
    }
  }

  getScheduledAutomations(): ScheduledAutomation[] {
    return Array.from(this.scheduledJobs.values());
  }

  getScheduledCount(): number {
    return this.scheduledJobs.size;
  }

  isScheduled(triggerId: string): boolean {
    return this.scheduledJobs.has(triggerId);
  }

  getNextFireTime(triggerId: string): Date | null {
    const scheduled = this.scheduledJobs.get(triggerId);
    if (scheduled?.job) {
      const next = scheduled.job.nextDate();
      return next ? next.toJSDate() : null;
    }
    return null;
  }
}
