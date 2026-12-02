'use client';

import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { aiModelRegistryApi, useModel, useModelWithVersions, useVersions, useDeployments, useModelStatuses, useModelFrameworks, useModelTypes, useModelVisibilities } from '@/lib/ai-model-registry';
import { Model, ModelVersion, ModelDeployment, ModelStatus, ModelType, ModelFramework, ModelVisibility, ModelVersionStatus, DeploymentStatus, DeploymentTarget, UpdateModelDto } from '@/lib/ai-model-registry/types';
import { Button, Input, Textarea, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Badge, Card, CardContent, CardHeader, CardTitle, Tabs, TabsList, TabsTrigger, TabsContent, Table, TableHeader, TableRow, TableHead, TableBody, TableCell, DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, Label, Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, AlertDialog, AlertDialogTrigger, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogAction, AlertDialogCancel, Tooltip, TooltipProvider, TooltipTrigger, TooltipContent } from '@/components/ui';
import { Edit, Trash2, Download, Eye, Copy, Github, FileText, Box, Rocket, AlertTriangle, Clock, CheckCircle, XCircle, Loader2, BarChart2, GitBranch, History, RefreshCw, Plus, ChevronDown, ChevronUp, ExternalLink, Settings, Share2, Tag, Brain, Cpu, HardDrive, Database, Zap, Shield, Users, Globe, Lock, Unlock, Package, ArrowUpRight } from '@/components/icons/lucide-fallback';
import { formatDistanceToNow, format } from 'date-fns';

