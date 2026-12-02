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
import { Toaster } from 'sonner';
import { Plus, Search, Edit, Trash2, Eye, Play, Pause, Flag, Zap, Users, Globe, Settings, Code } from '@/components/icons/lucide-fallback';

const API_BASE = '/api/v1/private/feature-flagging';

interface Flag {
  id: string;
  key: string;
  name: string;
  type: string;
  status: string;
  evaluationCount: number;
  uniqueUserCount: number;
  lastEvaluatedAt: string;
  createdAt: string;
}

interface Variant {
  id: string;
  key: string;
  name: string;
  isControl: boolean;
  weight: number;
  evaluationCount: number;
}

interface Rule {
  id: string;
  key: string;
  name: string;
  matchType: string;
  priority: number;
  isActive: boolean;
}

interface Environment {
  id: string;
  key: string;
  name: string;
  type: string;
  isActive: boolean;
}

export default function FeatureFlaggingPage() {
  const queryClient = useQueryClient();
  const [selectedFlag, setSelectedFlag] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'flags' | 'variants' | 'rules' | 'segments' | 'environments' | 'analytics'>('flags');
  const [searchQuery, setSearchQuery] = useState('');
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [createForm, setCreateForm] = useState({ 
    key: '', 
    name: '', 
    description: '', 
    type: 'boolean',
    defaultValue: { enabled: false },
    variants: [{ key: 'control', name: 'Control', weight: 50, isControl: true, value: { enabled: false } }]
  });

  const { data: flags, isLoading: flagsLoading } = useQuery({
    queryKey: ['flags', searchQuery],
    queryFn: async () => {
      const params = new URLSearchParams({ q: searchQuery });
      const res = await api.get(`${API_BASE}/flags?${params}`);
      return res.data.data;
    },
  });

  const { data: variants, isLoading: variantsLoading } = useQuery({
    queryKey: ['variants', selectedFlag],
    queryFn: async () => {
      if (!selectedFlag) return [];
      const res = await api.get(`${API_BASE}/flags/${selectedFlag}/variants`);
      return res.data;
    },
    enabled: !!selectedFlag,
  });

  const { data: rules, isLoading: rulesLoading } = useQuery({
    queryKey: ['rules', selectedFlag],
    queryFn: async () => {
      if (!selectedFlag) return [];
      const res = await api.get(`${API_BASE}/flags/${selectedFlag}/rules`);
      return res.data;
    },
    enabled: !!selectedFlag,
  });

  const { data: environments, isLoading: environmentsLoading } = useQuery({
    queryKey: ['environments'],
    queryFn: async () => {
      const res = await api.get(`${API_BASE}/environments`);
      return res.data;
    },
  });

  const createFlagMutation = useMutation({
    mutationFn: async (data: any) => {
      const res = await api.post(`${API_BASE}/flags`, data);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['flags'] });
      setIsCreateDialogOpen(false);
      setCreateForm({ 
        key: '', 
        name: '', 
        description: '', 
        type: 'boolean',
        defaultValue: { enabled: false },
        variants: [{ key: 'control', name: 'Control', weight: 50, isControl: true, value: { enabled: false } }]
      });
    },
  });

  const handleCreateFlag = (e: React.FormEvent) => {
    e.preventDefault();
    createFlagMutation.mutate(createForm);
  };

  if (!selectedFlag && flags?.length > 0) {
    setSelectedFlag(flags[0].id);
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Feature Flagging</h1>
          <p className="text-muted-foreground">Feature flags and gradual rollouts</p>
        </div>
        <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="mr-2 h-4 w-4" />
              Create Flag
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>Create Feature Flag</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleCreateFlag} className="space-y-4 mt-4 max-h-[70vh] overflow-y-auto">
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
                    <SelectItem value="boolean">Boolean</SelectItem>
                    <SelectItem value="string">String</SelectItem>
                    <SelectItem value="number">Number</SelectItem>
                    <SelectItem value="json">JSON</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="defaultValue">Default Value (JSON)</Label>
                <Textarea
                  id="defaultValue"
                  value={JSON.stringify(createForm.defaultValue, null, 2)}
                  onChange={(e) => {
                    try {
                      setCreateForm({ ...createForm, defaultValue: JSON.parse(e.target.value) });
                    } catch {}
                  }}
                  rows={4}
                  className="font-mono text-sm"
                />
              </div>
              <div className="flex justify-end space-x-2">
                <Button type="button" variant="outline" onClick={() => setIsCreateDialogOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={createFlagMutation.isPending}>
                  {createFlagMutation.isPending ? 'Creating...' : 'Create Flag'}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <Toaster />

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-6">
          <TabsTrigger value="flags"><Flag className="mr-2 h-4 w-4" /> Flags</TabsTrigger>
          <TabsTrigger value="variants"><Code className="mr-2 h-4 w-4" /> Variants</TabsTrigger>
          <TabsTrigger value="rules"><Settings className="mr-2 h-4 w-4" /> Rules</TabsTrigger>
          <TabsTrigger value="segments"><Users className="mr-2 h-4 w-4" /> Segments</TabsTrigger>
          <TabsTrigger value="environments"><Globe className="mr-2 h-4 w-4" /> Environments</TabsTrigger>
          <TabsTrigger value="analytics"><Zap className="mr-2 h-4 w-4" /> Analytics</TabsTrigger>
        </TabsList>

        <TabsContent value="flags" className="mt-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <Input
                placeholder="Search flags..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-64"
              />
            </div>
            <Card>
              <CardHeader>
                <CardTitle>Feature Flags ({flags?.length || 0})</CardTitle>
              </CardHeader>
              <CardContent>
                {flagsLoading ? (
                  <div className="text-center py-8">Loading...</div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Key</TableHead>
                        <TableHead>Name</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Evaluations</TableHead>
                        <TableHead>Unique Users</TableHead>
                        <TableHead>Last Evaluated</TableHead>
                        <TableHead>Created</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {flags?.map((flag: Flag) => (
                        <TableRow key={flag.id} className={selectedFlag === flag.id ? 'bg-accent' : ''} onClick={() => setSelectedFlag(flag.id)}>
                          <TableCell className="font-mono">{flag.key}</TableCell>
                          <TableCell className="font-medium">{flag.name}</TableCell>
                          <TableCell><Badge variant="outline">{flag.type}</Badge></TableCell>
                          <TableCell>
                            <Badge variant={
                              flag.status === 'active' ? 'default' :
                              flag.status === 'archived' ? 'secondary' : 'outline'
                            }>
                              {flag.status}
                            </Badge>
                          </TableCell>
                          <TableCell>{flag.evaluationCount.toLocaleString()}</TableCell>
                          <TableCell>{flag.uniqueUserCount.toLocaleString()}</TableCell>
                          <TableCell>{flag.lastEvaluatedAt ? new Date(flag.lastEvaluatedAt).toLocaleString() : 'Never'}</TableCell>
                          <TableCell>{new Date(flag.createdAt).toLocaleDateString()}</TableCell>
                          <TableCell className="text-right">
                            <Button variant="ghost" size="icon" onClick={(e) => { e.stopPropagation(); }}><Eye className="h-4 w-4" /></Button>
                            <Button variant="ghost" size="icon" onClick={(e) => { e.stopPropagation(); }}><Edit className="h-4 w-4" /></Button>
                            {flag.status === 'draft' && <Button variant="ghost" size="icon" onClick={(e) => { e.stopPropagation(); }}><Play className="h-4 w-4" /></Button>}
                            {flag.status === 'active' && <Button variant="ghost" size="icon" onClick={(e) => { e.stopPropagation(); }}><Pause className="h-4 w-4" /></Button>}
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
          {!selectedFlag ? (
            <Card>
              <CardContent className="py-12 text-center text-muted-foreground">
                Select a flag to view variants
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
                        <TableHead>Key</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Weight</TableHead>
                        <TableHead>Evaluations</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {variants?.map((variant: Variant) => (
                        <TableRow key={variant.id}>
                          <TableCell className="font-medium">{variant.name} {variant.isControl && <Badge variant="default" className="ml-2">Control</Badge>}</TableCell>
                          <TableCell className="font-mono">{variant.key}</TableCell>
                          <TableCell>{(variant as any).value ? Object.keys((variant as any).value)[0] : 'N/A'}</TableCell>
                          <TableCell>{variant.weight}%</TableCell>
                          <TableCell>{variant.evaluationCount.toLocaleString()}</TableCell>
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

        <TabsContent value="rules" className="mt-4">
          {!selectedFlag ? (
            <Card>
              <CardContent className="py-12 text-center text-muted-foreground">
                Select a flag to view rules
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>Targeting Rules</CardTitle>
              </CardHeader>
              <CardContent>
                {rulesLoading ? (
                  <div className="text-center py-8">Loading...</div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Name</TableHead>
                        <TableHead>Key</TableHead>
                        <TableHead>Match Type</TableHead>
                        <TableHead>Priority</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rules?.map((rule: Rule) => (
                        <TableRow key={rule.id}>
                          <TableCell className="font-medium">{rule.name}</TableCell>
                          <TableCell className="font-mono">{rule.key}</TableCell>
                          <TableCell><Badge variant="outline">{rule.matchType}</Badge></TableCell>
                          <TableCell>{rule.priority}</TableCell>
                          <TableCell><Badge variant={rule.isActive ? 'default' : 'secondary'}>{rule.isActive ? 'Active' : 'Inactive'}</Badge></TableCell>
                          <TableCell>
                            <Button variant="ghost" size="icon"><Eye className="h-4 w-4" /></Button>
                            <Button variant="ghost" size="icon"><Edit className="h-4 w-4" /></Button>
                            <Button variant="ghost" size="icon" destructive><Trash2 className="h-4 w-4" /></Button>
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

        <TabsContent value="segments" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>Segments</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-center py-8 text-muted-foreground">
                Segment management coming soon
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="environments" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>Environments ({environments?.length || 0})</CardTitle>
            </CardHeader>
            <CardContent>
              {environmentsLoading ? (
                <div className="text-center py-8">Loading...</div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Key</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {environments?.map((env: Environment) => (
                      <TableRow key={env.id}>
                        <TableCell className="font-medium">{env.name}</TableCell>
                        <TableCell className="font-mono">{env.key}</TableCell>
                        <TableCell><Badge variant="outline">{env.type}</Badge></TableCell>
                        <TableCell><Badge variant={env.isActive ? 'default' : 'secondary'}>{env.isActive ? 'Active' : 'Inactive'}</Badge></TableCell>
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
        </TabsContent>

        <TabsContent value="analytics" className="mt-4">
          {!selectedFlag ? (
            <Card>
              <CardContent className="py-12 text-center text-muted-foreground">
                Select a flag to view analytics
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>Analytics</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-center py-8 text-muted-foreground">
                  Analytics dashboard coming soon
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}