'use client';

import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Separator } from '@/components/ui/separator';
import { Toaster } from 'sonner';
import { Plus, Search, Edit, Trash2, Eye, Play, Pause, Check, X, BarChart2, FlaskConical, Users, Flag, Target } from '@/components/icons/lucide-fallback';

const API_BASE = '/api/v1/private/experimentation-platform';

interface Experiment {
  id: string;
  key: string;
  name: string;
  type: string;
  status: string;
  participantCount: number;
  conversionCount: number;
  conversionRate: number;
  createdAt: string;
}

interface Variant {
  id: string;
  key: string;
  name: string;
  isControl: boolean;
  weight: number;
  participantCount: number;
  conversionCount: number;
  conversionRate: number;
}

export default function ExperimentationPlatformPage() {
  const queryClient = useQueryClient();
  const [selectedExperiment, setSelectedExperiment] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'experiments' | 'variants' | 'results' | 'segments' | 'goals'>('experiments');
  const [searchQuery, setSearchQuery] = useState('');
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [createForm, setCreateForm] = useState({ 
    key: '', 
    name: '', 
    description: '', 
    type: 'ab_test',
    hypothesis: '',
    trafficAllocation: 100,
    variants: [{ key: 'control', name: 'Control', weight: 50, isControl: true, value: {} }],
    goals: [{ key: 'conversion', name: 'Conversion', type: 'conversion', isPrimary: true, definition: {} }]
  });

  const { data: experiments, isLoading: experimentsLoading } = useQuery({
    queryKey: ['experiments', searchQuery],
    queryFn: async () => {
      const params = new URLSearchParams({ q: searchQuery });
      const res = await api.get(`${API_BASE}/experiments?${params}`);
      return res.data.data;
    },
  });

  const { data: variants, isLoading: variantsLoading } = useQuery({
    queryKey: ['variants', selectedExperiment],
    queryFn: async () => {
      if (!selectedExperiment) return [];
      const res = await api.get(`${API_BASE}/experiments/${selectedExperiment}/variants`);
      return res.data;
    },
    enabled: !!selectedExperiment,
  });

  const { data: results, isLoading: resultsLoading } = useQuery({
    queryKey: ['results', selectedExperiment],
    queryFn: async () => {
      if (!selectedExperiment) return null;
      const res = await api.get(`${API_BASE}/experiments/${selectedExperiment}/results`);
      return res.data;
    },
    enabled: !!selectedExperiment,
  });

  const createExperimentMutation = useMutation({
    mutationFn: async (data: any) => {
      const res = await api.post(`${API_BASE}/experiments`, data);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['experiments'] });
      setIsCreateDialogOpen(false);
      setCreateForm({ 
        key: '', 
        name: '', 
        description: '', 
        type: 'ab_test',
        hypothesis: '',
        trafficAllocation: 100,
        variants: [{ key: 'control', name: 'Control', weight: 50, isControl: true, value: {} }],
        goals: [{ key: 'conversion', name: 'Conversion', type: 'conversion', isPrimary: true, definition: {} }]
      });
    },
  });

  const handleCreateExperiment = (e: React.FormEvent) => {
    e.preventDefault();
    createExperimentMutation.mutate(createForm);
  };

  if (!selectedExperiment && experiments?.length > 0) {
    setSelectedExperiment(experiments[0].id);
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Experimentation Platform</h1>
          <p className="text-muted-foreground">A/B testing and feature experimentation</p>
        </div>
        <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="mr-2 h-4 w-4" />
              Create Experiment
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>Create New Experiment</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleCreateExperiment} className="space-y-4 mt-4 max-h-[70vh] overflow-y-auto">
              <div className="space-y-2">
                <Label htmlFor="key">Key</Label>
                <Input
                  id="key"
                  value={createForm.key}
                  onChange={(e) => setCreateForm({ ...createForm, key: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="name">Name</Label>
                <Input
                  id="name"
                  value={createForm.name}
                  onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="description">Description</Label>
                <Textarea
                  id="description"
                  value={createForm.description}
                  onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="type">Type</Label>
                <Select value={createForm.type} onValueChange={(v) => setCreateForm({ ...createForm, type: v })} >
                  <SelectTrigger><SelectValue placeholder="Select type" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ab_test">A/B Test</SelectItem>
                    <SelectItem value="multivariate">Multivariate</SelectItem>
                    <SelectItem value="feature_flag">Feature Flag</SelectItem>
                    <SelectItem value="bandit">Bandit</SelectItem>
                    <SelectItem value="holdout">Holdout</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="hypothesis">Hypothesis</Label>
                <Textarea
                  id="hypothesis"
                  value={createForm.hypothesis}
                  onChange={(e) => setCreateForm({ ...createForm, hypothesis: e.target.value })}
                  placeholder="We believe that [change] will cause [effect] because [reason]"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="trafficAllocation">Traffic Allocation (%)</Label>
                <Input
                  id="trafficAllocation"
                  type="number"
                  min="0"
                  max="100"
                  value={createForm.trafficAllocation}
                  onChange={(e) => setCreateForm({ ...createForm, trafficAllocation: parseInt(e.target.value) })}
                />
              </div>
              <div className="flex justify-end space-x-2">
                <Button type="button" variant="outline" onClick={() => setIsCreateDialogOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={createExperimentMutation.isPending}>
                  {createExperimentMutation.isPending ? 'Creating...' : 'Create Experiment'}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <Toaster />

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-5">
          <TabsTrigger value="experiments"><FlaskConical className="mr-2 h-4 w-4" /> Experiments</TabsTrigger>
          <TabsTrigger value="variants"><Target className="mr-2 h-4 w-4" /> Variants</TabsTrigger>
          <TabsTrigger value="results"><BarChart2 className="mr-2 h-4 w-4" /> Results</TabsTrigger>
          <TabsTrigger value="segments"><Users className="mr-2 h-4 w-4" /> Segments</TabsTrigger>
          <TabsTrigger value="goals"><Flag className="mr-2 h-4 w-4" /> Goals</TabsTrigger>
        </TabsList>

        <TabsContent value="experiments" className="mt-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <Input
                placeholder="Search experiments..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-64"
              />
            </div>
            <Card>
              <CardHeader>
                <CardTitle>Experiments ({experiments?.length || 0})</CardTitle>
              </CardHeader>
              <CardContent>
                {experimentsLoading ? (
                  <div className="text-center py-8">Loading...</div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Key</TableHead>
                        <TableHead>Name</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Participants</TableHead>
                        <TableHead>Conversions</TableHead>
                        <TableHead>Conv. Rate</TableHead>
                        <TableHead>Created</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {experiments?.map((exp: Experiment) => (
                        <TableRow key={exp.id} className={selectedExperiment === exp.id ? 'bg-accent' : ''} onClick={() => setSelectedExperiment(exp.id)}>
                          <TableCell className="font-mono">{exp.key}</TableCell>
                          <TableCell className="font-medium">{exp.name}</TableCell>
                          <TableCell><Badge variant="outline">{exp.type}</Badge></TableCell>
                          <TableCell>
                            <Badge variant={
                              exp.status === 'running' ? 'default' :
                              exp.status === 'completed' ? 'success' :
                              exp.status === 'paused' ? 'warning' : 'secondary'
                            }>
                              {exp.status}
                            </Badge>
                          </TableCell>
                          <TableCell>{exp.participantCount.toLocaleString()}</TableCell>
                          <TableCell>{exp.conversionCount.toLocaleString()}</TableCell>
                          <TableCell>{exp.conversionRate.toFixed(2)}%</TableCell>
                          <TableCell>{new Date(exp.createdAt).toLocaleDateString()}</TableCell>
                          <TableCell className="text-right">
                            <Button variant="ghost" size="icon" onClick={(e) => { e.stopPropagation(); }}><Eye className="h-4 w-4" /></Button>
                            <Button variant="ghost" size="icon" onClick={(e) => { e.stopPropagation(); }}><Edit className="h-4 w-4" /></Button>
                            {exp.status === 'draft' && <Button variant="ghost" size="icon" onClick={(e) => { e.stopPropagation(); }}><Play className="h-4 w-4" /></Button>}
                            {exp.status === 'running' && <Button variant="ghost" size="icon" onClick={(e) => { e.stopPropagation(); }}><Pause className="h-4 w-4" /></Button>}
                            <Button variant="ghost" size="icon" destructive onClick={(e) => { e.stopPropagation(); }}><Trash2 className="h-4 w-4" /></Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="variants" className="mt-4">
          {!selectedExperiment ? (
            <Card>
              <CardContent className="py-12 text-center text-muted-foreground">
                Select an experiment to view variants
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>Variants</CardTitle>
              </CardHeader>
              <CardContent>
                {variantsLoading ? (
                  <div className="text-center py-8">Loading...</div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Name</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Weight</TableHead>
                        <TableHead>Participants</TableHead>
                        <TableHead>Conversions</TableHead>
                        <TableHead>Conv. Rate</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {variants?.map((variant: Variant) => (
                        <TableRow key={variant.id}>
                          <TableCell className="font-medium">{variant.name} {variant.isControl && <Badge variant="default" className="ml-2">Control</Badge>}</TableCell>
                          <TableCell>{variant.key}</TableCell>
                          <TableCell>{variant.weight}%</TableCell>
                          <TableCell>{variant.participantCount.toLocaleString()}</TableCell>
                          <TableCell>{variant.conversionCount.toLocaleString()}</TableCell>
                          <TableCell>{variant.conversionRate.toFixed(2)}%</TableCell>
                          <TableCell>
                            <Button variant="ghost" size="icon"><Eye className="h-4 w-4" /></Button>
                            <Button variant="ghost" size="icon"><Edit className="h-4 w-4" /></Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="results" className="mt-4">
          {!selectedExperiment ? (
            <Card>
              <CardContent className="py-12 text-center text-muted-foreground">
                Select an experiment to view results
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>Results</CardTitle>
              </CardHeader>
              <CardContent>
                {resultsLoading ? (
                  <div className="text-center py-8">Loading...</div>
                ) : results ? (
                  <div className="space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {results.variants?.map((variant: any) => (
                        <Card key={variant.id} className={variant.isControl ? 'ring-2 ring-blue-500' : ''}>
                          <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                              {variant.name}
                              {variant.isControl && <Badge variant="default" className="ml-2">Control</Badge>}
                            </CardTitle>
                          </CardHeader>
                          <CardContent className="space-y-2">
                            <div className="text-3xl font-bold">{variant.conversionRate?.toFixed(2) || 0}%</div>
                            <div className="text-sm text-muted-foreground">
                              {variant.conversionCount || 0} / {variant.participantCount || 0} conversions
                            </div>
                            {variant.statisticalResults && Object.keys(variant.statisticalResults).length > 0 && (
                              <div className="pt-2 border-t">
                                {Object.entries(variant.statisticalResults).map(([goalKey, stats]: [string, any]) => (
                                  <div key={goalKey} className="text-sm">
                                    <span className="font-medium">{goalKey}: </span>
                                    <span className={stats.significant ? 'text-green-600' : 'text-gray-600'}>
                                      {stats.significant ? 'Significant' : 'Not Significant'}
                                    </span>
                                    {' '}
                                    <span className="text-muted-foreground">(p={stats.pValue?.toFixed(4)}, lift={stats.lift?.toFixed(1)}%)</span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                    {results.experiment?.winner && (
                      <div className="p-4 bg-green-50 border border-green-200 rounded-lg">
                        <h4 className="font-medium text-green-800">Winner: {results.experiment.winner}</h4>
                        <p className="text-sm text-green-600">Confidence: {results.experiment.winnerConfidence?.toFixed(1)}%</p>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-center py-8 text-muted-foreground">No results available yet</div>
                )}
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="segments" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>Segments</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-center py-8 text-muted-foreground">
                Segment analysis coming soon
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="goals" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>Goals</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-center py-8 text-muted-foreground">
                Goal management coming soon
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}