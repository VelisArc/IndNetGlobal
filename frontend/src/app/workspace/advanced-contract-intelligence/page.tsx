'use client';

import { useState } from 'react';
import {
  Card, CardContent, CardHeader, CardTitle,
  Tabs, TabsList, TabsTrigger, TabsContent,
  Table, TableHeader, TableBody, TableRow, TableCell, TableHead,
  Badge, Button, Input, Textarea, Label, Progress, Separator,
  Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle,
  DialogDescription, DialogFooter, ScrollArea, Skeleton, useToast,
} from '@/components/ui';
import {
  FileSearch,
  ShieldAlert,
  ListChecks,
  Sparkles,
  GitCompare,
  BookOpen,
  Plus,
  RefreshCw,
  Eye,
  CheckCircle,
  XCircle,
  Loader2,
  Clock,
  AlertTriangle,
  Send,
  FileText,
} from '@/components/icons/lucide-fallback';
import { useQuery, useMutation, useQueryClient } from '@/lib/hooks/useQuery';
import api from '@/lib/api';
import { format } from 'date-fns';

const RiskColors: Record<string, string> = {
  critical: 'bg-red-500', high: 'bg-orange-500', medium: 'bg-yellow-500',
  low: 'bg-blue-500', none: 'bg-green-500',
};

function RiskBadge({ level }: { level: string }) {
  return <Badge className={`${RiskColors[level] || 'bg-gray-500'} text-white`}>{level}</Badge>;
}

function StatusBadge({ status }: { status: string }) {
  const color = status === 'completed' || status === 'approved' || status === 'complied'
    ? 'default' : status === 'failed' || status === 'rejected' || status === 'breached'
    ? 'destructive' : 'secondary';
  return <Badge variant={color as any}>{status.replace(/_/g, ' ')}</Badge>;
}

