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
import { Toast } from '@/components/ui/toast';
import { Toaster } from 'sonner';
import { Plus, Search, Edit, Trash2, Eye, Key, BarChart2, Settings, Globe, Shield, Zap, Users, Link } from '@/components/icons/lucide-fallback';

const API_BASE = '/api/v1/private/api-gateway-advanced';

interface Gateway {
  id: string;
  name: string;
  type: string;
  status: string;
  requestCount: number;
  errorCount: number;
  avgLatencyMs: number;
  createdAt: string;
}

interface Route {
  id: string;
  path: string;
  methods: string[];
  name: string;
  isActive: boolean;
  priority: number;
  requestCount: number;
  avgLatencyMs: number;
}

interface Policy {
  id: string;
  name: string;
  type: string;
  isActive: boolean;
  priority: number;
}

interface Consumer {
  id: string;
  username: string;
  email: string;
  fullName: string;
  isActive: boolean;
}

interface ApiKey {
  id: string;
  name: string;
  keyPrefix: string;
  isActive: boolean;
  lastUsedAt: string;
  usageCount: number;
}

interface Analytics {
  date: string;
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  avgLatencyMs: number;
}

export default function ApiGatewayAdvancedPage() {
  const queryClient = useQueryClient();
  const [selectedGateway, setSelectedGateway] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'gateways' | 'routes' | 'policies' | 'consumers' | 'keys' | 'analytics'>('gateways');
  const [searchQuery, setSearchQuery] = useState('');
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [createForm, setCreateForm] = useState({ name: '', description: '', type: 'rest' });

  const { data: gateways, isLoading: gatewaysLoading } = useQuery({
    queryKey: ['gateways', searchQuery],
    queryFn: async () => {
      const params = new URLSearchParams({ q: searchQuery });
      const res = await api.get(`${API_BASE}/gateways?${params}`);
      return res.data.data;
    },
  });

  const { data: routes, isLoading: routesLoading } = useQuery({
    queryKey: ['routes', selectedGateway],
    queryFn: async () => {
      if (!selectedGateway) return { data: [] };
      const res = await api.get(`${API_BASE}/gateways/${selectedGateway}/routes`);
      return res.data.data;
    },
    enabled: !!selectedGateway,
  });

  const { data: policies, isLoading: policiesLoading } = useQuery({
    queryKey: ['policies', selectedGateway],
    queryFn: async () => {
      if (!selectedGateway) return [];
      const res = await api.get(`${API_BASE}/gateways/${selectedGateway}/policies`);
      return res.data;
    },
    enabled: !!selectedGateway,
  });

  const { data: consumers, isLoading: consumersLoading } = useQuery({
    queryKey: ['consumers', selectedGateway],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (selectedGateway) params.append('gatewayId', selectedGateway);
      const res = await api.get(`${API_BASE}/consumers?${params}`);
      return res.data.data;
    },
  });

  const { data: keys, isLoading: keysLoading } = useQuery({
    queryKey: ['apiKeys', selectedGateway],
    queryFn: async () => {
      if (!selectedGateway) return { data: [] };
      // Would need a consumerId - for now return empty
      return { data: [] };
    },
    enabled: !!selectedGateway,
  });

  const { data: analytics, isLoading: analyticsLoading } = useQuery({
    queryKey: ['analytics', selectedGateway],
    queryFn: async () => {
      if (!selectedGateway) return [];
      const res = await api.get(`${API_BASE}/gateways/${selectedGateway}/analytics?startDate=2024-01-01&endDate=2024-12-31`);
      return res.data;
    },
    enabled: !!selectedGateway,
  });

  const createGatewayMutation = useMutation({
    mutationFn: async (data: any) => {
      const res = await api.post(`${API_BASE}/gateways`, data);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gateways'] });
      setIsCreateDialogOpen(false);
      setCreateForm({ name: '', description: '', type: 'rest' });
    },
  });

  const handleCreateGateway = (e: React.FormEvent) => {
    e.preventDefault();
    createGatewayMutation.mutate(createForm);
  };

  if (!selectedGateway && gateways?.length > 0) {
    setSelectedGateway(gateways[0].id);
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">API Gateway Advanced</h1>
          <p className="text-muted-foreground">Enterprise-grade API gateway management</p>
        </div>
        <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="mr-2 h-4 w-4" />
              Create Gateway
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create New Gateway</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleCreateGateway} className="space-y-4 mt-4">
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
                    <SelectItem value="rest">REST</SelectItem>
                    <SelectItem value="graphql">GraphQL</SelectItem>
                    <SelectItem value="grpc">gRPC</SelectItem>
                    <SelectItem value="websocket">WebSocket</SelectItem>
                    <SelectItem value="async">Async</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex justify-end space-x-2">
                <Button type="button" variant="outline" onClick={() => setIsCreateDialogOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={createGatewayMutation.isPending}>
                  {createGatewayMutation.isPending ? 'Creating...' : 'Create Gateway'}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <Toaster />

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-6">
          <TabsTrigger value="gateways"><Globe className="mr-2 h-4 w-4" /> Gateways</TabsTrigger>
          <TabsTrigger value="routes"><Link className="mr-2 h-4 w-4" /> Routes</TabsTrigger>
          <TabsTrigger value="policies"><Shield className="mr-2 h-4 w-4" /> Policies</TabsTrigger>
          <TabsTrigger value="consumers"><Users className="mr-2 h-4 w-4" /> Consumers</TabsTrigger>
          <TabsTrigger value="keys"><Key className="mr-2 h-4 w-4" /> API Keys</TabsTrigger>
          <TabsTrigger value="analytics"><BarChart2 className="mr-2 h-4 w-4" /> Analytics</TabsTrigger>
        </TabsList>

        <TabsContent value="gateways" className="mt-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <Input
                placeholder="Search gateways..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-64"
              />
            </div>
            <Card>
              <CardHeader>
                <CardTitle>Gateways ({gateways?.length || 0})</CardTitle>
              </CardHeader>
              <CardContent>
                {gatewaysLoading ? (
                  <div className="text-center py-8">Loading...</div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Name</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Requests</TableHead>
                        <TableHead>Errors</TableHead>
                        <TableHead>Avg Latency</TableHead>
                        <TableHead>Created</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {gateways?.map((gateway: Gateway) => (
                        <TableRow key={gateway.id} className={selectedGateway === gateway.id ? 'bg-accent' : ''} onClick={() => setSelectedGateway(gateway.id)}>
                          <TableCell className="font-medium">{gateway.name}</TableCell>
                          <TableCell><Badge variant="outline">{gateway.type}</Badge></TableCell>
                          <TableCell>
                            <Badge variant={gateway.status === 'active' ? 'default' : 'secondary'}>
                              {gateway.status}
                            </Badge>
                          </TableCell>
                          <TableCell>{gateway.requestCount.toLocaleString()}</TableCell>
                          <TableCell>{gateway.errorCount.toLocaleString()}</TableCell>
                          <TableCell>{gateway.avgLatencyMs.toFixed(2)}ms</TableCell>
                          <TableCell>{new Date(gateway.createdAt).toLocaleDateString()}</TableCell>
                          <TableCell className="text-right">
                            <Button variant="ghost" size="icon" onClick={(e) => { e.stopPropagation(); }}><Eye className="h-4 w-4" /></Button>
                            <Button variant="ghost" size="icon" onClick={(e) => { e.stopPropagation(); }}><Edit className="h-4 w-4" /></Button>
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

        <TabsContent value="routes" className="mt-4">
          {!selectedGateway ? (
            <Card>
              <CardContent className="py-12 text-center text-muted-foreground">
                Select a gateway to view routes
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>Routes</CardTitle>
              </CardHeader>
              <CardContent>
                {routesLoading ? (
                  <div className="text-center py-8">Loading...</div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Path</TableHead>
                        <TableHead>Methods</TableHead>
                        <TableHead>Name</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Priority</TableHead>
                        <TableHead>Requests</TableHead>
                        <TableHead>Avg Latency</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {routes?.data?.map((route: Route) => (
                        <TableRow key={route.id}>
                          <TableCell className="font-mono">{route.path}</TableCell>
                          <TableCell>
                            {route.methods.map((m: string) => (
                              <Badge key={m} variant="outline" className="mr-1">{m}</Badge>
                            ))}
                          </TableCell>
                          <TableCell>{route.name}</TableCell>
                          <TableCell><Badge variant={route.isActive ? 'default' : 'secondary'}>{route.isActive ? 'Active' : 'Inactive'}</Badge></TableCell>
                          <TableCell>{route.priority}</TableCell>
                          <TableCell>{route.requestCount.toLocaleString()}</TableCell>
                          <TableCell>{route.avgLatencyMs.toFixed(2)}ms</TableCell>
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

        <TabsContent value="policies" className="mt-4">
          {!selectedGateway ? (
            <Card>
              <CardContent className="py-12 text-center text-muted-foreground">
                Select a gateway to view policies
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>Policies</CardTitle>
              </CardHeader>
              <CardContent>
                {policiesLoading ? (
                  <div className="text-center py-8">Loading...</div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Name</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Priority</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {policies?.map((policy: Policy) => (
                        <TableRow key={policy.id}>
                          <TableCell className="font-medium">{policy.name}</TableCell>
                          <TableCell><Badge variant="outline">{policy.type}</Badge></TableCell>
                          <TableCell><Badge variant={policy.isActive ? 'default' : 'secondary'}>{policy.isActive ? 'Active' : 'Inactive'}</Badge></TableCell>
                          <TableCell>{policy.priority}</TableCell>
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

        <TabsContent value="consumers" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>Consumers</CardTitle>
            </CardHeader>
            <CardContent>
              {consumersLoading ? (
                <div className="text-center py-8">Loading...</div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Username</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead>Full Name</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {consumers?.data?.map((consumer: Consumer) => (
                      <TableRow key={consumer.id}>
                        <TableCell className="font-medium">{consumer.username}</TableCell>
                        <TableCell>{consumer.email}</TableCell>
                        <TableCell>{consumer.fullName}</TableCell>
                        <TableCell><Badge variant={consumer.isActive ? 'default' : 'secondary'}>{consumer.isActive ? 'Active' : 'Inactive'}</Badge></TableCell>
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
        </TabsContent>

        <TabsContent value="keys" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>API Keys</CardTitle>
            </CardHeader>
            <CardContent>
              {keysLoading ? (
                <div className="text-center py-8">Loading...</div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Prefix</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Last Used</TableHead>
                      <TableHead>Usage Count</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {keys?.data?.map((key: ApiKey) => (
                      <TableRow key={key.id}>
                        <TableCell className="font-medium">{key.name}</TableCell>
                        <TableCell className="font-mono">{key.keyPrefix}****</TableCell>
                        <TableCell><Badge variant={key.isActive ? 'default' : 'secondary'}>{key.isActive ? 'Active' : 'Revoked'}</Badge></TableCell>
                        <TableCell>{key.lastUsedAt ? new Date(key.lastUsedAt).toLocaleString() : 'Never'}</TableCell>
                        <TableCell>{key.usageCount.toLocaleString()}</TableCell>
                        <TableCell>
                          <Button variant="ghost" size="icon" disabled={!key.isActive}><Key className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon" destructive><Trash2 className="h-4 w-4" /></Button>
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
          {!selectedGateway ? (
            <Card>
              <CardContent className="py-12 text-center text-muted-foreground">
                Select a gateway to view analytics
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>Analytics</CardTitle>
              </CardHeader>
              <CardContent>
                {analyticsLoading ? (
                  <div className="text-center py-8">Loading...</div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Date</TableHead>
                        <TableHead>Total Requests</TableHead>
                        <TableHead>Successful</TableHead>
                        <TableHead>Failed</TableHead>
                        <TableHead>Avg Latency</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {analytics?.map((a: Analytics) => (
                        <TableRow key={a.date}>
                          <TableCell>{new Date(a.date).toLocaleDateString()}</TableCell>
                          <TableCell>{a.totalRequests.toLocaleString()}</TableCell>
                          <TableCell className="text-green-600">{a.successfulRequests.toLocaleString()}</TableCell>
                          <TableCell className="text-red-600">{a.failedRequests.toLocaleString()}</TableCell>
                          <TableCell>{a.avgLatencyMs.toFixed(2)}ms</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}