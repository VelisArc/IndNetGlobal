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
import { Plus, Search, Edit, Trash2, Eye, Globe, FileText, Download, Upload, Languages, BookOpen } from '@/components/icons/lucide-fallback';

const API_BASE = '/api/v1/private/i18n-localization';

interface Locale {
  id: string;
  code: string;
  name: string;
  nativeName: string;
  status: string;
  isDefault: boolean;
  isRtl: boolean;
}

interface Project {
  id: string;
  name: string;
  description: string;
  sourceLocales: string[];
  targetLocales: string[];
  namespaceCount: number;
  keyCount: number;
  translationCount: number;
}

interface Namespace {
  id: string;
  name: string;
  description: string;
  keyCount: number;
  translationCount: number;
}

export default function I18nLocalizationPage() {
  const queryClient = useQueryClient();
  const [selectedProject, setSelectedProject] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'locales' | 'projects' | 'namespaces' | 'translations' | 'glossary' | 'memory'>('locales');
  const [searchQuery, setSearchQuery] = useState('');
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [createForm, setCreateForm] = useState({ 
    code: '', 
    name: '', 
    nativeName: '', 
    fallbackCode: '',
    isDefault: false,
    isRtl: false 
  });

  const { data: locales, isLoading: localesLoading } = useQuery({
    queryKey: ['locales', searchQuery],
    queryFn: async () => {
      const params = new URLSearchParams({ q: searchQuery });
      const res = await api.get(`${API_BASE}/locales?${params}`);
      return res.data.data;
    },
  });

  const { data: projects, isLoading: projectsLoading } = useQuery({
    queryKey: ['projects'],
    queryFn: async () => {
      const res = await api.get(`${API_BASE}/projects`);
      return res.data.data;
    },
  });

  const { data: namespaces, isLoading: namespacesLoading } = useQuery({
    queryKey: ['namespaces', selectedProject],
    queryFn: async () => {
      if (!selectedProject) return { data: [] };
      const res = await api.get(`${API_BASE}/projects/${selectedProject}/namespaces`);
      return res.data.data;
    },
    enabled: !!selectedProject,
  });

  const createLocaleMutation = useMutation({
    mutationFn: async (data: any) => {
      const res = await api.post(`${API_BASE}/locales`, data);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['locales'] });
      setIsCreateDialogOpen(false);
      setCreateForm({ code: '', name: '', nativeName: '', fallbackCode: '', isDefault: false, isRtl: false });
    },
  });

  const handleCreateLocale = (e: React.FormEvent) => {
    e.preventDefault();
    createLocaleMutation.mutate(createForm);
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">I18n Localization Platform</h1>
          <p className="text-muted-foreground">Translation management and localization</p>
        </div>
        <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="mr-2 h-4 w-4" />
              {activeTab === 'locales' ? 'Add Locale' : 'Create Project'}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{activeTab === 'locales' ? 'Add New Locale' : 'Create Project'}</DialogTitle>
            </DialogHeader>
            <form onSubmit={activeTab === 'locales' ? handleCreateLocale : undefined} className="space-y-4 mt-4">
              {activeTab === 'locales' && (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="code">Code (e.g., en, es, fr)</Label>
                    <Input
                      id="code"
                      value={createForm.code}
                      onChange={(e) => setCreateForm({ ...createForm, code: e.target.value })}
                      required
                      maxLength={10}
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
                    <Label htmlFor="nativeName">Native Name</Label>
                    <Input
                      id="nativeName"
                      value={createForm.nativeName}
                      onChange={(e) => setCreateForm({ ...createForm, nativeName: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="fallbackCode">Fallback Locale</Label>
                    <Select value={createForm.fallbackCode} onValueChange={(v) => setCreateForm({ ...createForm, fallbackCode: v })} >
                      <SelectTrigger><SelectValue placeholder="Select fallback" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="">None</SelectItem>
                        {locales?.map((l: Locale) => (
                          <SelectItem key={l.id} value={l.code}>{l.name} ({l.code})</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex items-center space-x-2">
                    <Input type="checkbox" id="isDefault" checked={createForm.isDefault} onChange={(e) => setCreateForm({ ...createForm, isDefault: e.target.checked })} />
                    <Label htmlFor="isDefault">Set as default locale</Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <Input type="checkbox" id="isRtl" checked={createForm.isRtl} onChange={(e) => setCreateForm({ ...createForm, isRtl: e.target.checked })} />
                    <Label htmlFor="isRtl">Right-to-left language</Label>
                  </div>
                </>
              )}
              <div className="flex justify-end space-x-2">
                <Button type="button" variant="outline" onClick={() => setIsCreateDialogOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={createLocaleMutation.isPending}>
                  {createLocaleMutation.isPending ? 'Creating...' : (activeTab === 'locales' ? 'Add Locale' : 'Create Project')}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <Toaster />

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-6">
          <TabsTrigger value="locales"><Globe className="mr-2 h-4 w-4" /> Locales</TabsTrigger>
          <TabsTrigger value="projects"><BookOpen className="mr-2 h-4 w-4" /> Projects</TabsTrigger>
          <TabsTrigger value="namespaces"><FileText className="mr-2 h-4 w-4" /> Namespaces</TabsTrigger>
          <TabsTrigger value="translations"><Languages className="mr-2 h-4 w-4" /> Translations</TabsTrigger>
          <TabsTrigger value="glossary"><BookOpen className="mr-2 h-4 w-4" /> Glossary</TabsTrigger>
          <TabsTrigger value="memory"><Download className="mr-2 h-4 w-4" /> Memory</TabsTrigger>
        </TabsList>

        <TabsContent value="locales" className="mt-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <Input
                placeholder="Search locales..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-64"
              />
            </div>
            <Card>
              <CardHeader>
                <CardTitle>Locales ({locales?.length || 0})</CardTitle>
              </CardHeader>
              <CardContent>
                {localesLoading ? (
                  <div className="text-center py-8">Loading...</div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Code</TableHead>
                        <TableHead>Name</TableHead>
                        <TableHead>Native Name</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Default</TableHead>
                        <TableHead>RTL</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {locales?.map((locale: Locale) => (
                        <TableRow key={locale.id}>
                          <TableCell className="font-mono font-medium">{locale.code}</TableCell>
                          <TableCell className="font-medium">{locale.name}</TableCell>
                          <TableCell>{locale.nativeName}</TableCell>
                          <TableCell>
                            <Badge variant={
                              locale.status === 'active' ? 'default' :
                              locale.status === 'inactive' ? 'secondary' : 'outline'
                            }>
                              {locale.status}
                            </Badge>
                          </TableCell>
                          <TableCell>{locale.isDefault ? <span className="text-green-600">✓</span> : '-'}</TableCell>
                          <TableCell>{locale.isRtl ? <span className="text-blue-600">✓</span> : '-'}</TableCell>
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
          </div>
        </TabsContent>

        <TabsContent value="projects" className="mt-4">
          <div className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Projects ({projects?.length || 0})</CardTitle>
              </CardHeader>
              <CardContent>
                {projectsLoading ? (
                  <div className="text-center py-8">Loading...</div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Name</TableHead>
                        <TableHead>Description</TableHead>
                        <TableHead>Source Locales</TableHead>
                        <TableHead>Target Locales</TableHead>
                        <TableHead>Namespaces</TableHead>
                        <TableHead>Keys</TableHead>
                        <TableHead>Translations</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {projects?.map((project: Project) => (
                        <TableRow key={project.id} className={selectedProject === project.id ? 'bg-accent' : ''} onClick={() => setSelectedProject(project.id)}>
                          <TableCell className="font-medium">{project.name}</TableCell>
                          <TableCell>{project.description}</TableCell>
                          <TableCell>{project.sourceLocales.join(', ')}</TableCell>
                          <TableCell>{project.targetLocales.join(', ')}</TableCell>
                          <TableCell>{project.namespaceCount}</TableCell>
                          <TableCell>{project.keyCount}</TableCell>
                          <TableCell>{project.translationCount}</TableCell>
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
          </div>
        </TabsContent>

        <TabsContent value="namespaces" className="mt-4">
          {!selectedProject ? (
            <Card>
              <CardContent className="py-12 text-center text-muted-foreground">
                Select a project to view namespaces
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>Namespaces</CardTitle>
              </CardHeader>
              <CardContent>
                {namespacesLoading ? (
                  <div className="text-center py-8">Loading...</div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Name</TableHead>
                        <TableHead>Description</TableHead>
                        <TableHead>Keys</TableHead>
                        <TableHead>Translations</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {namespaces?.data?.map((ns: Namespace) => (
                        <TableRow key={ns.id}>
                          <TableCell className="font-medium">{ns.name}</TableCell>
                          <TableCell>{ns.description}</TableCell>
                          <TableCell>{ns.keyCount}</TableCell>
                          <TableCell>{ns.translationCount}</TableCell>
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

        <TabsContent value="translations" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>Translations</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div className="flex gap-2">
                  <Button variant="outline"><Download className="mr-2 h-4 w-4" /> Export</Button>
                  <Button variant="outline"><Upload className="mr-2 h-4 w-4" /> Import</Button>
                </div>
                <div className="text-center py-8 text-muted-foreground">
                  Translation editor coming soon
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="glossary" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>Glossary</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-center py-8 text-muted-foreground">
                Glossary management coming soon
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="memory" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>Translation Memory</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-center py-8 text-muted-foreground">
                Translation memory viewer coming soon
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}