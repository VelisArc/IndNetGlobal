'use client';

import React, { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Shield, Plus, Edit, Trash2, Clone, Copy, Check, X } from '@/components/icons/lucide-fallback';
import { useAuthStore } from '@/stores/auth-store';
import {
  PermissionTemplate,
  createPermissionTemplate,
  listPermissionTemplates,
  updatePermissionTemplate,
  deletePermissionTemplate,
  clonePermissionTemplate,
} from '@/lib/advanced-iam';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useOrgId } from '@/hooks/useOrgId';
import { toast } from 'sonner';

const PERMISSION_CATEGORIES = [
  { category: 'products', permissions: ['products:read', 'products:write', 'products:delete'] },
  { category: 'suppliers', permissions: ['suppliers:read', 'suppliers:write', 'suppliers:disable'] },
  { category: 'quotes', permissions: ['quotes:read', 'quotes:write', 'quotes:cancel'] },
  { category: 'orders', permissions: ['orders:read', 'orders:write', 'orders:cancel'] },
  { category: 'inventory', permissions: ['inventory:read', 'inventory:write', 'inventory:adjust'] },
  { category: 'shipments', permissions: ['shipments:read', 'shipments:write', 'shipments:track'] },
  { category: 'documents', permissions: ['documents:read', 'documents:write', 'documents:delete'] },
  { category: 'analytics', permissions: ['analytics:read', 'analytics:export'] },
  { category: 'iam', permissions: ['iam:users:read', 'iam:users:write', 'iam:teams:read', 'iam:connections:read'] },
  { category: 'approvals', permissions: ['approvals:read', 'approvals:decide'] },
];

