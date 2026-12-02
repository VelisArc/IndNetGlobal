'use client';

import React, { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Users, Plus, Trash2, User, Shield, Network, Edit } from '@/components/icons/lucide-fallback';
import { useQuery } from '@tanstack/react-query';
import { useOrgId } from '@/hooks/useOrgId';
import { toast } from 'sonner';
import { Label } from '@/components/ui/label';

export function RoleHierarchyTab() {
  const orgId = useOrgId();
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editingHierarchy, setEditingHierarchy] = useState<{
    parent_role: string;
    child_role: string;
    notes?: string;
  } | null>(null);

  const { data: hierarchies, isLoading } = useQuery({
    queryKey: ['role-hierarchies', orgId],
    queryFn: async () => {
      const response = await fetch(`/api/v1/private/advanced-iam/role-hierarchy?orgId=${orgId}`);
      return response.json();
    },
    enabled: !!orgId,
    staleTime: 60000,
  });

  // Group hierarchies by parent role
  const groupedHierarchies = React.useMemo(() => {
    if (!hierarchies) return new Map();
    const groups = new Map<string, any[]>();
    hierarchies.forEach((h: any) => {
      if (!groups.has(h.parent_role)) {
        groups.set(h.parent_role, []);
      }
      groups.get(h.parent_role)!.push(h);
    });
    return groups;
  }, [hierarchies]);

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold">Role Hierarchy</h2>
        <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="h-4 w-4 mr-2" />
              Add Role Hierarchy
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Add Role Hierarchy</DialogTitle>
              <DialogDescription>
                Define role inheritance relationships. Child roles inherit permissions from parent roles.
              </DialogDescription>
            </DialogHeader>
            <CreateHierarchyForm
              onSuccess={() => setCreateDialogOpen(false)}
            />
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid gap-4">
        {/* Role Tree */}
        <Card>
          <CardHeader>
            <CardTitle>Role Inheritance Tree</CardTitle>
            <CardDescription>
              Roles and their inherited permissions
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="grid gap-4">
                {[...Array(5)].map((_, i) => (
                  <div key={i} className="h-4 bg-gray-200 rounded animate-pulse" />
                ))}
              </div>
            ) : hierarchies && hierarchies.length > 0 ? (
              <div className="space-y-4">
                {Array.from(groupedHierarchies.entries()).map(([parentRole, children]) => (
                  <RoleNode
                    key={parentRole}
                    role={parentRole}
                    children={children as any[]}
                    orgId={orgId || ''}
                  />
                ))}
              </div>
            ) : (
              <div className="text-center py-8">
                <Users className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                <h3 className="text-lg font-semibold mb-2">No role hierarchies defined</h3>
                <p className="text-muted-foreground mb-4">
                  Add role hierarchy relationships to enable permission inheritance.
                </p>
                <Button onClick={() => setCreateDialogOpen(true)}>
                  <Plus className="h-4 w-4 mr-2" />
                  Create First Relationship
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Bulk Actions */}
        <Card>
          <CardHeader>
            <CardTitle>Bulk Actions</CardTitle>
            <CardDescription>
              Manage role hierarchies at scale
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Button variant="outline">
                <Users className="h-4 w-4 mr-2" />
                Export Hierarchy
              </Button>
              <Button variant="outline">
                <Edit className="h-4 w-4 mr-2" />
                Import Bulk Relationships
              </Button>
              <Button variant="outline">
                <Shield className="h-4 w-4 mr-2" />
                Validate Inheritance
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function RoleNode({ role, children, orgId }: {
  role: string;
  children: any[];
  orgId: string;
}) {
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [roleToDelete, setRoleToDelete] = useState<string | null>(null);

  const handleDelete = async () => {
    if (!roleToDelete) return;
    try {
      await fetch(`/api/v1/private/advanced-iam/role-hierarchy?orgId=${orgId}&parent_role=${encodeURIComponent(role)}&child_role=${encodeURIComponent(roleToDelete)}`, {
        method: 'DELETE',
      });
      toast.success('Role hierarchy relationship removed');
      setDeleteDialogOpen(false);
      setRoleToDelete(null);
    } catch (error) {
      toast.error('Failed to remove role hierarchy');
    }
  };

  return (
    <div className="border-l-4 border-blue-200 pl-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <User className="h-5 w-5 text-blue-500" />
          <div>
            <Badge variant="secondary" className="text-sm">{role}</Badge>
            <p className="text-xs text-muted-foreground mt-1">
              Inherits from: {children.map(c => c.parent_role).join(', ')}
            </p>
          </div>
        </div>
        {children.length > 0 && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              // Show child roles
            }}
          >
            <Network className="h-4 w-4" />
          </Button>
        )}
      </div>

      {/* Child Roles */}
      <div className="ml-8 mt-2 space-y-2">
        {children.map((child) => (
          <div key={child.child_role} className="flex items-center justify-between p-2 bg-gray-50 rounded">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-gray-400" />
              <Badge variant="outline" className="text-sm">{child.child_role}</Badge>
              <span className="text-xs text-muted-foreground">
                (depth: {child.inheritance_depth})
              </span>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setRoleToDelete(child.child_role);
                setDeleteDialogOpen(true);
              }}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        ))}
      </div>

      {/* Delete Confirmation */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove Role Relationship</DialogTitle>
            <DialogDescription>
              Are you sure you want to remove the inheritance relationship between "{role}" and "{roleToDelete}"?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDeleteDialogOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDelete}>
              Remove
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function CreateHierarchyForm({ onSuccess }: { onSuccess: () => void }) {
  const [parentRole, setParentRole] = useState('');
  const [childRole, setChildRole] = useState('');
  const [notes, setNotes] = useState('');

  const ROLE_SUGGESTIONS = [
    'owner',
    'super_admin',
    'org_admin',
    'procurement_manager',
    'approver',
    'finance_viewer',
    'viewer',
    'product_designer',
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!parentRole || !childRole) {
      toast.error('Parent and child roles are required');
      return;
    }

    try {
      const response = await fetch('/api/v1/private/advanced-iam/role-hierarchy?orgId=', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          parent_role: parentRole,
          child_role: childRole,
          notes,
        }),
      });

      if (!response.ok) throw new Error('Failed to create role hierarchy');

      toast.success('Role hierarchy relationship created');
      onSuccess();
    } catch (error) {
      toast.error('Failed to create role hierarchy relationship');
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <Label htmlFor="parent-role">Parent Role (Inherits Permissions)</Label>
        <Input
          id="parent-role"
          placeholder="e.g., org_admin, procurement_manager"
          value={parentRole}
          onChange={(e) => setParentRole(e.target.value)}
          list="role-suggestions"
          className="mt-1"
        />
        <datalist id="role-suggestions">
          {ROLE_SUGGESTIONS.map((role) => (
            <option key={role} value={role} />
          ))}
        </datalist>
      </div>

      <div>
        <Label htmlFor="child-role">Child Role (Inherits From Parent)</Label>
        <Input
          id="child-role"
          placeholder="e.g., finance_viewer, approver"
          value={childRole}
          onChange={(e) => setChildRole(e.target.value)}
          list="role-suggestions"
          className="mt-1"
        />
        <datalist id="role-suggestions">
          {ROLE_SUGGESTIONS.map((role) => (
            <option key={role} value={role} />
          ))}
        </datalist>
      </div>

      <div>
        <Label htmlFor="notes">Notes (optional)</Label>
        <textarea
          id="notes"
          placeholder="Add context about this role relationship"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="mt-1 w-full px-3 py-2 border rounded-md"
          rows={2}
        />
      </div>

      <DialogFooter>
        <Button type="submit">Create Relationship</Button>
      </DialogFooter>
    </form>
  );
}