export default function ModelDetailPage() {
  const params = useParams();
  const router = useRouter();
  const modelId = params.id as string;
  const [activeTab, setActiveTab] = useState('overview');
  const [showEditDialog, setShowEditDialog] = useState(false);
  const [editForm, setEditForm] = useState<UpdateModelDto>({});

  const { data: model, isLoading: modelLoading, error: modelError, refetch: refetchModel } = useModel(modelId);
  const { data: versionsData, isLoading: versionsLoading } = useVersions(modelId);
  const { data: deploymentsData, isLoading: deploymentsLoading } = useDeployments({ model_id: modelId });
  const modelStatuses = useModelStatuses();
  const modelFrameworks = useModelFrameworks();
  const modelTypes = useModelTypes();

  const versions = versionsData?.versions || [];
  const deployments = deploymentsData?.deployments || [];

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

  const deploymentStatusColors: Record<DeploymentStatus, string> = {
    [DeploymentStatus.PENDING]: 'bg-gray-100 text-gray-800',
    [DeploymentStatus.BUILDING]: 'bg-blue-100 text-blue-800',
    [DeploymentStatus.DEPLOYING]: 'bg-orange-100 text-orange-800',
    [DeploymentStatus.RUNNING]: 'bg-green-100 text-green-800',
    [DeploymentStatus.SCALING]: 'bg-purple-100 text-purple-800',
    [DeploymentStatus.UPDATING]: 'bg-blue-100 text-blue-800',
    [DeploymentStatus.STOPPING]: 'bg-orange-100 text-orange-800',
    [DeploymentStatus.STOPPED]: 'bg-gray-100 text-gray-800',
    [DeploymentStatus.FAILED]: 'bg-red-100 text-red-800',
    [DeploymentStatus.ROLLED_BACK]: 'bg-red-100 text-red-800',
  };

  const versionStatusColors: Record<ModelVersionStatus, string> = {
    [ModelVersionStatus.PENDING]: 'bg-gray-100 text-gray-800',
    [ModelVersionStatus.TRAINING]: 'bg-blue-100 text-blue-800',
    [ModelVersionStatus.TRAINED]: 'bg-green-100 text-green-800',
    [ModelVersionStatus.VALIDATING]: 'bg-orange-100 text-orange-800',
    [ModelVersionStatus.VALIDATED]: 'bg-green-100 text-green-800',
    [ModelVersionStatus.FAILED]: 'bg-red-100 text-red-800',
    [ModelVersionStatus.ARCHIVED]: 'bg-gray-100 text-gray-800',
  };

  const handleEdit = () => {
    if (model) {
      setEditForm({
        name: model.name,
        description: model.description || '',
        visibility: model.visibility,
        tags: model.tags || [],
        is_favorite: model.is_favorite,
      });
      setShowEditDialog(true);
    }
  };

  const handleSaveEdit = async () => {
    try {
      await aiModelRegistryApi.updateModel(modelId, editForm);
      refetchModel();
      setShowEditDialog(false);
    } catch (error) {
      console.error('Failed to update model', error);
    }
  };

  const handleDelete = async () => {
    try {
      await aiModelRegistryApi.deleteModel(modelId);
      router.push('/ai-model-registry');
    } catch (error) {
      console.error('Failed to delete model', error);
    }
  };

  if (modelLoading) {
    return (
      <div className="p-6 space-y-4">
        {[...Array(3)].map((_, i) => (
          <div key={i} className="h-8 bg-gray-200 rounded animate-pulse" />
        ))}
      </div>
    );
  }

  if (!model) {
    return (
      <div className="p-6 text-center">
        <h2 className="text-xl font-medium text-gray-900">Model not found</h2>
        <Button onClick={() => router.push('/ai-model-registry')} className="mt-4">
          Back to Models
        </Button>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="w-16 h-16 rounded-xl bg-gray-100 flex items-center justify-center">
            <Brain className="w-8 h-8 text-gray-600" />
          </div>
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold text-gray-900">{model.name}</h1>
              <Badge className={statusColors[model.status]}>
                {model.status.replace('_', ' ')}
              </Badge>
              {model.is_favorite && (
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button variant="ghost" size="icon" className="text-yellow-500">
                        <Star className="w-4 h-4 fill-current" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Favorite</TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              )}
            </div>
            {model.description && (
              <p className="text-gray-600 mt-1">{model.description}</p>
            )}
            <div className="flex flex-wrap items-center gap-3 mt-3 text-sm text-gray-500">
              <span className="flex items-center gap-1">
                <Tag className="w-3 h-3" />
                {model.type.replace('_', ' ')}
              </span>
              <span className="flex items-center gap-1">
                <Package className="w-3 h-3" />
                {model.framework}
              </span>
              <span className="flex items-center gap-1">
                <Globe className="w-3 h-3" />
                {model.visibility}
              </span>
              <span className="flex items-center gap-1">
                <GitBranch className="w-3 h-3" />
                {model.version_count} versions
              </span>
              <span className="flex items-center gap-1">
                <Rocket className="w-3 h-3" />
                {model.deployment_count} deployments
              </span>
            </div>
          </div>
        </div>
        <div className="flex gap-2 sm:ml-auto">
          <Button variant="outline" onClick={handleEdit}>
            <Edit className="w-4 h-4 mr-2" />
            Edit
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline">
                <ChevronDown className="w-4 h-4 mr-2" />
                More
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuItem asChild onClick={() => router.push(`/ai-model-registry/${modelId}/versions`)}>
                <GitBranch className="w-4 h-4 mr-2" />
                Versions
              </DropdownMenuItem>
              <DropdownMenuItem asChild onClick={() => router.push(`/ai-model-registry/${modelId}/deployments`)}>
                <Rocket className="w-4 h-4 mr-2" />
                Deployments
              </DropdownMenuItem>
              <DropdownMenuItem asChild onClick={() => router.push(`/ai-model-registry/${modelId}/metrics`)}>
                <BarChart2 className="w-4 h-4 mr-2" />
                Metrics
              </DropdownMenuItem>
              <DropdownMenuItem asChild onClick={() => router.push(`/ai-model-registry/${modelId}/lineage`)}>
                <History className="w-4 h-4 mr-2" />
                Lineage
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="text-red-600" onClick={() => {
                if (confirm(`Delete model "${model.name}"?`)) {
                  handleDelete();
                }
              }}>
                <Trash2 className="w-4 h-4 mr-2" />
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid w-full grid-cols-5">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="versions">Versions</TabsTrigger>
          <TabsTrigger value="deployments">Deployments</TabsTrigger>
          <TabsTrigger value="metrics">Metrics</TabsTrigger>
          <TabsTrigger value="lineage">Lineage</TabsTrigger>
        </TabsList>

        {/* Overview Tab */}
        <TabsContent value="overview">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Model Info */}
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Model Information</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label className="text-xs text-gray-500">Model ID</Label>
                    <p className="font-mono text-sm text-gray-900">{model.id}</p>
                  </div>
                  <div>
                    <Label className="text-xs text-gray-500">Type</Label>
                    <p className="font-medium">{model.type.replace('_', ' ')}</p>
                  </div>
                  <div>
                    <Label className="text-xs text-gray-500">Framework</Label>
                    <p className="font-medium">{model.framework} {model.framework_version ? `v${model.framework_version}` : ''}</p>
                  </div>
                  <div>
                    <Label className="text-xs text-gray-500">Visibility</Label>
                    <p className="font-medium capitalize">{model.visibility}</p>
                  </div>
                  <div>
                    <Label className="text-xs text-gray-500">Created</Label>
                    <p className="font-medium">{format(new Date(model.created_at), 'PPp')}</p>
                  </div>
                  <div>
                    <Label className="text-xs text-gray-500">Last Updated</Label>
                    <p className="font-medium">{format(new Date(model.updated_at), 'PPp')}</p>
                  </div>
                  <div>
                    <Label className="text-xs text-gray-500">Created By</Label>
                    <p className="font-medium">{model.created_by}</p>
                  </div>
                  {model.updated_by && (
                    <div>
                      <Label className="text-xs text-gray-500">Updated By</Label>
                      <p className="font-medium">{model.updated_by}</p>
                    </div>
                  )}
                </div>

                {model.tags && model.tags.length > 0 && (
                  <div>
                    <Label className="text-xs text-gray-500">Tags</Label>
                    <div className="flex flex-wrap gap-2 mt-1">
                      {model.tags.map(tag => (
                        <Badge key={tag} variant="outline">{tag}</Badge>
                      ))}
                    </div>
                  </div>
                )}

                {model.metadata && (
                  <div>
                    <Label className="text-xs text-gray-500">Metadata</Label>
                    <pre className="mt-1 p-3 bg-gray-50 rounded text-xs overflow-auto max-h-64">
                      {JSON.stringify(model.metadata, null, 2)}
                    </pre>
                  </div>
                )}

                {model.documentation && (
                  <div>
                    <Label className="text-xs text-gray-500">Documentation</Label>
                    <div className="mt-1 space-y-2">
                      {model.documentation.readme && (
                        <div className="p-3 bg-gray-50 rounded">
                          <p className="text-sm text-gray-600">{model.documentation.readme}</p>
                        </div>
                      )}
                      {model.documentation.examples && model.documentation.examples.length > 0 && (
                        <div>
                          <p className="text-xs text-gray-500">Examples: {model.documentation.examples.length}</p>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {model.governance && (
                  <div className="border-t pt-4">
                    <Label className="text-xs text-gray-500">Governance</Label>
                    <div className="grid grid-cols-2 gap-4 mt-2 text-sm">
                      <div>
                        <p className="text-gray-500">Approval Required</p>
                        <p className="font-medium">{model.governance.approval_required ? 'Yes' : 'No'}</p>
                      </div>
                      {model.governance.risk_level && (
                        <div>
                          <p className="text-gray-500">Risk Level</p>
                          <p className="font-medium capitalize">{model.governance.risk_level}</p>
                        </div>
                      )}
                      {model.governance.data_classification && (
                        <div>
                          <p className="text-gray-500">Data Classification</p>
                          <p className="font-medium capitalize">{model.governance.data_classification}</p>
                        </div>
                      )}
                      {model.governance.compliance_checks && (
                        <div>
                          <p className="text-gray-500">Compliance Checks</p>
                          <p className="font-medium">
                            {Object.entries(model.governance.compliance_checks)
                              .filter(([, v]) => v)
                              .map(([k]) => k.toUpperCase())
                              .join(', ') || 'None'}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Quick Stats */}
            <Card>
              <CardHeader>
                <CardTitle>Quick Stats</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="text-center p-4 bg-gray-50 rounded-lg">
                  <p className="text-3xl font-bold text-gray-900">{model.version_count}</p>
                  <p className="text-sm text-gray-500">Total Versions</p>
                </div>
                <div className="text-center p-4 bg-gray-50 rounded-lg">
                  <p className="text-3xl font-bold text-gray-900">{model.deployment_count}</p>
                  <p className="text-sm text-gray-500">Total Deployments</p>
                </div>
                <div className="text-center p-4 bg-gray-50 rounded-lg">
                  <p className="text-3xl font-bold text-gray-900">{model.download_count}</p>
                  <p className="text-sm text-gray-500">Downloads</p>
                </div>
                {model.latest_version_tag && (
                  <div className="text-center p-4 bg-gray-50 rounded-lg">
                    <p className="text-lg font-bold text-gray-900">{model.latest_version_tag}</p>
                    <p className="text-sm text-gray-500">Latest Version</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Resource Requirements */}
          {model.metadata?.resource_requirements && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Cpu className="w-4 h-4" />
                  Resource Requirements
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {model.metadata.resource_requirements.cpu && (
                    <div className="p-3 bg-gray-50 rounded">
                      <p className="text-xs text-gray-500">CPU</p>
                      <p className="font-medium">{model.metadata.resource_requirements.cpu}</p>
                    </div>
                  )}
                  {model.metadata.resource_requirements.memory && (
                    <div className="p-3 bg-gray-50 rounded">
                      <p className="text-xs text-gray-500">Memory</p>
                      <p className="font-medium">{model.metadata.resource_requirements.memory}</p>
                    </div>
                  )}
                  {model.metadata.resource_requirements.gpu && (
                    <div className="p-3 bg-gray-50 rounded">
                      <p className="text-xs text-gray-500">GPU</p>
                      <p className="font-medium">{model.metadata.resource_requirements.gpu}</p>
                    </div>
                  )}
                  {model.metadata.resource_requirements.storage && (
                    <div className="p-3 bg-gray-50 rounded">
                      <p className="text-xs text-gray-500">Storage</p>
                      <p className="font-medium">{model.metadata.resource_requirements.storage}</p>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Explainability & Fairness */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {model.metadata?.explainability && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Shield className="w-4 h-4" />
                    Explainability
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-xs text-gray-500">Supported</p>
                      <p className="font-medium">{model.metadata.explainability.supported ? 'Yes' : 'No'}</p>
                    </div>
                    {model.metadata.explainability.methods && model.metadata.explainability.methods.length > 0 && (
                      <div>
                        <p className="text-xs text-gray-500">Methods</p>
                        <div className="flex flex-wrap gap-1">
                          {model.metadata.explainability.methods.map(m => (
                            <Badge key={m} variant="outline" className="text-xs">{m}</Badge>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            )}

            {model.metadata?.fairness && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Users className="w-4 h-4" />
                    Fairness Assessment
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-xs text-gray-500">Assessed</p>
                      <p className="font-medium">{model.metadata.fairness.assessed ? 'Yes' : 'No'}</p>
                    </div>
                    {model.metadata.fairness.metrics && (
                      <div>
                        <p className="text-xs text-gray-500">Metrics</p>
                        <pre className="text-xs bg-gray-50 p-2 rounded max-h-32 overflow-auto">
                          {JSON.stringify(model.metadata.fairness.metrics, null, 2)}
                        </pre>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </TabsContent>

        {/* Versions Tab */}
        <TabsContent value="versions">
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-lg font-medium">Versions ({versionsData?.total || 0})</h3>
            <Button asChild onClick={() => router.push(`/ai-model-registry/${modelId}/versions/create`)}>
              <Plus className="w-4 h-4 mr-2" />
              Create Version
            </Button>
          </div>

          {versionsLoading ? (
            <div className="space-y-4">
              {[...Array(3)].map((_, i) => (
                <Skeleton key={i} className="h-20 w-full" />
              ))}
            </div>
          ) : versions.length === 0 ? (
            <div className="text-center py-12">
              <GitBranch className="w-12 h-12 mx-auto text-gray-300 mb-4" />
              <h3 className="text-lg font-medium text-gray-900 mb-2">No versions yet</h3>
              <p className="text-gray-500 mb-4">Create your first model version</p>
              <Button asChild onClick={() => router.push(`/ai-model-registry/${modelId}/versions/create`)}>
                <Plus className="w-4 h-4 mr-2" />
                Create Version
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Version</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Baseline</TableHead>
                    <TableHead>Champion</TableHead>
                    <TableHead>Challenger</TableHead>
                    <TableHead>Created</TableHead>
                    <TableHead>Validated</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {versions.map(version => (
                    <TableRow key={version.id}>
                      <TableCell className="font-mono font-medium">{version.version}</TableCell>
                      <TableCell>
                        <Badge className={versionStatusColors[version.status]}>
                          {version.status.replace('_', ' ')}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center">
                        {version.is_baseline && <CheckCircle className="w-4 h-4 text-green-500 mx-auto" />}
                      </TableCell>
                      <TableCell className="text-center">
                        {version.is_champion && <CheckCircle className="w-4 h-4 text-blue-500 mx-auto" />}
                      </TableCell>
                      <TableCell className="text-center">
                        {version.is_challenger && <CheckCircle className="w-4 h-4 text-orange-500 mx-auto" />}
                      </TableCell>
                      <TableCell>{formatDistanceToNow(new Date(version.created_at), { addSuffix: true })}</TableCell>
                      <TableCell>{version.validated_at ? formatDistanceToNow(new Date(version.validated_at), { addSuffix: true }) : '-'}</TableCell>
                      <TableCell className="text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-8 w-8">
                              <ChevronDown className="w-4 h-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-56">
                            <DropdownMenuItem asChild onClick={() => router.push(`/ai-model-registry/versions/${version.id}`)}>
                              <Eye className="w-4 h-4 mr-2" />
                              View Details
                            </DropdownMenuItem>
                            <DropdownMenuItem asChild onClick={() => router.push(`/ai-model-registry/versions/${version.id}/artifacts`)}>
                              <Package className="w-4 h-4 mr-2" />
                              Artifacts
                            </DropdownMenuItem>
                            <DropdownMenuItem asChild onClick={() => router.push(`/ai-model-registry/versions/${version.id}/metrics`)}>
                              <BarChart2 className="w-4 h-4 mr-2" />
                              Metrics
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            {version.status !== ModelVersionStatus.VALIDATED && (
                              <DropdownMenuItem onClick={() => {
                                // Validate action
                              }}>
                                <CheckCircle className="w-4 h-4 mr-2" />
                                Mark Validated
                              </DropdownMenuItem>
                            )}
                            {version.is_champion && (
                              <DropdownMenuItem onClick={() => {
                                // Unset champion
                              }}>
                                <XCircle className="w-4 h-4 mr-2" />
                                Unset Champion
                              </DropdownMenuItem>
                            )}
                            {!version.is_champion && version.status === ModelVersionStatus.VALIDATED && (
                              <DropdownMenuItem onClick={() => {
                                // Set champion
                              }}>
                                <CheckCircle className="w-4 h-4 mr-2" />
                                Set as Champion
                              </DropdownMenuItem>
                            )}
                            <DropdownMenuSeparator />
                            <DropdownMenuItem className="text-red-600" onClick={() => {
                              if (confirm(`Delete version "${version.version}"?`)) {
                                // Delete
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
        </TabsContent>

        {/* Deployments Tab */}
        <TabsContent value="deployments">
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-lg font-medium">Deployments ({deploymentsData?.total || 0})</h3>
            <Button asChild onClick={() => router.push(`/ai-model-registry/${modelId}/deployments/create`)}>
              <Plus className="w-4 h-4 mr-2" />
              Create Deployment
            </Button>
          </div>

          {deploymentsLoading ? (
            <div className="space-y-4">
              {[...Array(3)].map((_, i) => (
                <Skeleton key={i} className="h-20 w-full" />
              ))}
            </div>
          ) : deployments.length === 0 ? (
            <div className="text-center py-12">
              <Rocket className="w-12 h-12 mx-auto text-gray-300 mb-4" />
              <h3 className="text-lg font-medium text-gray-900 mb-2">No deployments yet</h3>
              <p className="text-gray-500 mb-4">Deploy your model to start serving predictions</p>
              <Button asChild onClick={() => router.push(`/ai-model-registry/${modelId}/deployments/create`)}>
                <Plus className="w-4 h-4 mr-2" />
                Create Deployment
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Version</TableHead>
                    <TableHead>Target</TableHead>
                    <TableHead>Strategy</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Endpoint</TableHead>
                    <TableHead>Deployed</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {deployments.map(deployment => (
                    <TableRow key={deployment.id}>
                      <TableCell className="font-medium">{deployment.name}</TableCell>
                      <TableCell className="font-mono text-sm">{deployment.version_id?.slice(0, 8)}...</TableCell>
                      <TableCell><Badge variant="outline">{deployment.target}</Badge></TableCell>
                      <TableCell><Badge variant="outline">{deployment.strategy}</Badge></TableCell>
                      <TableCell>
                        <Badge className={deploymentStatusColors[deployment.status]}>
                          {deployment.status.replace('_', ' ')}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {deployment.endpoint_url ? (
                          <a href={deployment.endpoint_url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-blue-600 hover:underline text-sm">
                            <ExternalLink className="w-3 h-3" />
                            View
                          </a>
                        ) : (
                          <span className="text-gray-400">-</span>
                        )}
                      </TableCell>
                      <TableCell>{deployment.deployed_at ? formatDistanceToNow(new Date(deployment.deployed_at), { addSuffix: true }) : '-'}</TableCell>
                      <TableCell className="text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-8 w-8">
                              <ChevronDown className="w-4 h-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-56">
                            <DropdownMenuItem asChild onClick={() => router.push(`/ai-model-registry/deployments/${deployment.id}`)}>
                              <Eye className="w-4 h-4 mr-2" />
                              View Details
                            </DropdownMenuItem>
                            <DropdownMenuItem asChild onClick={() => router.push(`/ai-model-registry/deployments/${deployment.id}/metrics`)}>
                              <BarChart2 className="w-4 h-4 mr-2" />
                              Metrics
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            {deployment.status === DeploymentStatus.RUNNING && (
                              <>
                                <DropdownMenuItem onClick={() => {
                                  // Stop action
                                }}>
                                  <XCircle className="w-4 h-4 mr-2" />
                                  Stop
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => {
                                  // Scale action
                                }}>
                                  <Zap className="w-4 h-4 mr-2" />
                                  Scale
                                </DropdownMenuItem>
                              </>
                            )}
                            {deployment.status === DeploymentStatus.STOPPED && (
                              <DropdownMenuItem onClick={() => {
                                // Start action
                              }}>
                                <CheckCircle className="w-4 h-4 mr-2" />
                                Start
                              </DropdownMenuItem>
                            )}
                            <DropdownMenuSeparator />
                            <DropdownMenuItem className="text-red-600" onClick={() => {
                              if (confirm(`Delete deployment "${deployment.name}"?`)) {
                                // Delete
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
        </TabsContent>

        {/* Metrics Tab */}
        <TabsContent value="metrics">
          <Card>
            <CardHeader>
              <CardTitle>Model Metrics</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-gray-500">Metrics visualization coming soon. Use the API to query metrics for this model.</p>
              <div className="mt-4 p-4 bg-gray-50 rounded font-mono text-sm">
                <p>GET /api/ai-model-registry/metrics?model_id={modelId}</p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Lineage Tab */}
        <TabsContent value="lineage">
          <Card>
            <CardHeader>
              <CardTitle>Model Lineage</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-gray-500">Lineage graph visualization coming soon.</p>
              <div className="mt-4 p-4 bg-gray-50 rounded font-mono text-sm">
                <p>GET /api/ai-model-registry/models/{modelId}/lineage</p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

// Need to import Star icon
import { Star } from '@/components/icons/lucide-fallback';
import { Skeleton } from '@/components/ui/skeleton';