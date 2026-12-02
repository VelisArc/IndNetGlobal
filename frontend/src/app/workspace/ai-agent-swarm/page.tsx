'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Plus,
  RefreshCw,
  Bot,
  Network,
  BarChart3,
  Users,
  CircleCheck,
  AlertCircle,
  Loader2,
  X,
  Trash2,
  Edit3,
  Play,
  Pause,
  Zap,
  ShieldCheck,
} from '@/components/icons/lucide-fallback';
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  CardFooter,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Toaster, toast } from 'sonner';
import { apiErrorMessage } from '@/lib/api';
import { aiAgentSwarmApi, type AgentSwarm } from '@/lib/ai-agent-swarm';

type Tab = 'swarms' | 'agents' | 'tasks' | 'dashboard';

const TABS: Array<{ key: Tab; label: string }> = [
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'swarms', label: 'Swarms' },
  { key: 'agents', label: 'Agents' },
  { key: 'tasks', label: 'Tasks' },
];

const STATUS_COLORS: Record<string, string> = {
  draft: 'bg-gray-100 text-gray-700',
  active: 'bg-green-100 text-green-700',
  paused: 'bg-amber-100 text-amber-700',
  scaling: 'bg-blue-100 text-blue-700',
  degraded: 'bg-orange-100 text-orange-700',
  stopped: 'bg-red-100 text-red-700',
  archived: 'bg-slate-100 text-slate-700',
};

const TOPOLOGY_LABELS: Record<string, string> = {
  star: 'Star',
  mesh: 'Mesh',
  ring: 'Ring',
  hierarchical: 'Hierarchical',
  swarm: 'Swarm',
  adaptive: 'Adaptive',
};

function fmtDate(value?: string | null): string {
  if (!value) return '—';
  try {
    return new Date(value).toLocaleString();
  } catch {
    return '—';
  }
}

export default function AiAgentSwarmPage() {
  const [tab, setTab] = useState<Tab>('dashboard');
  const [swarms, setSwarms] = useState<AgentSwarm[]>([]);
  const [loading, setLoading] = useState(false);
  const [creatingSwarm, setCreatingSwarm] = useState(false);
  const [swarmForm, setSwarmForm] = useState<{
    name: string;
    description: string;
    topology: string;
    minAgents: number;
    maxAgents: number;
    targetAgentCount: number;
  }>({
    name: '',
    description: '',
    topology: 'swarm',
    minAgents: 1,
    maxAgents: 5,
    targetAgentCount: 3,
  });

  const loadSwarms = useCallback(async () => {
    setLoading(true);
    try {
      const res = await aiAgentSwarmApi.listSwarms();
      setSwarms(res.swarms);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to load swarms'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSwarms();
  }, [loadSwarms]);

  const handleCreateSwarm = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingSwarm(true);
    try {
      await aiAgentSwarmApi.createSwarm({
        name: swarmForm.name,
        description: swarmForm.description || undefined,
        topology: swarmForm.topology as any,
        minAgents: swarmForm.minAgents,
        maxAgents: swarmForm.maxAgents,
        targetAgentCount: swarmForm.targetAgentCount,
      });
      toast.success('Swarm created');
      setSwarmForm({
        name: '',
        description: '',
        topology: 'swarm',
        minAgents: 1,
        maxAgents: 5,
        targetAgentCount: 3,
      });
      await loadSwarms();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to create swarm'));
    } finally {
      setCreatingSwarm(false);
    }
  };

  const handleDeleteSwarm = async (id: string) => {
    if (!window.confirm('Delete this swarm?')) return;
    try {
      await aiAgentSwarmApi.deleteSwarm(id);
      toast.success('Swarm deleted');
      await loadSwarms();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to delete swarm'));
    }
  };

  return (
    <div className="space-y-6">
      <Toaster />
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">AI Agent Swarm</h1>
          <p className="text-muted-foreground">
            Distributed multi-agent orchestration with consensus-based
            decision making, task decomposition and swarm health monitoring.
          </p>
        </div>
        <div className="flex gap-2">
          {TABS.map((t) => (
            <Button
              key={t.key}
              variant={tab === t.key ? 'default' : 'outline'}
              size="sm"
              onClick={() => setTab(t.key)}
            >
              {t.label}
            </Button>
          ))}
        </div>
      </div>

      {tab === 'dashboard' && (
        <DashboardCard swarms={swarms} loading={loading} />
      )}

      {tab === 'swarms' && (
        <SwarmListCard
          swarms={swarms}
          loading={loading}
          onDelete={handleDeleteSwarm}
        />
      )}

      {tab === 'swarms' && (
        <CreateSwarmCard
          form={swarmForm}
          setForm={setSwarmForm}
          creating={creatingSwarm}
          onSubmit={handleCreateSwarm}
        />
      )}
    </div>
  );
}

