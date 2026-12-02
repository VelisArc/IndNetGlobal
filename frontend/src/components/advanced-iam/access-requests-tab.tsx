'use client';

import React, { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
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
import { Key, Plus, Check, X, Shield } from 'lucide-react';
import { useAuthStore } from '@/stores/auth-store';
import { useQuery } from '@tanstack/react-query';
import { useOrgId } from '@/hooks/useOrgId';
import { toast } from 'sonner';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { CardFooter } from '@/components/ui/card';

// Access Requests Tab Component
export function AccessRequestsTab() {
  const { user } = useAuthStore();
  const orgId = useOrgId();
  const [createDialogOpen, setCreateDialogOpen] = useState(false);

  const { data: requests, isLoading } = useQuery({
    queryKey: ['access-requests', orgId],
    queryFn: async () => {
      const response = await fetch(`/api/v1/private/advanced-iam/access-requests?orgId=${orgId}`);
      return response.json();
    },
    enabled: !!orgId && !!user,
    staleTime: 30000,
  });

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold">Access Requests</h2>
        <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="h-4 w-4 mr-2" />
              New Access Request
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Create Access Request</DialogTitle>
              <DialogDescription>
                Request access to resources and permissions.
              </DialogDescription>
            </DialogHeader>
            <CreateAccessRequestForm
              onSuccess={() => {
                setCreateDialogOpen(false);
                // Invalidate and refetch
              }}
            />
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid gap-4">
        {isLoading ? (
          Array.from({ length: 5 }).map((_, i) => (
            <Card key={i}>
              <CardContent className="p-4">
                <div className="h-4 bg-gray-200 rounded animate-pulse mb-2" />
                <div className="h-3 bg-gray-200 rounded animate-pulse mb-2" />
                <div className="h-3 bg-gray-200 rounded animate-pulse w-24" />
              </CardContent>
            </Card>
          ))
        ) : requests && requests.length > 0 ? (
          requests.map((request: any) => (
            <AccessRequestCard key={request.id} request={request} />
          ))
        ) : (
          <Card>
            <CardContent className="pt-6">
              <div className="text-center py-8">
                <Shield className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                <h3 className="text-lg font-semibold mb-2">No access requests</h3>
                <p className="text-muted-foreground mb-4">
                  Create access requests to request permissions for resources.
                </p>
                <Button onClick={() => setCreateDialogOpen(true)}>
                  <Plus className="h-4 w-4 mr-2" />
                  Create Request
                </Button>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

function AccessRequestCard({ request }: { request: any }) {
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending': return 'warning';
      case 'approved': return 'success';
      case 'denied': return 'destructive';
      case 'expired': return 'secondary';
      case 'revoked': return 'secondary';
      default: return 'default';
    }
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between">
          <CardTitle className="text-base">{request.resource_type}</CardTitle>
          <Badge variant={getStatusColor(request.status) as any}>
            {request.status}
          </Badge>
        </div>
        <CardDescription>
          Request ID: {request.id.slice(0, 8)}...
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-2">
          <div>
            <span className="text-sm text-muted-foreground">Requested Permissions:</span>
            <div className="flex flex-wrap gap-2 mt-1">
              {request.requested_permissions?.slice(0, 3).map((perm: string) => (
                <Badge key={perm} variant="outline" className="text-xs">
                  {perm}
                </Badge>
              ))}
            </div>
          </div>
          {request.justification && (
            <div>
              <span className="text-sm text-muted-foreground">Justification:</span>
              <p className="text-sm mt-1">{request.justification}</p>
            </div>
          )}
        </div>
      </CardContent>
      <CardFooter className="border-t pt-4">
        <div className="flex items-center justify-between w-full">
          <span className="text-sm text-muted-foreground">
            Requested: {new Date(request.created_at).toLocaleString()}
          </span>
          {request.status === 'pending' && (
            <div className="flex gap-2">
              <Button size="sm" variant="outline">
                <Check className="h-4 w-4 mr-1" />
                Approve
              </Button>
              <Button size="sm" variant="outline" destructive>
                <X className="h-4 w-4 mr-1" />
                Deny
              </Button>
            </div>
          )}
        </div>
      </CardFooter>
    </Card>
  );
}

function CreateAccessRequestForm({ onSuccess }: { onSuccess: () => void }) {
  const [resourceType, setResourceType] = useState('');
  const [resourceId, setResourceId] = useState('');
  const [permissions, setPermissions] = useState<string[]>([]);
  const [justification, setJustification] = useState('');

  const RESOURCE_TYPES = [
    { value: 'product', label: 'Product' },
    { value: 'supplier', label: 'Supplier' },
    { value: 'order', label: 'Order' },
    { value: 'shipment', label: 'Shipment' },
    { value: 'document', label: 'Document' },
    { value: 'user', label: 'User/Account' },
    { value: 'system', label: 'System' },
  ];

  const PERMISSIONS = [
    'read',
    'write',
    'delete',
    'approve',
    'manage',
    'export',
    'import',
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resourceType || !resourceId) {
      toast.error('Resource type and ID are required');
      return;
    }

    try {
      const response = await fetch('/api/v1/private/advanced-iam/access-requests?orgId=', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resource_type: resourceType,
          resource_id: resourceId,
          permissions,
          justification,
        }),
      });

      if (!response.ok) throw new Error('Failed to create request');

      toast.success('Access request created successfully');
      onSuccess();
    } catch (error) {
      toast.error('Failed to create access request');
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="text-sm font-medium">Resource Type</label>
        <Select value={resourceType} onValueChange={setResourceType}>
          <SelectTrigger className="mt-1">
            <SelectValue placeholder="Select resource type" />
          </SelectTrigger>
          <SelectContent>
            {RESOURCE_TYPES.map((t) => (
              <SelectItem key={t.value} value={t.value}>
                {t.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div>
        <label className="text-sm font-medium">Resource ID</label>
        <input
          type="text"
          placeholder="Enter the resource identifier"
          value={resourceId}
          onChange={(e) => setResourceId(e.target.value)}
          className="mt-1 w-full px-3 py-2 border rounded-md"
        />
      </div>
      <div>
        <label className="text-sm font-medium">Requested Permissions</label>
        <div className="flex flex-wrap gap-2 mt-2">
          {PERMISSIONS.map((perm) => (
            <label key={perm} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={permissions.includes(perm)}
                onChange={() => setPermissions(prev =>
                  prev.includes(perm)
                    ? prev.filter(p => p !== perm)
                    : [...prev, perm]
                )}
                className="h-4 w-4"
              />
              <span className="text-sm capitalize">{perm}</span>
            </label>
          ))}
        </div>
      </div>
      <div>
        <label className="text-sm font-medium">Justification</label>
        <textarea
          placeholder="Why do you need access to this resource?"
          value={justification}
          onChange={(e) => setJustification(e.target.value)}
          className="mt-1 w-full px-3 py-2 border rounded-md"
          rows={3}
        />
      </div>
      <DialogFooter>
        <Button type="submit" disabled={!resourceType || !resourceId}>
          Submit Request
        </Button>
      </DialogFooter>
    </form>
  );
}