'use client';

import { useState, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { aiModelRegistryApi, useModels, useModelSummary, useModelTypes, useModelFrameworks, useModelStatuses } from '@/lib/ai-model-registry';
import { Model, ModelListFilters, ModelStatus, ModelType, ModelFramework, ModelVisibility } from '@/lib/ai-model-registry/types';
import { Button, Input, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Badge, Card, CardContent, CardHeader, CardTitle, Table, TableHeader, TableRow, TableHead, TableBody, TableCell, DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, Tabs, TabsList, TabsTrigger, TabsContent, Tooltip, TooltipProvider, TooltipTrigger, TooltipContent, Skeleton } from '@/components/ui';
import { Plus, Search, Filter, ChevronDown, ChevronUp, Download, Eye, Edit, Trash2, Copy, Github, FileText, Box, Rocket, AlertTriangle, Clock, CheckCircle, XCircle, Loader2, BarChart2, GitBranch, History, RefreshCw } from '@/components/icons/lucide-fallback';
import { formatDistanceToNow } from 'date-fns';

export default function AIModelRegistryPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [filters, setFilters] = useState<ModelListFilters>({
    page: 1,
    limit: 20,
    sortBy: 'updated_at',
    sortOrder: 'DESC',
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [selectedModel, setSelectedModel] = useState<Model | null>(null);

  // Sync filters with URL
  const page = parseInt(searchParams.get('page') || '1');
  const status = searchParams.get('status') || undefined;
  const type = searchParams.get('type') || undefined;
  const framework = searchParams.get('framework') || undefined;
  const visibility = searchParams.get('visibility') || undefined;

  // Update local state from URL
  useMemo(() => {
    setFilters(prev => ({
      ...prev,
      page,
      status: status as ModelStatus | 'all' | undefined,
      type: type as ModelType | undefined,
      framework: framework as ModelFramework | undefined,
      visibility: visibility as ModelVisibility | undefined,
    }));
  }, [page, status, type, framework, visibility]);

  const { data: modelsData, isLoading: modelsLoading, error: modelsError, refetch: refetchModels } = useModels(filters);
  const { data: summary, isLoading: summaryLoading } = useModelSummary();
  const modelTypes = useModelTypes();
  const modelFrameworks = useModelFrameworks();
  const modelStatuses = useModelStatuses();

  const handleFilterChange = (key: keyof ModelListFilters, value: any) => {
    const newFilters = { ...filters, [key]: value, page: 1 };
    setFilters(newFilters);
    
    const params = new URLSearchParams(searchParams.toString());
    if (value) {
      params.set(key, String(value));
    } else {
      params.delete(key);
    }
    params.set('page', '1');
    router.push(`/ai-model-registry?${params.toString()}`);
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const newFilters = { ...filters, search: searchQuery, page: 1 };
    setFilters(newFilters);
    
    const params = new URLSearchParams(searchParams.toString());
    if (searchQuery) {
      params.set('search', searchQuery);
    } else {
      params.delete('search');
    }
    params.set('page', '1');
    router.push(`/ai-model-registry?${params.toString()}`);
  };

  const handlePageChange = (newPage: number) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('page', String(newPage));
    router.push(`/ai-model-registry?${params.toString()}`);
  };

  const handleSort = (sortBy: ModelListFilters['sortBy']) => {
    const newSortOrder: 'ASC' | 'DESC' = filters.sortBy === sortBy && filters.sortOrder === 'DESC' ? 'ASC' : 'DESC';
    const newFilters = { ...filters, sortBy, sortOrder: newSortOrder };
    setFilters(newFilters);
    
    const params = new URLSearchParams(searchParams.toString());
    params.set('sortBy', sortBy || 'updated_at');
    params.set('sortOrder', newSortOrder);
    router.push(`/ai-model-registry?${params.toString()}`);
  };

  const models = modelsData?.models || [];
  const total = modelsData?.total || 0;
  const totalPages = Math.ceil(total / (filters.limit || 20));

  const statusColors: Record<ModelStatus, string> = {
    [ModelStatus.DRAFT]: 'bg-gray-100 text-gray-800',
    [ModelStatus.TRAINING]: 'bg-blue-100 text-blue-800',
    [ModelStatus.VALIDATING]: 'bg-orange-100 text-orange-800',
    [ModelStatus.STAGING]: 'bg-purple-100 text-purple-800',
    [ModelStatus.PRODUCTION]: 'bg-green-100 text-green-800',
    [ModelStatus.ARCHIVED]: 'bg-gray-100 text-gray-800',
    [ModelStatus.DEPRECATED]: 'bg-red-100 text-red-800',
    [ModelStatus.FAILED]: 'bg-red-100 text-red-800',
  };

  const typeIcons: Record<ModelType, React.ReactNode> = {
    [ModelType.CLASSIFICATION]: <GitBranch className="w-4 h-4" />,
    [ModelType.REGRESSION]: <BarChart2 className="w-4 h-4" />,
    [ModelType.CLUSTERING]: <Github className="w-4 h-4" />,
    [ModelType.ANOMALY_DETECTION]: <AlertTriangle className="w-4 h-4" />,
    [ModelType.RECOMMENDATION]: <Rocket className="w-4 h-4" />,
    [ModelType.NLP]: <FileText className="w-4 h-4" />,
    [ModelType.COMPUTER_VISION]: <Eye className="w-4 h-4" />,
    [ModelType.TIME_SERIES]: <Clock className="w-4 h-4" />,
    [ModelType.REINFORCEMENT_LEARNING]: <CheckCircle className="w-4 h-4" />,
    [ModelType.GENERATIVE]: <Box className="w-4 h-4" />,
    [ModelType.MULTIMODAL]: <GitBranch className="w-4 h-4" />,
    [ModelType.CUSTOM]: <Copy className="w-4 h-4" />,
  };

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">AI Model Registry</h1>
          <p className="text-gray-600 mt-1">Manage, version, deploy, and monitor your ML models</p>
        </div>
        <div className="flex gap-3">
          <Button onClick={() => router.push('/ai-model-registry/create')} className="gap-2">
            <Plus className="w-4 h-4" />
            Create Model
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      {!summaryLoading && summary && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-600">Total Models</p>
                  <p className="text-2xl font-bold text-gray-900">{summary.total}</p>
                </div>
                <div className="bg-blue-100 p-3 rounded-lg">
                  <Box className="w-6 h-6 text-blue-600" />
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-600">In Production</p>
                  <p className="text-2xl font-bold text-gray-900">{summary.models_in_production}</p>
                </div>
                <div className="bg-green-100 p-3 rounded-lg">
                  <Rocket className="w-6 h-6 text-green-600" />
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-600">Total Deployments</p>
                  <p className="text-2xl font-bold text-gray-900">{summary.total_deployments}</p>
                </div>
                <div className="bg-purple-100 p-3 rounded-lg">
                  <Github className="w-6 h-6 text-purple-600" />
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-600">Models with Drift</p>
                  <p className="text-2xl font-bold text-gray-900">{summary.models_with_drift}</p>
                </div>
                <div className="bg-orange-100 p-3 rounded-lg">
                  <AlertTriangle className="w-6 h-6 text-orange-600" />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Filters */}
      <Card className={showFilters ? '' : 'hidden'}>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center justify-between">
            Filters
            <Button variant="ghost" size="sm" onClick={() => setShowFilters(false)}>
              <ChevronUp className="w-4 h-4" />
            </Button>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSearch} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
            <div className="lg:col-span-2 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <Input
                placeholder="Search models..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
                onKeyDown={(e) => e.key === 'Enter' && handleSearch(e as any)}
              />
            </div>
            <div>
              <Select value={filters.status || 'all'} onValueChange={(v) => handleFilterChange('status', v === 'all' ? undefined : v)}>
                <SelectTrigger>
                  <Filter className="w-4 h-4 mr-2" />
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  {modelStatuses.map(s => (
                    <SelectItem key={s.value} value={s.value}>
                      <span className={`inline-flex items-center gap-2 ${s.color}`}>
                        <span className="w-2 h-2 rounded-full bg-current" />
                        {s.label}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Select value={filters.type || ''} onValueChange={(v) => handleFilterChange('type', v || undefined)}>
                <SelectTrigger>
                  <SelectValue placeholder="Type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="">All Types</SelectItem>
                  {modelTypes.map(t => (
                    <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Select value={filters.framework || ''} onValueChange={(v) => handleFilterChange('framework', v || undefined)}>
                <SelectTrigger>
                  <SelectValue placeholder="Framework" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="">All Frameworks</SelectItem>
                  {modelFrameworks.map(f => (
                    <SelectItem key={f.value} value={f.value}>{f.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Select value={filters.visibility || ''} onValueChange={(v) => handleFilterChange('visibility', v || undefined)}>
                <SelectTrigger>
                  <SelectValue placeholder="Visibility" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="">All Visibilities</SelectItem>
                  <SelectItem value={ModelVisibility.PRIVATE}>Private</SelectItem>
                  <SelectItem value={ModelVisibility.ORGANIZATION}>Organization</SelectItem>
                  <SelectItem value={ModelVisibility.PUBLIC}>Public</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex gap-2">
              <Button type="submit" className="flex-1">
                <Search className="w-4 h-4 mr-2" />
                Search
              </Button>
              <Button type="button" variant="outline" onClick={() => {
                setSearchQuery('');
                handleFilterChange('search', undefined);
                handleFilterChange('status', undefined);
                handleFilterChange('type', undefined);
                handleFilterChange('framework', undefined);
                handleFilterChange('visibility', undefined);
              }}>
                Clear
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Toggle Filters Button */}
      <Button variant="outline" onClick={() => setShowFilters(!showFilters)} className="w-fit">
        <Filter className="w-4 h-4 mr-2" />
        {showFilters ? 'Hide Filters' : 'Show Filters'}
      </Button>

      {/* Models Table */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle>Models ({total})</CardTitle>
            <div className="flex items-center gap-2">
              <Select value={filters.sortBy || 'updated_at'} onValueChange={(v) => handleSort(v as any)}>
                <SelectTrigger className="w-48">
                  <SelectValue placeholder="Sort by" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="updated_at">Last Updated</SelectItem>
                  <SelectItem value="created_at">Created Date</SelectItem>
                  <SelectItem value="name">Name</SelectItem>
                  <SelectItem value="version_count">Versions</SelectItem>
                  <SelectItem value="deployment_count">Deployments</SelectItem>
                </SelectContent>
              </Select>
              <Button variant="ghost" size="icon" onClick={() => refetchModels()}>
                <RefreshCw className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {modelsLoading ? (
            <div className="p-4 space-y-4">
              {[...Array(5)].map((_, i) => (
                <Skeleton key={i} className="h-16 w-full" />
              ))}
            </div>
          ) : models.length === 0 ? (
            <div className="p-12 text-center">
              <Box className="w-12 h-12 mx-auto text-gray-300 mb-4" />
              <h3 className="text-lg font-medium text-gray-900 mb-2">No models found</h3>
              <p className="text-gray-500 mb-4">Get started by creating your first model</p>
              <Button onClick={() => router.push('/ai-model-registry/create')}>
                <Plus className="w-4 h-4 mr-2" />
                Create Model
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-b">
                    <TableHead className="w-12">Type</TableHead>
                    <TableHead>
                      <Button variant="ghost" className="h-auto p-0 text-left font-medium" onClick={() => handleSort('name')}>
                        Name <ChevronDown className="w-4 h-4 inline ml-1" />
                      </Button>
                    </TableHead>
                    <TableHead>
                      <Button variant="ghost" className="h-auto p-0 text-left font-medium" onClick={() => handleSort('version_count')}>
                        Versions <ChevronDown className="w-4 h-4 inline ml-1" />
                      </Button>
                    </TableHead>
                    <TableHead>
                      <Button variant="ghost" className="h-auto p-0 text-left font-medium" onClick={() => handleSort('deployment_count')}>
                        Deployments <ChevronDown className="w-4 h-4 inline ml-1" />
                      </Button>
                    </TableHead>
                    <TableHead>Framework</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Visibility</TableHead>
                    <TableHead>Updated</TableHead>
                    <TableHead className="w-48 text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {models.map((model) => (
                    <TableRow key={model.id} className="hover:bg-gray-50">
                      <TableCell className="text-center">
                        <TooltipProvider>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-gray-100">
                                {typeIcons[model.type]}
                              </span>
                            </TooltipTrigger>
                            <TooltipContent side="top">{model.type.replace('_', ' ')}</TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                      </TableCell>
                      <TableCell>
                        <div>
                          <p className="font-medium text-gray-900">{model.name}</p>
                          {model.description && (
                            <p className="text-sm text-gray-500 truncate max-w-xs">{model.description}</p>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-center">
                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-700">
                          <GitBranch className="w-3 h-3" />
                          {model.version_count}
                        </span>
                        {model.latest_version_tag && (
                          <p className="text-xs text-gray-500 mt-1">Latest: {model.latest_version_tag}</p>
                        )}
                      </TableCell>
                      <TableCell className="text-center">
                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-700">
                          <Rocket className="w-3 h-3" />
                          {model.deployment_count}
                        </span>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-xs">{model.framework}</Badge>
                      </TableCell>
                      <TableCell>
                        <Badge className={statusColors[model.status] || 'bg-gray-100 text-gray-800'}>
                          {model.status.replace('_', ' ')}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-xs capitalize">{model.visibility}</Badge>
                      </TableCell>
                      <TableCell className="text-gray-500 text-sm">
                        {formatDistanceToNow(new Date(model.updated_at), { addSuffix: true })}
                      </TableCell>
                      <TableCell className="text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-8 w-8">
                              <ChevronDown className="w-4 h-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-56">
                            <DropdownMenuItem asChild onClick={() => router.push(`/ai-model-registry/${model.id}`)}>
                              <Eye className="w-4 h-4 mr-2" />
                              View Details
                            </DropdownMenuItem>
                            <DropdownMenuItem asChild onClick={() => router.push(`/ai-model-registry/${model.id}/versions`)} >
                              <GitBranch className="w-4 h-4 mr-2" />
                              Manage Versions
                            </DropdownMenuItem>
                            <DropdownMenuItem asChild onClick={() => router.push(`/ai-model-registry/${model.id}/deployments`)}>
                              <Rocket className="w-4 h-4 mr-2" />
                              Deployments
                            </DropdownMenuItem>
                            <DropdownMenuItem asChild onClick={() => router.push(`/ai-model-registry/${model.id}/metrics`)}>
                              <BarChart2 className="w-4 h-4 mr-2" />
                              Metrics
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem asChild onClick={() => router.push(`/ai-model-registry/${model.id}/edit`)}>
                              <Edit className="w-4 h-4 mr-2" />
                              Edit
                            </DropdownMenuItem>
                            <DropdownMenuItem asChild onClick={() => router.push(`/ai-model-registry/${model.id}/lineage`)}>
                              <History className="w-4 h-4 mr-2" />
                              Lineage
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem className="text-red-600" onClick={() => {
                              if (confirm(`Delete model "${model.name}"?`)) {
                                // Delete action
                              }
                            }}>
                              <Trash2 className="w-4 h-4 mr-2" />
                              Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between p-4 border-t">
              <div className="text-sm text-gray-500">
                Showing {(page - 1) * (filters.limit || 20) + 1} to {Math.min(page * (filters.limit || 20), total)} of {total} models
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page === 1}
                  onClick={() => handlePageChange(page - 1)}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page === totalPages}
                  onClick={() => handlePageChange(page + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}