export function PermissionTemplatesTab() {
  const { user } = useAuthStore();
  const orgId = useOrgId();
  const queryClient = useQueryClient();
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<PermissionTemplate | null>(null);
  const [cloningTemplate, setCloningTemplate] = useState<PermissionTemplate | null>(null);

  const { data: templates, isLoading } = useQuery({
    queryKey: ['permission-templates', orgId],
    queryFn: () => listPermissionTemplates(orgId || '', { status: 'active' }),
    enabled: !!orgId && !!user,
    staleTime: 5 * 60 * 1000,
  });

  const createMutation = useMutation({
    mutationFn: (data: Omit<PermissionTemplate, 'id' | 'organization_id' | 'status' | 'is_system' | 'created_at' | 'updated_at' | 'inheritance_level'>) =>
      createPermissionTemplate(orgId || '', data),
    onSuccess: () => {
      queryClient.invalidateQueries(['permission-templates', orgId]);
      setCreateDialogOpen(false);
      toast.success('Permission template created successfully');
    },
    onError: (error: any) => {
      toast.error(error?.message || 'Failed to create permission template');
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<PermissionTemplate> }) =>
      updatePermissionTemplate(orgId || '', id, data),
    onSuccess: () => {
      queryClient.invalidateQueries(['permission-templates', orgId]);
      setEditingTemplate(null);
      toast.success('Permission template updated successfully');
    },
    onError: (error: any) => {
      toast.error(error?.message || 'Failed to update permission template');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deletePermissionTemplate(orgId || '', id),
    onSuccess: () => {
      queryClient.invalidateQueries(['permission-templates', orgId]);
      toast.success('Permission template deleted');
    },
    onError: (error: any) => {
      toast.error(error?.message || 'Failed to delete permission template');
    },
  });

  const handleCreate = (data: {
    name: string;
    description: string;
    template_type: 'role_based' | 'resource_based' | 'conditional' | 'hierarchical';
    permissions: string[];
  }) => {
    createMutation.mutate({
      name: data.name,
      description: data.description,
      template_type: data.template_type,
      permissions: data.permissions,
    });
  };

  const handleUpdate = (data: {
    name: string;
    description: string;
    permissions: string[];
  }) => {
    if (editingTemplate) {
      updateMutation.mutate({
        id: editingTemplate.id,
        data: {
          name: data.name,
          description: data.description,
          permissions: data.permissions,
        },
      });
    }
  };

  const handleDelete = (id: string) => {
    if (confirm('Are you sure you want to delete this permission template?')) {
      deleteMutation.mutate(id);
    }
  };

  const handleClone = (template: PermissionTemplate) => {
    setCloningTemplate(template);
  };

  const handleDoClone = (newName: string) => {
    if (cloningTemplate && orgId) {
      clonePermissionTemplate(orgId, {
        source_template_id: cloningTemplate.id,
        new_name: newName,
      }).then(() => {
        toast.success('Permission template cloned successfully');
        setCloningTemplate(null);
      }).catch((error: any) => {
        toast.error(error?.message || 'Failed to clone permission template');
      });
    }
  };

  const [selectedPermissions, setSelectedPermissions] = useState<string[]>([]);
  const [selectedPerms, setSelectedPerms] = useState<string[]>([]);

  const togglePermission = (permission: string) => {
    setSelectedPerms((prev) =>
      prev.includes(permission)
        ? prev.filter((p) => p !== permission)
        : [...prev, permission],
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold">Permission Templates</h2>
        <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="h-4 w-4 mr-2" />
              Create Template
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>Create Permission Template</DialogTitle>
              <DialogDescription>
                Define reusable permission sets for roles and resources.
              </DialogDescription>
            </DialogHeader>
            <CreateTemplateForm onSubmit={handleCreate} />
          </DialogContent>
        </Dialog>
      </div>

      {isLoading ? (
        <div className="grid gap-4">
          {[...Array(3)].map((_, i) => (
            <Card key={i}>
              <CardContent className="p-4">
                <div className="h-4 bg-gray-200 rounded animate-pulse mb-2" />
                <div className="h-3 bg-gray-200 rounded animate-pulse mb-2" />
                <div className="flex gap-2">
                  <div className="h-5 bg-gray-200 rounded-full animate-pulse w-20" />
                  <div className="h-5 bg-gray-200 rounded-full animate-pulse w-20" />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <div className="grid gap-4">
          {templates?.map((template) => (
            <Card key={template.id}>
              <CardContent className="p-4">
                <div className="flex items-start justify-between">
                  <div className="space-y-1">
                    <h3 className="font-semibold text-lg">{template.name}</h3>
                    {template.description && (
                      <p className="text-sm text-muted-foreground">{template.description}</p>
                    )}
                    <div className="flex flex-wrap gap-2 mt-2">
                      {template.permissions.slice(0, 5).map((perm) => (
                        <Badge key={perm} variant="outline" className="text-xs">
                          {perm}
                        </Badge>
                      ))}
                      {template.permissions.length > 5 && (
                        <Badge variant="outline" className="text-xs">
                          +{template.permissions.length - 5} more
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-2 mt-2">
                      <Badge variant="secondary" className="text-xs">
                        {template.template_type.replace('_', ' ')}
                      </Badge>
                      <Badge
                        variant={template.status === 'active' ? 'default' : 'outline'}
                        className="text-xs"
                      >
                        {template.status}
                      </Badge>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setEditingTemplate(template)}
                    >
                      <Edit className="h-4 w-4" />
                      <span className="sr-only">Edit</span>
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDelete(template.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                      <span className="sr-only">Delete</span>
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleClone(template)}
                    >
                      <Clone className="h-4 w-4" />
                      <span className="sr-only">Clone</span>
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {templates?.length === 0 && !isLoading && (
        <div className="text-center py-12">
          <Shield className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
          <h3 className="text-lg font-semibold mb-2">No permission templates yet</h3>
          <p className="text-muted-foreground mb-4">
            Create permission templates to define reusable permission sets for roles.
          </p>
          <Button onClick={() => setCreateDialogOpen(true)}>
            <Plus className="h-4 w-4 mr-2" />
            Create First Template
          </Button>
        </div>
      )}

      {/* Edit Dialog */}
      {editingTemplate && (
        <Dialog open={!!editingTemplate} onOpenChange={(open) => !open && setEditingTemplate(null)}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>Edit Permission Template</DialogTitle>
              <DialogDescription>
                Update the permissions and settings for this template.
              </DialogDescription>
            </DialogHeader>
            <EditTemplateForm
              template={editingTemplate}
              onSubmit={handleUpdate}
              onCancel={() => setEditingTemplate(null)}
            />
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

function CreateTemplateForm({ onSubmit }: { onSubmit: (data: any) => void }) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [templateType, setTemplateType] = useState<'role_based' | 'resource_based' | 'conditional' | 'hierarchical'>('role_based');
  const [selectedPerms, setSelectedPerms] = useState<string[]>([]);
  const [showPermissionSelector, setShowPermissionSelector] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Template name is required');
      return;
    }
    onSubmit({
      name,
      description,
      template_type: templateType,
      permissions: selectedPerms,
    });
  };

  const togglePermission = (permission: string) => {
    setSelectedPerms((prev) =>
      prev.includes(permission)
        ? prev.filter((p) => p !== permission)
        : [...prev, permission],
    );
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="text-sm font-medium">Template Name</label>
        <Input
          placeholder="e.g., Finance Team Full Access"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="mt-1"
        />
      </div>
      <div>
        <label className="text-sm font-medium">Description</label>
        <Textarea
          placeholder="Describe the purpose and scope of this template"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="mt-1"
        />
      </div>
      <div>
        <label className="text-sm font-medium">Template Type</label>
        <Select value={templateType} onValueChange={(v) => setTemplateType(v as any)}>
          <SelectTrigger className="mt-1">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="role_based">Role-Based</SelectItem>
            <SelectItem value="resource_based">Resource-Based</SelectItem>
            <SelectItem value="conditional">Conditional</SelectItem>
            <SelectItem value="hierarchical">Hierarchical</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div>
        <label className="text-sm font-medium">Permissions</label>
        <Button
          type="button"
          variant="outline"
          onClick={() => setShowPermissionSelector(!showPermissionSelector)}
          className="mt-1"
        >
          {selectedPerms.length} selected
        </Button>
        {showPermissionSelector && (
          <div className="border rounded-md p-3 mt-2 max-h-60 overflow-y-auto">
            {PERMISSION_CATEGORIES.map((cat: any) => (
              <div key={cat.category} className="mb-3">
                <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  {cat.category}
                </h4>
                <div className="flex flex-wrap gap-2 mt-1">
                  {cat.permissions.map((perm: string) => (
                    <label key={perm} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={selectedPerms.includes(perm)}
                        onChange={() => togglePermission(perm)}
                        className="h-4 w-4"
                      />
                      <span className="text-sm">{perm}</span>
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      <DialogFooter>
        <Button type="submit" disabled={!name.trim()}>
          Create Template
        </Button>
      </DialogFooter>
    </form>
  );
}

function EditTemplateForm({ template, onSubmit, onCancel }: {
  template: PermissionTemplate;
  onSubmit: (data: any) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(template.name);
  const [description, setDescription] = useState(template.description || '');
  const [selectedPerms, setSelectedPerms] = useState<string[]>(template.permissions);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      name,
      description,
      permissions: selectedPerms,
    });
  };

  const togglePermission = (permission: string) => {
    setSelectedPerms((prev) =>
      prev.includes(permission)
        ? prev.filter((p) => p !== permission)
        : [...prev, permission],
    );
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="text-sm font-medium">Template Name</label>
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="mt-1"
        />
      </div>
      <div>
        <label className="text-sm font-medium">Description</label>
        <Textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="mt-1"
        />
      </div>
      <div>
        <label className="text-sm font-medium">Permissions</label>
        <Button
          type="button"
          variant="outline"
          onClick={() => {}}
          className="mt-1 w-full"
        >
          {selectedPerms.length} permissions selected
        </Button>
      </div>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit">Update Template</Button>
      </DialogFooter>
    </form>
  );
}