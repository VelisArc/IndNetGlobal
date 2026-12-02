"use client";

import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Loader2, Plus, Search, Network } from '@/components/icons/lucide-fallback';
import { scoListNodes, scoListEvents, scoListOrchestrations, SupplyChainNode, SupplyChainEvent, SupplyChainOrchestration } from '@/lib/supply-chain-orchestration';
import { useOrganization } from '@/hooks/useOrganization';
import { NodeVisualization } from './NodeVisualization';
import { EventTimeline } from './EventTimeline';
import { OrchestrationBuilder } from './OrchestrationBuilder';

interface DashboardData {
  nodes: SupplyChainNode[];
  events: SupplyChainEvent[];
  orchestrations: SupplyChainOrchestration[];
  loading: boolean;
  error?: string;
}

export function SupplyChainOrchestrationDashboard() {
  const { organizationId } = useOrganization();
  const [data, setData] = useState<DashboardData>({
    nodes: [],
    events: [],
    orchestrations: [],
    loading: true,
  });

  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState('overview');
  const [showBuilder, setShowBuilder] = useState(false);

  useEffect(() => {
    if (!organizationId) return;

    const fetchData = async () => {
      setData(prev => ({ ...prev, loading: true }));

      try {
        const [nodesRes, eventsRes, orchestrationsRes] = await Promise.allSettled([
          scoListNodes(organizationId, { limit: 50 }),
          scoListEvents(organizationId, { limit: 20 }),
          scoListOrchestrations(organizationId, { limit: 10 }),
        ]);

        setData({
          nodes: nodesRes.status === 'fulfilled' ? nodesRes.value.data : [],
          events: eventsRes.status === 'fulfilled' ? eventsRes.value.data : [],
          orchestrations: orchestrationsRes.status === 'fulfilled' ? orchestrationsRes.value.data : [],
          loading: false,
        });
      } catch (error) {
        console.error('Failed to fetch supply chain data:', error);
        setData(prev => ({ ...prev, loading: false, error: 'Failed to load data' }));
      }
    };

    fetchData();
  }, [organizationId]);

  const filteredNodes = data.nodes.filter(node =>
    node.nodeName.toLowerCase().includes(searchTerm.toLowerCase()) ||
    node.nodeId.toLowerCase().includes(searchTerm.toLowerCase())
  );

  if (data.loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  const activeNodeCount = data.nodes.filter(n => n.status === 'active').length;
  const criticalEventCount = data.events.filter(e => e.priority === 'critical' && e.status === 'open').length;
  const activeOrchestrationCount = data.orchestrations.filter(o => o.status === 'active').length;

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Supply Chain Orchestration</h1>
          <p className="text-muted-foreground">
            Visualize, monitor, and orchestrate your multi-tier supply chain
          </p>
        </div>
        <div className="flex gap-2">
          <div className="relative">
            <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search nodes..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="pl-10 w-64"
            />
          </div>
          <Button onClick={() => setShowBuilder(true)}>
            <Plus className="h-4 w-4 mr-2" />
            Create Orchestration
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Active Nodes</CardTitle>
            <Network className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{activeNodeCount}</div>
            <p className="text-xs text-muted-foreground">
              {filteredNodes.length} total nodes
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Active Orchestrations</CardTitle>
            <Loader2 className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{activeOrchestrationCount}</div>
            <p className="text-xs text-muted-foreground">
              {data.orchestrations.length} total orchestrations
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Critical Events</CardTitle>
            <Badge variant="destructive">{criticalEventCount}</Badge>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{criticalEventCount}</div>
            <p className="text-xs text-muted-foreground">
              {data.events.filter(e => e.status === 'open').length} open events
            </p>
          </CardContent>
        </Card>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="visualization">Visualization</TabsTrigger>
          <TabsTrigger value="events">Events</TabsTrigger>
          <TabsTrigger value="orchestrations">Orchestrations</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle>Recent Events</CardTitle>
                <CardDescription>Latest supply chain events</CardDescription>
              </CardHeader>
              <CardContent>
                {data.events.slice(0, 5).map(event => (
                  <div key={event.id} className="border-b py-2 last:border-b-0">
                    <div className="flex items-center justify-between">
                      <Badge variant={event.priority === 'critical' ? 'destructive' : 'outline'}>
                        {event.eventType.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')}
                      </Badge>
                      <span className="text-xs text-muted-foreground">
                        {new Date(event.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-sm mt-1">{event.payload?.description || 'No description'}</p>
                  </div>
                ))}
                {data.events.length === 0 && (
                  <p className="text-sm text-muted-foreground">No events recorded</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Active Orchestrations</CardTitle>
                <CardDescription>Currently running workflows</CardDescription>
              </CardHeader>
              <CardContent>
                {data.orchestrations.filter(o => o.status === 'active').slice(0, 5).map(o => (
                  <div key={o.id} className="border-b py-2 last:border-b-0">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-medium">{o.name}</p>
                        <p className="text-xs text-muted-foreground">{o.description}</p>
                      </div>
                      <Badge>Active</Badge>
                    </div>
                  </div>
                ))}
                {data.orchestrations.filter(o => o.status === 'active').length === 0 && (
                  <p className="text-sm text-muted-foreground">No active orchestrations</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Recent Nodes</CardTitle>
                <CardDescription>Recently added supplier nodes</CardDescription>
              </CardHeader>
              <CardContent>
                {filteredNodes.slice(0, 5).map(node => (
                  <div key={node.id} className="border-b py-2 last:border-b-0">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-medium">{node.nodeName}</p>
                        <p className="text-xs text-muted-foreground">{node.nodeType}</p>
                      </div>
                      <Badge variant={getStatusVariant(node.status)}>{node.status}</Badge>
                    </div>
                  </div>
                ))}
                {filteredNodes.length === 0 && (
                  <p className="text-sm text-muted-foreground">No nodes found</p>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="visualization">
          <Card className="h-full">
            <CardHeader>
              <CardTitle>Supply Chain Network</CardTitle>
              <CardDescription>Multi-tier visualization of your supply chain</CardDescription>
            </CardHeader>
            <CardContent>
              <NodeVisualization nodes={filteredNodes} events={data.events} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="events">
          <Card className="h-full">
            <CardHeader>
              <CardTitle>Event Timeline</CardTitle>
              <CardDescription>Supply chain events and their status</CardDescription>
            </CardHeader>
            <CardContent>
              <EventTimeline events={data.events} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="orchestrations">
          <Card className="h-full">
            <CardHeader>
              <CardTitle>Orchestration Builder</CardTitle>
              <CardDescription>Visual workflow editor for supply chain automation</CardDescription>
            </CardHeader>
            <CardContent>
              {data.orchestrations.length > 0 ? (
                <div className="space-y-4">
                  {data.orchestrations.map(o => (
                    <div key={o.id} className="border rounded-lg p-4">
                      <div className="flex items-center justify-between mb-2">
                        <h3 className="font-medium">{o.name}</h3>
                        <Badge variant={getOrchestrationStatus(o.status)}>
                          {o.status}
                        </Badge>
                      </div>
                      <p className="text-sm text-muted-foreground mb-2">{o.description}</p>
                      <div className="flex gap-2">
                        {o.status === 'draft' && (
                          <Button size="sm">Start</Button>
                        )}
                        {['active', 'paused'].includes(o.status) && (
                          <Button size="sm" variant="outline">Pause</Button>
                        )}
                        {o.status === 'active' && (
                          <Button size="sm" variant="outline">Stop</Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-8">
                  <p className="text-muted-foreground mb-4">No orchestrations defined yet</p>
                  <Button onClick={() => setShowBuilder(true)}>
                    <Plus className="h-4 w-4 mr-2" />
                    Create Your First Orchestration
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function getStatusVariant(status: SupplyChainNode['status']): 'default' | 'secondary' | 'destructive' | 'outline' {
  switch (status) {
    case 'active': return 'default';
    case 'degraded': return 'destructive';
    case 'critical': return 'destructive';
    case 'suspended': return 'outline';
    case 'inactive': return 'secondary';
    default: return 'default';
  }
}

function getOrchestrationStatus(status: SupplyChainOrchestration['status']): 'default' | 'secondary' | 'destructive' | 'outline' {
  switch (status) {
    case 'active': return 'default';
    case 'completed': return 'secondary';
    case 'failed': return 'destructive';
    case 'paused':
    case 'stopped': return 'outline';
    default: return 'outline';
  }
}