import { Injectable } from '@nestjs/common';

export type AgentDeliveryHandler = (message: unknown) => void | Promise<void>;

/** In-process delivery registry used by the agent transport layer. */
@Injectable()
export class AgentCommunicationGateway {
  private readonly connections = new Map<string, Set<AgentDeliveryHandler>>();

  registerAgentConnection(agentId: string, handler: AgentDeliveryHandler): () => void {
    const handlers = this.connections.get(agentId) ?? new Set<AgentDeliveryHandler>();
    handlers.add(handler);
    this.connections.set(agentId, handlers);
    return () => this.unregisterAgentConnection(agentId, handler);
  }

  unregisterAgentConnection(agentId: string, handler?: AgentDeliveryHandler): void {
    if (!handler) {
      this.connections.delete(agentId);
      return;
    }
    const handlers = this.connections.get(agentId);
    handlers?.delete(handler);
    if (handlers?.size === 0) this.connections.delete(agentId);
  }

  async deliverToAgent(agentId: string, message: unknown): Promise<boolean> {
    const handlers = this.connections.get(agentId);
    if (!handlers?.size) return false;
    const results = await Promise.allSettled(Array.from(handlers, handler => handler(message)));
    return results.some(result => result.status === 'fulfilled');
  }
}
