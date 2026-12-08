import {
  Injectable,
  NotFoundException,
  BadRequestException,
  forwardRef,
  Inject,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThan, LessThan } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { WebhookRetry } from './entities/webhook-retry.entity';
import { WebhookDeadLetter } from './entities/webhook-dead-letter.entity';
import { WebhookCircuit } from './entities/webhook-circuit.entity';
import { WebhookRetryStatus } from './entities/webhook-retry.entity';
import { DeadLetterStatus } from './entities/webhook-dead-letter.entity';
import { CircuitState } from './entities/webhook-circuit.entity';

export interface DeliveryAttempt {
  organization_id: string;
  endpoint_url: string;
  event_type: string;
  payload: Record<string, unknown>;
  max_attempts?: number;
}

@Injectable()
export class WebhookReliabilityService {
  constructor(
    @InjectRepository(WebhookRetry)
    private readonly retryRepository: Repository<WebhookRetry>,
    @InjectRepository(WebhookDeadLetter)
    private readonly deadLetterRepository: Repository<WebhookDeadLetter>,
    @InjectRepository(WebhookCircuit)
    private readonly circuitRepository: Repository<WebhookCircuit>,
    @Inject(forwardRef(() => AuditService))
    private readonly auditService: AuditService,
  ) {}

  async recordAttempt(data: DeliveryAttempt): Promise<WebhookRetry> {
    const circuit = await this.ensureCircuit(data.endpoint_url);

    // Circuit open => fast-fail to dead letter
    if (circuit.state === 'open') {
      const now = new Date();
      if (
        circuit.opened_at &&
        now.getTime() - circuit.opened_at.getTime() <
          circuit.timeout_seconds * 1000
      ) {
        const dl = await this.toDeadLetter({
          organization_id: data.organization_id,
          endpoint_url: data.endpoint_url,
          event_type: data.event_type,
          payload: data.payload,
          attempts: 0,
          last_error: 'circuit_open',
          last_response_status: 0,
        });
        await this.auditService.log({
          action: 'webhook.circuit_open_fast_fail',
          resource_type: 'webhook_dead_letter',
          resource_id: dl.id,
          metadata: { endpoint: data.endpoint_url, event_type: data.event_type },
        });
        return null as unknown as WebhookRetry;
      }
      // Half-open trial allowed
      circuit.state = 'half_open';
      circuit.half_open_at = now;
      await this.circuitRepository.save(circuit);
    }

    const retry = this.retryRepository.create({
      organization_id: data.organization_id,
      endpoint_url: data.endpoint_url,
      event_type: data.event_type,
      payload: data.payload,
      attempt: 1,
      max_attempts: data.max_attempts ?? 5,
      status: 'pending',
      next_retry_at: new Date(Date.now() + this.backoffMs(1)),
      last_error: '',
    });
    const saved = await this.retryRepository.save(retry);

    await this.auditService.log({
      action: 'webhook.attempt_recorded',
      resource_type: 'webhook_retry',
      resource_id: saved.id,
      metadata: {
        endpoint: data.endpoint_url,
        event_type: data.event_type,
        attempt: saved.attempt,
      },
    });
    return saved;
  }

  async markSent(retryId: string, responseStatus: number, responseBody: string): Promise<void> {
    const retry = await this.retryRepository.findOneBy({ id: retryId });
    if (!retry) throw new NotFoundException(`Webhook retry ${retryId} not found`);
    retry.status = 'sent';
    retry.response_status_code = responseStatus;
    retry.response_body = responseBody;
    retry.updated_at = new Date();
    await this.retryRepository.save(retry);

    const circuit = await this.circuitRepository.findOneBy({
      endpoint_url: retry.endpoint_url,
    });
    if (circuit) {
      this.recordCircuitOutcome(circuit, true);
      await this.circuitRepository.save(circuit);
    }
  }

  async markFailed(retryId: string, error: string, responseStatus?: number): Promise<void> {
    const retry = await this.retryRepository.findOneBy({ id: retryId });
    if (!retry) throw new NotFoundException(`Webhook retry ${retryId} not found`);

    retry.attempt += 1;
    retry.last_error = error ?? '';
    if (responseStatus !== undefined) retry.response_status_code = responseStatus;
    retry.updated_at = new Date();

    if (retry.attempt >= retry.max_attempts) {
      retry.status = 'dead_lettered';
      await this.retryRepository.save(retry);
      await this.toDeadLetter({
        organization_id: retry.organization_id,
        endpoint_url: retry.endpoint_url,
        event_type: retry.event_type,
        payload: retry.payload,
        attempts: retry.attempt,
        last_error: error,
        last_response_status: responseStatus ?? 0,
      });
      const circuit = await this.circuitRepository.findOneBy({
        endpoint_url: retry.endpoint_url,
      });
      if (circuit) {
        this.recordCircuitOutcome(circuit, false);
        await this.circuitRepository.save(circuit);
      }
      await this.auditService.log({
        action: 'webhook.dead_lettered',
        resource_type: 'webhook_dead_letter',
        resource_id: retry.id,
        metadata: { endpoint: retry.endpoint_url, event_type: retry.event_type },
      });
      return;
    }

    retry.status = 'pending';
    retry.next_retry_at = new Date(Date.now() + this.backoffMs(retry.attempt));
    await this.retryRepository.save(retry);

    const circuit = await this.circuitRepository.findOneBy({
      endpoint_url: retry.endpoint_url,
    });
    if (circuit) {
      this.recordCircuitOutcome(circuit, false);
      await this.circuitRepository.save(circuit);
    }
  }

