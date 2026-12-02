'use client';

import { useState } from 'react';
import {
  Card, CardContent, CardHeader, CardTitle,
  Tabs, TabsList, TabsTrigger, TabsContent,
  Table, TableHeader, TableBody, TableRow, TableCell, TableHead,
  Badge, Button, Input, Textarea, Label, Progress, ScrollArea,
  Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle,
  DialogDescription, DialogFooter, useToast,
} from '@/components/ui';
import {
  Database,
  Boxes,
  Cpu,
  FlaskConical,
  Plus,
  RefreshCw,
  Activity,
  CheckCircle,
  Play,
  Square,
  Eye,
  Loader2,
} from '@/components/icons/lucide-fallback';
import { useQuery, useMutation, useQueryClient } from '@/lib/hooks/useQuery';
import api from '@/lib/api';
import { format } from 'date-fns';

function StatusBadge({ status }: { status: string }) {
  const color = ['active', 'ready', 'completed', 'production'].includes(status) ? 'default'
    : ['failed', 'archived'].includes(status) ? 'destructive' : 'secondary';
  return <Badge variant={color as any}>{status}</Badge>;
}

export default function MLFeatureStorePage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState('features');
  const [showFeature, setShowFeature] = useState(false);
  const [showModel, setShowModel] = useState(false);

  const { data: features } = useQuery({
    queryKey: ['ml-store', 'features'],
    queryFn: () => api.get('/private/ml-feature-store/features').then(r => r.data),
  });
  const { data: datasets } = useQuery({
    queryKey: ['ml-store', 'datasets'],
    queryFn: () => api.get('/private/ml-feature-store/datasets').then(r => r.data),
  });
  const { data: models } = useQuery({
    queryKey: ['ml-store', 'models'],
    queryFn: () => api.get('/private/ml-feature-store/models').then(r => r.data),
  });
  const { data: runs } = useQuery({
    queryKey: ['ml-store', 'runs'],
    queryFn: () => api.get('/private/ml-feature-store/runs').then(r => r.data),
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['ml-store'] });
  const featureList = features || [];
  const datasetList = datasets || [];
  const modelList = models || [];
  const runList = runs || [];

  const endRun = useMutation({
    mutationFn: (id: string) => api.put(`/private/ml-feature-store/runs/${id}/end`, { status: 'completed' }),
    onSuccess: () => { toast({ title: 'Run completed' }); refresh(); },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">ML Feature Store & Model Registry</h1>
          <p className="text-muted-foreground">Governed features, training datasets, model lifecycle and experiment tracking</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={refresh}><RefreshCw className="h-4 w-4 mr-2" />Refresh</Button>
          <Dialog open={showFeature} onOpenChange={setShowFeature}>
            <DialogTrigger asChild><Button><Plus className="h-4 w-4 mr-2" />New Feature</Button></DialogTrigger>
            <FeatureDialog onClose={() => setShowFeature(false)} onSuccess={() => { refresh(); setShowFeature(false); }} />
          </Dialog>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <StatCard label="Features" value={featureList.length} icon={<Database className="h-5 w-5" />} />
        <StatCard label="Datasets" value={datasetList.length} icon={<Boxes className="h-5 w-5" />} />
        <StatCard label="Models" value={modelList.length} icon={<Cpu className="h-5 w-5" />} />
        <StatCard label="Experiment Runs" value={runList.length} icon={<FlaskConical className="h-5 w-5" />} />
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="features">Features</TabsTrigger>
          <TabsTrigger value="datasets">Datasets</TabsTrigger>
          <TabsTrigger value="models">Model Registry</TabsTrigger>
          <TabsTrigger value="runs">Experiments</TabsTrigger>
        </TabsList>

        <TabsContent value="features" className="space-y-4">
          <ScrollArea className="h-[520px]">
            <Table>
              <TableHeader><TableRow>
                <TableHead>Name</TableHead><TableHead>Type</TableHead>
                <TableHead className="text-center">Status</TableHead>
                <TableHead className="text-center">Serving</TableHead>
                <TableHead className="text-center">Usage</TableHead>
                <TableHead className="text-center">Last Computed</TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {featureList.map((f: any) => (
                  <TableRow key={f.id}>
                    <TableCell className="font-medium">{f.name} <span className="text-xs text-muted-foreground">v{f.version}</span></TableCell>
                    <TableCell><Badge variant="outline">{f.feature_type}</Badge></TableCell>
                    <TableCell className="text-center"><StatusBadge status={f.status} /></TableCell>
                    <TableCell className="text-center">{f.serving_mode}</TableCell>
                    <TableCell className="text-center">{f.usage_count}</TableCell>
                    <TableCell className="text-center text-sm text-muted-foreground">
                      {f.last_computed_at ? format(new Date(f.last_computed_at), 'MMM d, yyyy') : '-'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </ScrollArea>
        </TabsContent>

        <TabsContent value="datasets" className="space-y-4">
          <div className="flex justify-end">
            <Dialog open={showModel} onOpenChange={setShowModel}>
              <DialogTrigger asChild><Button><Plus className="h-4 w-4 mr-2" />Register Model</Button></DialogTrigger>
              <ModelDialog datasets={datasetList} onClose={() => setShowModel(false)} onSuccess={() => { refresh(); setShowModel(false); }} />
            </Dialog>
          </div>
          <ScrollArea className="h-[520px]">
            <Table>
              <TableHeader><TableRow>
                <TableHead>Name</TableHead><TableHead className="text-center">Status</TableHead>
                <TableHead className="text-center">Rows</TableHead>
                <TableHead className="text-center">Features</TableHead>
                <TableHead className="text-center">Size</TableHead>
                <TableHead className="text-center">Created</TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {datasetList.map((d: any) => (
                  <TableRow key={d.id}>
                    <TableCell className="font-medium">{d.name} <span className="text-xs text-muted-foreground">v{d.version}</span></TableCell>
                    <TableCell className="text-center"><StatusBadge status={d.status} /></TableCell>
                    <TableCell className="text-center">{d.statistics?.rowCount ?? '-'}</TableCell>
                    <TableCell className="text-center">{d.feature_ids?.length ?? 0}</TableCell>
                    <TableCell className="text-center">{d.size_bytes ? `${(d.size_bytes / 1024).toFixed(1)} KB` : '-'}</TableCell>
                    <TableCell className="text-center text-sm text-muted-foreground">{format(new Date(d.created_at), 'MMM d, yyyy')}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </ScrollArea>
        </TabsContent>

        <TabsContent value="models" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {modelList.map((m: any) => (
              <Card key={m.id}>
                <CardHeader><CardTitle className="text-base flex justify-between">
                  <span className="truncate">{m.name}</span><StatusBadge status={m.stage} />
                </CardTitle></CardHeader>
                <CardContent className="space-y-2">
                  <div className="flex justify-between text-sm"><span className="text-muted-foreground">Version</span><span>{m.version}</span></div>
                  <div className="flex justify-between text-sm"><span className="text-muted-foreground">Framework</span><span>{m.framework}</span></div>
                  <div className="flex justify-between text-sm"><span className="text-muted-foreground">Type</span><span>{m.model_type}</span></div>
                  {m.metrics && Object.keys(m.metrics).length > 0 && (
                    <div className="pt-2 border-t">
                      {Object.entries(m.metrics).slice(0, 3).map(([k, v]) => (
                        <div key={k} className="flex justify-between text-sm"><span className="text-muted-foreground">{k}</span><span>{String(v)}</span></div>
                      ))}
                    </div>
                  )}
                  {m.stage !== 'production' && m.stage !== 'archived' && (
                    <PromoteButton modelId={m.id} stage={m.stage} onDone={refresh} />
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="runs" className="space-y-4">
          <ScrollArea className="h-[520px]">
            <Table>
              <TableHeader><TableRow>
                <TableHead>Run</TableHead><TableHead className="text-center">Status</TableHead>
                <TableHead className="text-center">Duration</TableHead>
                <TableHead>Metrics</TableHead>
                <TableHead className="text-center">Started</TableHead>
                <TableHead />
              </TableRow></TableHeader>
              <TableBody>
                {runList.map((r: any) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-medium">{r.name}</TableCell>
                    <TableCell className="text-center"><StatusBadge status={r.status} /></TableCell>
                    <TableCell className="text-center">{r.duration_seconds ? `${r.duration_seconds}s` : '-'}</TableCell>
                    <TableCell className="max-w-[300px] truncate text-sm">
                      {r.metrics ? Object.entries(r.metrics).map(([k, v]) => `${k}: ${v}`).join(', ') : '-'}
                    </TableCell>
                    <TableCell className="text-center text-sm text-muted-foreground">
                      {format(new Date(r.created_at), 'MMM d, yyyy HH:mm')}
                    </TableCell>
                    <TableCell>
                      {r.status === 'running' && (
                        <Button variant="ghost" size="icon" onClick={() => endRun.mutate(r.id)} title="End Run">
                          <Square className="h-4 w-4" />
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </ScrollArea>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function StatCard({ label, value, icon }: { label: string; value: number; icon: React.ReactNode }) {
  return <Card><CardContent className="p-4">
    <div className="flex items-center justify-between">
      <div><p className="text-xs text-muted-foreground">{label}</p><p className="text-2xl font-bold">{value}</p></div>
      {icon}
    </div>
  </CardContent></Card>;
}

function PromoteButton({ modelId, stage, onDone }: { modelId: string; stage: string; onDone: () => void }) {
  const next = stage === 'development' ? 'staging' : 'production';
  const mutation = useMutation({
    mutationFn: () => api.put(`/private/ml-feature-store/models/${modelId}/stage`, { stage: next }),
    onSuccess: onDone,
  });
  return <Button variant="outline" size="sm" className="w-full mt-2" disabled={mutation.isPending} onClick={() => (mutation as any).mutate()}>
    {mutation.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Activity className="h-4 w-4 mr-2" />}
    Promote to {next}
  </Button>;
}

function FeatureDialog({ onClose, onSuccess }: { onClose: () => void; onSuccess: () => void }) {
  const [name, setName] = useState('');
  const [version, setVersion] = useState('1.0');
  const [type, setType] = useState('numeric');
  const [entityType, setEntityType] = useState('supplier');
  const [source, setSource] = useState('');
  const mutation = useMutation({
    mutationFn: (data: any) => api.post('/private/ml-feature-store/features', data),
    onSuccess,
  });
  return (
    <DialogContent>
      <DialogHeader><DialogTitle>Create Feature Definition</DialogTitle>
        <DialogDescription>Define a governed feature with its transformation source.</DialogDescription></DialogHeader>
      <div className="space-y-4 py-4">
        <div className="space-y-2"><Label>Name</Label><Input value={name} onChange={e => setName(e.target.value)} placeholder="e.g., supplier_avg_delivery_days" /></div>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2"><Label>Version</Label><Input value={version} onChange={e => setVersion(e.target.value)} /></div>
          <div className="space-y-2"><Label>Type</Label><Input value={type} onChange={e => setType(e.target.value)} placeholder="numeric" /></div>
        </div>
        <div className="space-y-2"><Label>Entity Type</Label><Input value={entityType} onChange={e => setEntityType(e.target.value)} /></div>
        <div className="space-y-2"><Label>Source Expression</Label><Textarea value={source} onChange={e => setSource(e.target.value)} rows={3} placeholder="SQL or expression" /></div>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button disabled={!name || mutation.isPending} onClick={() => mutation.mutate({
          name, version, feature_type: type, entity_type: entityType,
          transformation: { source: source || 'manual', expression: source },
        } as any)}>Create</Button>
      </DialogFooter>
    </DialogContent>
  );
}

function ModelDialog({ datasets, onClose, onSuccess }: { datasets: any[]; onClose: () => void; onSuccess: () => void }) {
  const [name, setName] = useState('');
  const [version, setVersion] = useState('1.0');
  const [framework, setFramework] = useState('sklearn');
  const [modelType, setModelType] = useState('classification');
  const [datasetId, setDatasetId] = useState('');
  const mutation = useMutation({
    mutationFn: (data: any) => api.post('/private/ml-feature-store/models', data),
    onSuccess,
  });
  return (
    <DialogContent>
      <DialogHeader><DialogTitle>Register Model</DialogTitle>
        <DialogDescription>Register a trained model in the central registry.</DialogDescription></DialogHeader>
      <div className="space-y-4 py-4">
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2"><Label>Name</Label><Input value={name} onChange={e => setName(e.target.value)} /></div>
          <div className="space-y-2"><Label>Version</Label><Input value={version} onChange={e => setVersion(e.target.value)} /></div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2"><Label>Framework</Label><Input value={framework} onChange={e => setFramework(e.target.value)} /></div>
          <div className="space-y-2"><Label>Type</Label><Input value={modelType} onChange={e => setModelType(e.target.value)} /></div>
        </div>
        <div className="space-y-2"><Label>Dataset ID (optional)</Label><Input value={datasetId} onChange={e => setDatasetId(e.target.value)} placeholder="UUID" /></div>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button disabled={!name || mutation.isPending} onClick={() => mutation.mutate({
          name, version, framework, model_type: modelType, dataset_id: datasetId || undefined,
        })}>Register</Button>
      </DialogFooter>
    </DialogContent>
  );
}