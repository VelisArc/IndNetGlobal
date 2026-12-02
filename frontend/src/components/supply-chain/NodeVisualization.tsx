"use client";

import { SupplyChainNode, SupplyChainEdge, EventType } from '@/lib/supply-chain-orchestration';

interface NodeVisualizationProps {
  nodes: SupplyChainNode[];
  events: Array<{
    id: string;
    sourceNodeId: string;
    eventType: EventType;
    priority: 'low' | 'medium' | 'high' | 'critical';
    status: 'open' | 'acknowledged' | 'resolved' | 'escalated' | 'closed';
    createdAt: Date;
  }>;
}

export function NodeVisualization({ nodes, events }: NodeVisualizationProps) {
  const activeNodes = nodes.filter(n => n.status === 'active');
  const edgeCount = nodes.reduce((sum, node) => sum + (node.outgoingEdges?.length || 0), 0);

  if (nodes.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <NetworkIcon className="h-12 w-12 text-muted-foreground mb-4" />
        <h3 className="font-medium mb-2">No nodes in visualization</h3>
        <p className="text-sm text-muted-foreground">
          Add supplier nodes to start building your supply chain map
        </p>
      </div>
    );
  }

  const nodeCountsByType = activeNodes.reduce((acc, node) => {
    acc[node.nodeType] = (acc[node.nodeType] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {Object.entries(nodeCountsByType).map(([type, count]) => (
          <div key={type} className="text-center p-4 border rounded-lg">
            <p className="text-2xl font-bold">{count}</p>
            <p className="text-sm text-muted-foreground capitalize">{type}</p>
          </div>
        ))}
      </div>

      <div className="bg-gray-50 dark:bg-gray-900 rounded-lg p-6">
        <h4 className="font-medium mb-4">Network Summary</h4>
        <div className="flex items-center justify-between text-sm">
          <span>Total Nodes</span>
          <span className="font-medium">{activeNodes.length}</span>
        </div>
        <div className="flex items-center justify-between text-sm mt-2">
          <span>Total Connections</span>
          <span className="font-medium">{edgeCount}</span>
        </div>
        <div className="flex items-center justify-between text-sm mt-2">
          <span>Open Events</span>
          <span className="font-medium">
            {events.filter(e => e.status === 'open').length}
          </span>
        </div>
      </div>
    </div>
  );
}

function NetworkIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="10" />
      <path d="M2 12h20" />
      <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
    </svg>
  );
}