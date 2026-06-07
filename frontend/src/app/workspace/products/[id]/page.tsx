'use client';

export const runtime = 'edge';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Package, Plus, Trash2 } from 'lucide-react';
import { apiDelete, apiGet, apiPost } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { getStatusBadge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import { Toaster, toast } from 'sonner';
import type { Blueprint } from '@/lib/types';

export default function BlueprintDetailPage() {
  const params = useParams();
  const router = useRouter();
  const [bp, setBp] = useState<Blueprint | null>(null);
  const [loading, setLoading] = useState(true);
  const [showAddItem, setShowAddItem] = useState(false);
  const [deleteItemId, setDeleteItemId] = useState<string | null>(null);

  const fetchBp = async () => {
    try {
      const data = await apiGet<Blueprint>(`/private/procurement/blueprints/${params.id}`);
      setBp(data);
    } catch {
      toast.error('Blueprint not found');
      router.push('/workspace/products');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (params.id) fetchBp();
  }, [params.id]);

  const addItem = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    try {
      await apiPost(`/private/procurement/blueprints/${params.id}/bom-items`, {
        component_name: fd.get('component_name'),
        component_code: fd.get('component_code') || undefined,
        quantity: Number(fd.get('quantity') || 1),
        target_cost: Number(fd.get('target_cost') || 0),
        unit: fd.get('unit') || undefined,
      });
      toast.success('BOM item added');
      setShowAddItem(false);
      fetchBp();
    } catch {
      toast.error('Failed to add item');
    }
  };

  const deleteItem = async () => {
    if (!deleteItemId) return;
    try {
      await apiDelete(`/private/procurement/bom-items/${deleteItemId}`);
      toast.success('Item removed');
      setDeleteItemId(null);
      fetchBp();
    } catch {
      toast.error('Failed to delete');
    }
  };

  if (loading) {
    return (
      <div className="space-y-5">
        <Skeleton variant="card" className="h-28" />
        <Skeleton variant="card" className="h-64" />
      </div>
    );
  }

  if (!bp) return null;

  const bomItems = bp.bom_items || [];
  const totalBomCost = bomItems.reduce((sum: number, item: any) =>
    sum + ((Number(item.quantity) || 0) * (Number(item.target_cost) || 0)), 0);

  return (
    <div className="space-y-5">
      <Toaster position="top-right" />
      <Link href="/workspace/products" className="inline-flex items-center gap-1 text-sm text-text-muted hover:text-primary-600">
        <ArrowLeft className="w-4 h-4" /> Back to Blueprints
      </Link>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-2xl font-bold text-text">{bp.name}</h2>
            {getStatusBadge(bp.status)}
          </div>
          {bp.description && <p className="mt-1 text-sm text-text-muted">{bp.description}</p>}
        </div>
        <Button onClick={() => setShowAddItem(true)} leftIcon={<Plus className="w-4 h-4" />}>Add BOM Item</Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card variant="premium"><p className="text-sm text-text-muted">BOM Items</p><p className="text-xl font-bold text-text">{bomItems.length}</p></Card>
        <Card variant="premium"><p className="text-sm text-text-muted">Est. Cost</p><p className="text-xl font-bold text-text">INR {totalBomCost.toLocaleString()}</p></Card>
        <Card variant="premium"><p className="text-sm text-text-muted">Status</p><p className="text-xl font-bold text-text capitalize">{bp.status}</p></Card>
      </div>

      {bomItems.length === 0 ? (
        <EmptyState
          icon={<Package className="w-8 h-8 text-text-light" />}
          title="No BOM items"
          description="Add components to build your bill of materials."
          action={{ label: 'Add Item', onClick: () => setShowAddItem(true) }}
        />
      ) : (
        <Card variant="premium" className="overflow-x-auto p-0">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-muted/60">
                <th className="px-4 py-3 text-left font-medium text-text-muted">Part / Component</th>
                <th className="px-4 py-3 text-left font-medium text-text-muted">Specification</th>
                <th className="px-4 py-3 text-right font-medium text-text-muted">Qty</th>
                <th className="px-4 py-3 text-right font-medium text-text-muted">Unit Cost</th>
                <th className="px-4 py-3 text-right font-medium text-text-muted">Total</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {bomItems.map((item: any, i: number) => {
                const quantity = Number(item.quantity) || 0;
                const unitCost = Number(item.target_cost) || 0;
                return (
                  <tr key={item.id || i} className="border-b border-border hover:bg-surface-hover">
                    <td className="px-4 py-3 font-medium text-text">{item.name || item.component_name || `Item ${i + 1}`}</td>
                    <td className="px-4 py-3 text-text-muted">{item.specification || item.component_code || '-'}</td>
                    <td className="px-4 py-3 text-right text-text">{quantity}</td>
                    <td className="px-4 py-3 text-right text-text">INR {unitCost.toLocaleString()}</td>
                    <td className="px-4 py-3 text-right font-medium text-text">INR {(quantity * unitCost).toLocaleString()}</td>
                    <td className="px-4 py-3 text-right">
                      <button onClick={() => setDeleteItemId(item.id)} className="rounded p-1 text-text-light hover:text-danger-500">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="font-semibold">
                <td colSpan={4} className="px-4 py-3 text-right text-text">Total Estimated Cost</td>
                <td className="px-4 py-3 text-right text-text">INR {totalBomCost.toLocaleString()}</td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        </Card>
      )}

      <Modal isOpen={showAddItem} onClose={() => setShowAddItem(false)} title="Add BOM Item">
        <form onSubmit={addItem} className="space-y-4">
          <Input label="Component Name" name="component_name" required placeholder="e.g., Steel Rod 12mm" />
          <Input label="Component Code / Specification" name="component_code" placeholder="e.g., Grade 304, 12mm x 6m" />
          <div className="grid grid-cols-2 gap-4">
            <Input label="Quantity" name="quantity" type="number" defaultValue="1" required />
            <Input label="Target Unit Cost (INR)" name="target_cost" type="number" defaultValue="0" required />
          </div>
          <Input label="Unit" name="unit" placeholder="pcs, kg, meter" />
          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={() => setShowAddItem(false)}>Cancel</Button>
            <Button type="submit">Add Item</Button>
          </div>
        </form>
      </Modal>

      <ConfirmationDialog
        isOpen={!!deleteItemId}
        onClose={() => setDeleteItemId(null)}
        onConfirm={deleteItem}
        title="Remove BOM Item"
        message="Are you sure you want to remove this item?"
        variant="danger"
      />
    </div>
  );
}