  private recordCircuitOutcome(circuit: WebhookCircuit, success: boolean): void {
    if (circuit.state === 'half_open') {
      if (success) {
        circuit.successes += 1;
        if (circuit.successes >= circuit.success_threshold) {
          circuit.state = 'closed';
          circuit.failures = 0;
          circuit.successes = 0;
          circuit.opened_at = null;
          circuit.half_open_at = null;
        }
      } else {
        circuit.state = 'open';
        circuit.opened_at = new Date();
        circuit.failures += 1;
        circuit.successes = 0;
        circuit.half_open_at = null;
      }
      return;
    }
    if (success) {
      circuit.successes += 1;
      circuit.failures = Math.max(0, circuit.failures - 1);
    } else {
      circuit.failures += 1;
      circuit.successes = 0;
      circuit.last_failure_at = new Date();
      if (circuit.state === 'closed' && circuit.failures >= circuit.failure_threshold) {
        circuit.state = 'open';
        circuit.opened_at = new Date();
      }
    }
  }

  private async ensureCircuit(endpointUrl: string): Promise<WebhookCircuit> {
    let circuit = await this.circuitRepository.findOneBy({ endpoint_url: endpointUrl });
    if (!circuit) {
      circuit = this.circuitRepository.create({
        endpoint_url: endpointUrl,
        state: 'closed',
        failures: 0,
        successes: 0,
        failure_threshold: 5,
        success_threshold: 3,
        timeout_seconds: 60,
      });
      return this.circuitRepository.save(circuit);
    }
    return circuit;
  }

  async listDueRetries(limit = 100): Promise<WebhookRetry[]> {
    const now = new Date();
    return this.retryRepository.find({
      where: {
        status: 'pending',
        next_retry_at: LessThan(now),
      },
      order: { next_retry_at: 'ASC' },
      take: limit,
    });
  }

  async listDeadLetters(organization_id: string): Promise<WebhookDeadLetter[]> {
    return this.deadLetterRepository.find({
      where: { organization_id },
      order: { created_at: 'DESC' },
    });
  }

  async replayDeadLetter(id: string, organization_id: string): Promise<WebhookDeadLetter> {
    const dl = await this.deadLetterRepository.findOne({
      where: { id, organization_id },
    });
    if (!dl) throw new NotFoundException(`Dead letter ${id} not found`);
    if (dl.status !== 'pending_review') {
      throw new BadRequestException(`Dead letter ${id} already ${dl.status}`);
    }
    dl.status = 'replayed';
    dl.replayed_at = new Date();
    dl.replayed_by = organization_id ? null : undefined;
    const saved = await this.deadLetterRepository.save(dl);
    await this.auditService.log({
      action: 'webhook.dead_letter.replayed',
      resource_type: 'webhook_dead_letter',
      resource_id: saved.id,
      metadata: { endpoint: dl.endpoint_url, event_type: dl.event_type },
    });
    return saved;
  }

  async discardDeadLetter(id: string, organization_id: string): Promise<WebhookDeadLetter> {
    const dl = await this.deadLetterRepository.findOne({
      where: { id, organization_id },
    });
    if (!dl) throw new NotFoundException(`Dead letter ${id} not found`);
    dl.status = 'discarded';
    const saved = await this.deadLetterRepository.save(dl);
    await this.auditService.log({
      action: 'webhook.dead_letter.discarded',
      resource_type: 'webhook_dead_letter',
      resource_id: saved.id,
    });
    return saved;
  }

  async listCircuits(): Promise<WebhookCircuit[]> {
    return this.circuitRepository.find({ order: { endpoint_url: 'ASC' } });
  }

  async getCircuit(endpointUrl: string): Promise<WebhookCircuit> {
    const circuit = await this.circuitRepository.findOneBy({ endpoint_url: endpointUrl });
    if (!circuit) throw new NotFoundException(`Circuit for ${endpointUrl} not found`);
    return circuit;
  }

  private backoffMs(attempt: number): number {
    // Exponential backoff: 1s, 4s, 16s, 64s, 256s capped at 1 hour
    const ms = Math.pow(4, attempt - 1) * 1000;
    return Math.min(ms, 3600 * 1000);
  }

  private async toDeadLetter(data: {
    organization_id: string;
    endpoint_url: string;
    event_type: string;
    payload: Record<string, unknown>;
    attempts: number;
    last_error: string;
    last_response_status: number;
  }): Promise<WebhookDeadLetter> {
    const dl = this.deadLetterRepository.create({
      organization_id: data.organization_id,
      endpoint_url: data.endpoint_url,
      event_type: data.event_type,
      payload: data.payload,
      attempts: data.attempts,
      last_error: data.last_error,
      last_response_status: data.last_response_status,
      status: 'pending_review',
    });
    return this.deadLetterRepository.save(dl);
  }
}
