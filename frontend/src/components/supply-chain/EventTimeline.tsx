"use client";

import { SupplyChainEvent, EventType, EventPriority } from '@/lib/supply-chain-orchestration';

interface EventTimelineProps {
  events: Array<{
    id: string;
    sourceNodeId: string;
    eventType: EventType;
    priority: EventPriority;
    status: 'open' | 'acknowledged' | 'resolved' | 'escalated' | 'closed';
    createdAt: Date;
  }>;
}

export function EventTimeline({ events }: EventTimelineProps) {
  const sortedEvents = [...events].sort((a, b) => 
    new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  if (sortedEvents.length === 0) {
    return (
      <div className="text-center py-8">
        <p className="text-muted-foreground">No events recorded in the system</p>
      </div>
    );
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'open': return 'bg-red-100 text-red-800 dark:bg-red-900';
      case 'acknowledged': return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900';
      case 'resolved': return 'bg-green-100 text-green-800 dark:bg-green-900';
      case 'escalated': return 'bg-orange-100 text-orange-800 dark:bg-orange-900';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getPriorityColor = (priority: EventPriority) => {
    switch (priority) {
      case 'critical': return 'bg-red-500';
      case 'high': return 'bg-orange-500';
      case 'medium': return 'bg-yellow-500';
      case 'low': return 'bg-green-500';
      default: return 'bg-gray-500';
    }
  };

  const getEventTypeName = (eventType: EventType) => {
    return eventType.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  };

  return (
    <div className="space-y-3">
      {sortedEvents.slice(0, 20).map((event, index) => (
        <div key={event.id} className="relative">
          <div className="absolute left-0 top-6 bottom-0 w-px bg-gray-200 dark:bg-gray-700" />
          
          <div className="flex items-start gap-4 pt-4">
            <div className="flex-shrink-0">
              <span 
                className={`w-3 h-3 rounded-full ${getPriorityColor(event.priority)}`}
                aria-label={`${event.priority} priority`}
              />
            </div>
            
            <div className="flex-1 min-w-0 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-4">
              <div className="flex items-center justify-between mb-2">
                <h4 className="font-medium text-sm">
                  {getEventTypeName(event.eventType)}
                </h4>
                <div className="flex gap-2">
                  <Badge color={event.priority}>
                    {event.priority.charAt(0).toUpperCase() + event.priority.slice(1)}
                  </Badge>
                  <Badge variant={event.status}>
                    {event.status.charAt(0).toUpperCase() + event.status.slice(1)}
                  </Badge>
                </div>
              </div>
              
              <p className="text-sm text-muted-foreground mb-2">
                {new Date(event.createdAt).toLocaleString()}
              </p>
              
              <div className="text-xs text-muted-foreground">
                Source Node: {event.sourceNodeId.slice(0, 8)}...
              </div>
            </div>
          </div>
        </div>
      ))}
      
      {events.length > 20 && (
        <button className="w-full py-2 text-sm text-blue-600 hover:text-blue-700">
          Load more events
        </button>
      )}
    </div>
  );
}

function Badge({ 
  color, 
  variant, 
  children 
}: { 
  color?: EventPriority;
  variant?: 'open' | 'acknowledged' | 'resolved' | 'escalated' | 'closed';
  children: React.ReactNode;
}) {
  const colorClasses = {
    critical: 'bg-red-500/10 text-red-700 dark:text-red-300',
    high: 'bg-orange-500/10 text-orange-700 dark:text-orange-300',
    medium: 'bg-yellow-500/10 text-yellow-700 dark:text-yellow-300',
    low: 'bg-green-500/10 text-green-700 dark:text-green-300',
  };

  const variantClasses = {
    open: 'bg-red-500/10 text-red-700 dark:text-red-300',
    acknowledged: 'bg-yellow-500/10 text-yellow-700 dark:text-yellow-300',
    resolved: 'bg-green-500/10 text-green-700 dark:text-green-300',
    escalated: 'bg-orange-500/10 text-orange-700 dark:text-orange-300',
    closed: 'bg-gray-500/10 text-gray-700 dark:text-gray-300',
  };

  const classes = color 
    ? colorClasses[color] 
    : (variant ? variantClasses[variant] : 'bg-gray-100 text-gray-800');

  return (
    <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${classes}`}>
      {children}
    </span>
  );
}