function DashboardCard({
  swarms,
  loading,
}: {
  swarms: AgentSwarm[];
  loading: boolean;
}) {
  const activeSwarms = swarms.filter((s) => s.status === 'active').length;
  const totalTasks = swarms.reduce((sum, s) => sum + s.total_tasks, 0);
  const totalCompleted = swarms.reduce(
    (sum, s) => sum + s.completed_tasks,
    0,
  );
  const totalFailed = swarms.reduce((sum, s) => sum + s.failed_tasks, 0);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <BarChart3 className="w-5 h-5" /> Swarm Dashboard
        </CardTitle>
      </CardHeader>
      <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardContent className="flex flex-col items-start gap-2">
            <div className="text-xs font-medium text-muted-foreground">
              Total Swarms
            </div>
            <div className="text-2xl font-bold">{swarms.length}</div>
            <div className="text-xs text-muted-foreground mt-2">
              {activeSwarms} active
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex flex-col items-start gap-2">
            <div className="text-xs font-medium text-muted-foreground">
              Total Tasks
            </div>
            <div className="text-2xl font-bold">{totalTasks}</div>
            <div className="text-xs text-muted-foreground mt-2">
              {totalCompleted} completed · {totalFailed} failed
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex flex-col items-start gap-2">
            <div className="text-xs font-medium text-muted-foreground">
              Success Rate
            </div>
            <div className="text-2xl font-bold">
              {totalTasks > 0
                ? ((totalCompleted / totalTasks) * 100).toFixed(1) + '%'
                : '—'}
            </div>
            <div className="text-xs text-muted-foreground mt-2">
              Across all swarms
            </div>
          </CardContent>
        </Card>
      </CardContent>
    </Card>
  );
}

function SwarmListCard({
  swarms,
  loading,
  onDelete,
}: {
  swarms: AgentSwarm[];
  loading: boolean;
  onDelete: (id: string) => void;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Network className="w-5 h-5" /> Swarms
        </CardTitle>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="flex items-center gap-2 py-4">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span className="text-sm text-muted-foreground">Loading...</span>
          </div>
        ) : swarms.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            No swarms yet. Create your first swarm below.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b">
                  <th className="pb-3 font-medium">Name</th>
                  <th className="pb-3 font-medium">Topology</th>
                  <th className="pb-3 font-medium">Status</th>
                  <th className="pb-3 font-medium">Agents</th>
                  <th className="pb-3 font-medium">Tasks</th>
                  <th className="pb-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {swarms.map((s) => (
                  <tr key={s.id} className="border-b hover:bg-muted/50">
                    <td className="py-3">{s.name}</td>
                    <td className="py-3">
                      {TOPOLOGY_LABELS[s.topology] || s.topology}
                    </td>
                    <td className="py-3">
                      <Badge className={STATUS_COLORS[s.status]}>
                        {s.status}
                      </Badge>
                    </td>
                    <td className="py-3">
                      {s.agentCount ?? 0}/{s.target_agent_count}
                    </td>
                    <td className="py-3">
                      {s.completed_tasks}/{s.total_tasks}
                    </td>
                    <td className="py-3">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => onDelete(s.id)}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function CreateSwarmCard({
  form,
  setForm,
  creating,
  onSubmit,
}: {
  form: any;
  setForm: (v: any) => void;
  creating: boolean;
  onSubmit: (e: React.FormEvent) => void;
}) {
  const topologies = Object.entries(TOPOLOGY_LABELS).map(
    ([key, label]) => ({ value: key, label }),
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>Create New Swarm</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="flex flex-col gap-2">
            <Label>Swarm Name</Label>
            <Input
              value={form.name}
              onChange={(e) =>
                setForm({ ...form, name: e.target.value })
              }
              placeholder="e.g. Supplier Matching Swarm"
              required
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label>Description</Label>
            <Textarea
              value={form.description}
              onChange={(e) =>
                setForm({ ...form, description: e.target.value })
              }
              placeholder="What is this swarm for?"
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label>Topology</Label>
            <Select
              value={form.topology}
              onValueChange={(v: string) =>
                setForm({ ...form, topology: v })
              }
            >
              {topologies.map((t) => (
                <Select.Item key={t.value} value={t.value}>
                  {t.label}
                </Select.Item>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-2">
            <Label>Min Agents</Label>
            <Input
              type="number"
              value={form.minAgents}
              onChange={(e) =>
                setForm({ ...form, minAgents: Number(e.target.value) || 1 })
              }
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label>Max Agents</Label>
            <Input
              type="number"
              value={form.maxAgents}
              onChange={(e) =>
                setForm({ ...form, maxAgents: Number(e.target.value) || 3 })
              }
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label>Target Agents</Label>
            <Input
              type="number"
              value={form.targetAgentCount}
              onChange={(e) =>
                setForm({
                  ...form,
                  targetAgentCount: Number(e.target.value) || 3,
                })
              }
            />
          </div>
          <div className="md:col-span-3 flex gap-2">
            <Button type="submit" disabled={creating}>
              {creating ? 'Creating...' : 'Create Swarm'}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
