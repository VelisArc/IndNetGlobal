import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AutomationTriggerEntity, TriggerType, EventType } from '../entities/automation-trigger.entity';
import { AutomationEntity, AutomationStatus } from '../entities/automation.entity';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { CronJob } from 'cron';
import { ConfigService } from '@nestjs/config';

interface RegisteredTrigger {
  trigger: AutomationTriggerEntity;
  job?: CronJob;
  webhookPath?: string;
}

@Injectable()
export class TriggerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TriggerService.name);
  private registeredTriggers = new Map<string, RegisteredTrigger>();
  private cronJobs = new Map<string, CronJob>();

  constructor(
    @InjectRepository(AutomationTriggerEntity)
    private readonly triggerRepo: Repository<AutomationTriggerEntity>,
    @InjectRepository(AutomationEntity)
    private readonly automationRepo: Repository<AutomationEntity>,
    private readonly eventEmitter: EventEmitter2,
    private readonly configService: ConfigService,
  ) {}

  async onModuleInit() {
    // Register triggers for active automations on startup
    await this.registerActiveTriggers();
  }

  async onModuleDestroy() {
    // Clean up all cron jobs
    for (const [_, job] of this.cronJobs) {
      job.stop();
    }
    this.cronJobs.clear();
    this.registeredTriggers.clear();
  }

  private async registerActiveTriggers(): Promise<void> {
    const triggers = await this.triggerRepo
      .createQueryBuilder('trigger')
      .innerJoin('trigger.automation', 'automation')
      .where('trigger.is_active = :active', { active: true })
      .andWhere('automation.status = :status', { status: AutomationStatus.ACTIVE })
      .getMany();

    for (const trigger of triggers) {
      await this.registerTrigger(trigger);
    }

    this.logger.log(`Registered ${triggers.length} triggers on startup`);
  }

  async registerTrigger(trigger: AutomationTriggerEntity): Promise<void> {
    const key = trigger.id;

    // Unregister existing if any
    await this.unregisterTrigger(trigger);

    try {
      switch (trigger.trigger_type) {
        case TriggerType.SCHEDULE:
        case TriggerType.RECURRING:
          await this.registerScheduleTrigger(trigger);
          break;
        case TriggerType.EVENT:
          await this.registerEventTrigger(trigger);
          break;
        case TriggerType.WEBHOOK:
          await this.registerWebhookTrigger(trigger);
          break;
        case TriggerType.CONDITION:
          await this.registerConditionTrigger(trigger);
          break;
        default:
          this.logger.warn(`Unknown trigger type: ${trigger.trigger_type}`);
      }

      this.registeredTriggers.set(key, { trigger });
      this.logger.debug(`Registered trigger ${key} (${trigger.trigger_type})`);
    } catch (error) {
      this.logger.error(`Failed to register trigger ${key}:`, error);
      throw error;
    }
  }

  async unregisterTrigger(trigger: AutomationTriggerEntity): Promise<void> {
    const key = trigger.id;
    const registered = this.registeredTriggers.get(key);

    if (registered?.job) {
      registered.job.stop();
      this.cronJobs.delete(key);
    }

    // Remove event listener
    if (trigger.trigger_type === TriggerType.EVENT && trigger.event_type) {
      this.eventEmitter.removeAllListeners(`${trigger.event_type}:${key}`);
    }

    this.registeredTriggers.delete(key);
    this.logger.debug(`Unregistered trigger ${key}`);
  }

  private async registerScheduleTrigger(trigger: AutomationTriggerEntity): Promise<void> {
    if (!trigger.schedule_cron) {
      throw new Error('Cron expression required for schedule trigger');
    }

    const timezone = trigger.schedule_timezone || 'UTC';

    const job = new CronJob(
      trigger.schedule_cron,
      async () => {
        await this.fireTrigger(trigger, { source: 'schedule', timestamp: new Date() });
      },
      null,
      true,
      timezone,
    );

    this.cronJobs.set(trigger.id, job);
    this.registeredTriggers.set(trigger.id, { trigger, job });

    // Calculate next fire time
    const nextFire = job.nextDate();
    if (nextFire) {
      await this.triggerRepo.update(trigger.id, { next_fire_at: nextFire.toJSDate() });
    }
  }

  private async registerEventTrigger(trigger: AutomationTriggerEntity): Promise<void> {
    if (!trigger.event_type) {
      throw new Error('Event type required for event trigger');
    }

    const eventName = `${trigger.event_type}:${trigger.id}`;

    this.eventEmitter.on(eventName, async (eventData: any) => {
      // Check filters
      if (this.matchesFilters(eventData, trigger.event_filters)) {
        await this.fireTrigger(trigger, eventData);
      }
    });
  }

  private async registerWebhookTrigger(trigger: AutomationTriggerEntity): Promise<void> {
    if (!trigger.webhook_path) {
      throw new Error('Webhook path required for webhook trigger');
    }

    // Webhook registration would be handled by the webhook controller
    // Here we just store the path for reference
    this.registeredTriggers.set(trigger.id, {
      trigger,
      webhookPath: trigger.webhook_path,
    });
  }

  private async registerConditionTrigger(trigger: AutomationTriggerEntity): Promise<void> {
    // Condition triggers are evaluated periodically or on related events
    // For now, register as a frequent schedule
    if (!trigger.schedule_cron) {
      trigger.schedule_cron = '*/5 * * * *'; // Every 5 minutes default
    }

    await this.registerScheduleTrigger(trigger);
  }

  private async fireTrigger(
    trigger: AutomationTriggerEntity,
    eventData: any,
  ): Promise<void> {
    this.logger.debug(`Firing trigger ${trigger.id} for automation ${trigger.automation_id}`);

    // Update fire count and last fired
    await this.triggerRepo.update(trigger.id, {
      fire_count: trigger.fire_count + 1,
      last_fired_at: new Date(),
    });

    // Calculate next fire time for scheduled triggers
    if (trigger.trigger_type === TriggerType.SCHEDULE || trigger.trigger_type === TriggerType.RECURRING) {
      const job = this.cronJobs.get(trigger.id);
      if (job) {
        const nextFire = job.nextDate();
        if (nextFire) {
          await this.triggerRepo.update(trigger.id, { next_fire_at: nextFire.toJSDate() });
        }
      }
    }

    // Get automation and execute
    const automation = await this.automationRepo.findOne({
      where: { id: trigger.automation_id },
    });

    if (!automation) {
      this.logger.warn(`Automation ${trigger.automation_id} not found for trigger ${trigger.id}`);
      return;
    }

    if (automation.status !== AutomationStatus.ACTIVE) {
      this.logger.debug(`Automation ${automation.id} not active, skipping trigger`);
      return;
    }

    // Emit event for execution service to pick up
    this.eventEmitter.emit('automation.trigger', {
      automation_id: automation.id,
      trigger_id: trigger.id,
      trigger_data: eventData,
      triggered_at: new Date(),
    });
  }

  private matchesFilters(eventData: any, filters: Record<string, any>): boolean {
    if (!filters || Object.keys(filters).length === 0) return true;

    for (const [key, expectedValue] of Object.entries(filters)) {
      const actualValue = this.getNestedValue(eventData, key);

      if (Array.isArray(expectedValue)) {
        if (!expectedValue.includes(actualValue)) return false;
      } else if (typeof expectedValue === 'object' && expectedValue !== null) {
        // Support operators: { eq: value, ne: value, gt: value, lt: value, contains: value }
        if (expectedValue.eq !== undefined && actualValue !== expectedValue.eq) return false;
        if (expectedValue.ne !== undefined && actualValue === expectedValue.ne) return false;
        if (expectedValue.gt !== undefined && actualValue <= expectedValue.gt) return false;
        if (expectedValue.lt !== undefined && actualValue >= expectedValue.lt) return false;
        if (expectedValue.contains !== undefined && !String(actualValue).includes(expectedValue.contains)) return false;
        if (expectedValue.in !== undefined && !expectedValue.in.includes(actualValue)) return false;
      } else {
        if (actualValue !== expectedValue) return false;
      }
    }

    return true;
  }

  private getNestedValue(obj: any, path: string): any {
    return path.split('.').reduce((current, key) => current?.[key], obj);
  }

  // Method to emit events from other services
  async emitEvent(eventType: EventType, eventData: any): Promise<void> {
    this.eventEmitter.emit(`${eventType}`, eventData);
  }

  // Get registered triggers for an automation
  getRegisteredTriggers(automationId: string): RegisteredTrigger[] {
    return Array.from(this.registeredTriggers.values()).filter(
      (r) => r.trigger.automation_id === automationId,
    );
  }

  // Check if a trigger is registered
  isTriggerRegistered(triggerId: string): boolean {
    return this.registeredTriggers.has(triggerId);
  }
}