export default function AdvancedContractIntelligencePage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState('analyses');
  const [showAnalysis, setShowAnalysis] = useState(false);
  const [showGeneration, setShowGeneration] = useState(false);
  const [selected, setSelected] = useState<any>(null);

  const { data: analysesData, isLoading: analysesLoading } = useQuery({
    queryKey: ['contract-intel', 'analyses'],
    queryFn: () => api.get('/private/contract-intelligence/analyses').then(r => r.data),
  });
  const { data: obligationsData } = useQuery({
    queryKey: ['contract-intel', 'obligations'],
    queryFn: () => api.get('/private/contract-intelligence/obligations').then(r => r.data),
  });
  const { data: generationsData } = useQuery({
    queryKey: ['contract-intel', 'generations'],
    queryFn: () => api.get('/private/contract-intelligence/generations').then(r => r.data),
  });
  const { data: clausesData } = useQuery({
    queryKey: ['contract-intel', 'clauses'],
    queryFn: () => api.get('/private/contract-intelligence/clauses').then(r => r.data),
  });

  const analyses = analysesData?.items || [];
  const obligations = obligationsData || [];
  const generations = generationsData || [];
  const clauses = clausesData || [];

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['contract-intel'] });

  const stats = {
    totalAnalyses: analyses.length,
    completedAnalyses: analyses.filter((a: any) => a.status === 'completed').length,
    highRisk: analyses.filter((a: any) => a.overall_risk_level === 'high' || a.overall_risk_level === 'critical').length,
    pendingObligations: obligations.filter((o: any) => o.status === 'pending' || o.status === 'in_progress').length,
    overdueObligations: obligations.filter((o: any) => o.due_date && new Date(o.due_date) < new Date() && o.status !== 'complied').length,
    libraryClauses: clauses.length,
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Advanced Contract Intelligence</h1>
          <p className="text-muted-foreground">AI-powered contract analysis, obligation tracking, generation and semantic comparison</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={refresh}><RefreshCw className="h-4 w-4 mr-2" />Refresh</Button>
          <Dialog open={showAnalysis} onOpenChange={setShowAnalysis}>
            <DialogTrigger asChild><Button><FileSearch className="h-4 w-4 mr-2" />Analyze Contract</Button></DialogTrigger>
            <AnalysisDialog onClose={() => setShowAnalysis(false)} onSuccess={() => { refresh(); setShowAnalysis(false); }} />
          </Dialog>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-6">
        <StatCard label="Analyses" value={stats.totalAnalyses} icon={<FileSearch className="h-5 w-5" />} />
        <StatCard label="Completed" value={stats.completedAnalyses} icon={<CheckCircle className="h-5 w-5 text-green-500" />} />
        <StatCard label="High Risk" value={stats.highRisk} icon={<ShieldAlert className="h-5 w-5 text-red-500" />} />
        <StatCard label="Pending Obligations" value={stats.pendingObligations} icon={<ListChecks className="h-5 w-5" />} />
        <StatCard label="Overdue" value={stats.overdueObligations} icon={<AlertTriangle className="h-5 w-5 text-orange-500" />} />
        <StatCard label="Library Clauses" value={stats.libraryClauses} icon={<BookOpen className="h-5 w-5" />} />
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="analyses">Contract Analyses</TabsTrigger>
          <TabsTrigger value="obligations">Obligations</TabsTrigger>
          <TabsTrigger value="generations">Generation</TabsTrigger>
          <TabsTrigger value="clauses">Clause Library</TabsTrigger>
        </TabsList>

        <TabsContent value="analyses" className="space-y-4">
          <ScrollArea className="h-[550px]">
            <Table>
              <TableHeader><TableRow>
                <TableHead>Contract</TableHead><TableHead>Status</TableHead>
                <TableHead className="text-center">Risk Level</TableHead>
                <TableHead className="text-center">Risk Score</TableHead>
                <TableHead className="text-center">Clauses</TableHead>
                <TableHead className="text-center">Obligations</TableHead>
                <TableHead className="text-center">Requested</TableHead>
                <TableHead />
              </TableRow></TableHeader>
              <TableBody>
                {analyses.map((a: any) => (
                  <TableRow key={a.id}>
                    <TableCell className="font-medium">{a.contract_title || a.contract_id}</TableCell>
                    <TableCell><StatusBadge status={a.status} /></TableCell>
                    <TableCell className="text-center">{a.overall_risk_level ? <RiskBadge level={a.overall_risk_level} /> : '-'}</TableCell>
                    <TableCell className="text-center">{a.overall_risk_score ?? '-'}</TableCell>
                    <TableCell className="text-center">{a.clause_count}</TableCell>
                    <TableCell className="text-center">{a.obligation_count}</TableCell>
                    <TableCell className="text-center text-sm text-muted-foreground">
                      {format(new Date(a.created_at), 'MMM d, yyyy')}
                    </TableCell>
                    <TableCell>
                      <Button variant="ghost" size="icon" onClick={() => setSelected(a)}><Eye className="h-4 w-4" /></Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </ScrollArea>
        </TabsContent>

        <TabsContent value="obligations" className="space-y-4">
          <ScrollArea className="h-[550px]">
            <Table>
              <TableHeader><TableRow>
                <TableHead>Obligation</TableHead><TableHead>Contract</TableHead>
                <TableHead className="text-center">Category</TableHead>
                <TableHead className="text-center">Status</TableHead>
                <TableHead className="text-center">Priority</TableHead>
                <TableHead className="text-center">Due Date</TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {obligations.map((o: any) => (
                  <TableRow key={o.id}>
                    <TableCell className="font-medium max-w-[300px] truncate" title={o.description}>{o.title}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{o.contract_id?.substring(0, 8)}...</TableCell>
                    <TableCell className="text-center"><Badge variant="outline">{o.category || '-'}</Badge></TableCell>
                    <TableCell className="text-center"><StatusBadge status={o.status} /></TableCell>
                    <TableCell className="text-center"><Badge variant={o.priority === 'high' ? 'destructive' : 'secondary'}>{o.priority}</Badge></TableCell>
                    <TableCell className="text-center text-sm">
                      {o.due_date ? format(new Date(o.due_date), 'MMM d, yyyy') : '-'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </ScrollArea>
        </TabsContent>

        <TabsContent value="generations" className="space-y-4">
          <div className="flex justify-end">
            <Dialog open={showGeneration} onOpenChange={setShowGeneration}>
              <DialogTrigger asChild><Button><Sparkles className="h-4 w-4 mr-2" />Generate Contract</Button></DialogTrigger>
              <GenerationDialog onClose={() => setShowGeneration(false)} onSuccess={() => { refresh(); setShowGeneration(false); }} />
            </Dialog>
          </div>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {generations.map((g: any) => (
              <Card key={g.id}>
                <CardHeader><CardTitle className="text-base flex justify-between items-center">
                  <span className="truncate">{g.title}</span><StatusBadge status={g.status} />
                </CardTitle></CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground line-clamp-3 mb-3">{g.requirements}</p>
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>{format(new Date(g.created_at), 'MMM d, yyyy')}</span>
                    <span>{g.model_version || '-'}</span>
                  </div>
                  {g.generated_content && (
                    <Button variant="outline" size="sm" className="w-full mt-3" onClick={() => setSelected({ ...g, content: g.generated_content })}>
                      <Eye className="h-4 w-4 mr-2" />View Generated
                    </Button>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="clauses" className="space-y-4">
          <ScrollArea className="h-[550px]">
            <Table>
              <TableHeader><TableRow>
                <TableHead>Name</TableHead><TableHead>Type</TableHead>
                <TableHead className="text-center">Risk</TableHead>
                <TableHead className="text-center">Jurisdiction</TableHead>
                <TableHead className="text-center">Status</TableHead>
                <TableHead className="text-center">Usage</TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {clauses.map((c: any) => (
                  <TableRow key={c.id}>
                    <TableCell className="font-medium">{c.name}</TableCell>
                    <TableCell><Badge variant="secondary">{c.clause_type?.replace(/_/g, ' ')}</Badge></TableCell>
                    <TableCell className="text-center"><RiskBadge level={c.risk_level} /></TableCell>
                    <TableCell className="text-center">{c.jurisdiction || '-'}</TableCell>
                    <TableCell className="text-center"><StatusBadge status={c.status} /></TableCell>
                    <TableCell className="text-center">{c.usage_count}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </ScrollArea>
        </TabsContent>
      </Tabs>

      {selected && (
        <Dialog open={!!selected} onOpenChange={o => !o && setSelected(null)}>
          <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{selected.contract_title || selected.title || 'Details'}</DialogTitle>
              <DialogDescription>
                {selected.overall_risk_level ? `Risk Level: ${selected.overall_risk_level} · Score: ${selected.overall_risk_score}` : 'Generated contract content'}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              {selected.insights && (
                <Card>
                  <CardHeader><CardTitle className="text-base">AI Insights</CardTitle></CardHeader>
                  <CardContent className="space-y-2">
                    {selected.insights.map((insight: any, i: number) => (
                      <div key={i} className="p-3 border-l-4 border-slate-400 bg-muted/50">
                        <p className="font-medium">{insight.title}</p>
                        <p className="text-sm text-muted-foreground">{insight.description}</p>
                        <p className="text-sm mt-1"><strong>Recommendation:</strong> {insight.recommendation}</p>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}
              {selected.content && (
                <Card>
                  <CardHeader><CardTitle className="text-base">Generated Content</CardTitle></CardHeader>
                  <CardContent><pre className="whitespace-pre-wrap text-sm font-mono bg-muted/50 p-4 rounded">{selected.content}</pre></CardContent>
                </Card>
              )}
              {selected.risk_summary && (
                <Card>
                  <CardHeader><CardTitle className="text-base">Risk Summary</CardTitle></CardHeader>
                  <CardContent className="flex gap-4">
                    <div className="text-center"><p className="text-2xl font-bold text-red-500">{selected.risk_summary.criticalCount}</p><p className="text-xs">Critical</p></div>
                    <div className="text-center"><p className="text-2xl font-bold text-orange-500">{selected.risk_summary.highCount}</p><p className="text-xs">High</p></div>
                    <div className="text-center"><p className="text-2xl font-bold text-yellow-500">{selected.risk_summary.mediumCount}</p><p className="text-xs">Medium</p></div>
                    <div className="text-center"><p className="text-2xl font-bold text-blue-500">{selected.risk_summary.lowCount}</p><p className="text-xs">Low</p></div>
                  </CardContent>
                </Card>
              )}
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

function StatCard({ label, value, icon }: { label: string; value: number; icon: React.ReactNode }) {
  return (
    <Card><CardContent className="p-4">
      <div className="flex items-center justify-between">
        <div><p className="text-xs text-muted-foreground">{label}</p><p className="text-2xl font-bold">{value}</p></div>
        {icon}
      </div>
    </CardContent></Card>
  );
}

function AnalysisDialog({ onClose, onSuccess }: { onClose: () => void; onSuccess: () => void }) {
  const [contractId, setContractId] = useState('');
  const [title, setTitle] = useState('');
  const [clauseTypes, setClauseTypes] = useState('payment,delivery,liability,termination');
  const mutation = useMutation({
    mutationFn: (data: any) => api.post('/private/contract-intelligence/analyses', data),
    onSuccess: () => { onSuccess(); },
  });
  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Request Contract Analysis</DialogTitle>
        <DialogDescription>Run AI-powered clause extraction and risk assessment on a contract.</DialogDescription>
      </DialogHeader>
      <div className="space-y-4 py-4">
        <div className="space-y-2"><Label>Contract ID</Label><Input value={contractId} onChange={e => setContractId(e.target.value)} placeholder="Contract UUID" /></div>
        <div className="space-y-2"><Label>Title (optional)</Label><Input value={title} onChange={e => setTitle(e.target.value)} placeholder="Contract title" /></div>
        <div className="space-y-2"><Label>Clause Types (comma separated)</Label><Input value={clauseTypes} onChange={e => setClauseTypes(e.target.value)} /></div>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button disabled={!contractId || mutation.isPending} onClick={() => mutation.mutate({
          contract_id: contractId, contract_title: title || undefined,
          metadata: { clause_types: clauseTypes.split(',').map(s => s.trim()).filter(Boolean) },
        } as any)}>
          {mutation.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <FileSearch className="h-4 w-4 mr-2" />}
          Analyze
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

function GenerationDialog({ onClose, onSuccess }: { onClose: () => void; onSuccess: () => void }) {
  const [title, setTitle] = useState('');
  const [requirements, setRequirements] = useState('');
  const mutation = useMutation({
    mutationFn: (data: any) => api.post('/private/contract-intelligence/generations', data),
    onSuccess: () => { onSuccess(); },
  });
  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Generate Contract</DialogTitle>
        <DialogDescription>Create a contract draft from natural-language requirements.</DialogDescription>
      </DialogHeader>
      <div className="space-y-4 py-4">
        <div className="space-y-2"><Label>Title</Label><Input value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g., Master Supply Agreement" /></div>
        <div className="space-y-2"><Label>Requirements</Label><Textarea value={requirements} onChange={e => setRequirements(e.target.value)} placeholder="Describe the contract requirements..." rows={5} /></div>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button disabled={!title || !requirements || mutation.isPending} onClick={() => mutation.mutate({
          title, requirements, variables: { buyer: 'Our Organization' },
        })}>
          {mutation.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Sparkles className="h-4 w-4 mr-2" />}
          Generate
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}