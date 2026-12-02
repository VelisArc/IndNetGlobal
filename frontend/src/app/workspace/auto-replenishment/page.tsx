'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { autoReplenishmentApi } from '@/lib/auto-replenishment';
import { apiErrorMessage } from '@/lib/api';
import { RefreshCw, Trash2, Package, Loader2, Activity, TrendingUp } from '@/components/icons/lucide-fallback';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Modal, ModalHeader, ModalContent, ModalFooter } from '@/components/ui/modal';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useForm } from 'react-hook-form';

const RpSchema = z.object({
  item_id: z.string().min(1, 'Item ID is required'),
  min_quantity: z.coerce.number().min(0),
  max_quantity: z.coerce.number().min(0),
  reorder_quantity: z.coerce.number().min(0),
  lead_time_days: z.coerce.number().min(0),
});

const SrSchema = z.object({
  supplier_id: z.string().min(1, 'Supplier ID is required'),
  ranking: z.enum(['approved', 'watchlist', 'blacklisted']),
  quality_score: z.coerce.number().min(0).max(100),
  delivery_score: z.coerce.number().min(0).max(100),
  price_score: z.coerce.number().min(0).max(100),
});

export default function AutoReplenishmentPage() {
  const [reorderPoints, setReorderPoints] = useState<any[]>([]);
  const [autoPos, setAutoPos] = useState<any[]>([]);
  const [rankings, setRankings] = useState<any[]>([]);
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [rpOpen, setRpOpen] = useState(false);
  const [srOpen, setSrOpen] = useState(false);
  const rpForm = useForm<z.infer<typeof RpSchema>>({
    resolver: zodResolver(RpSchema),
    defaultValues: { item_id: '', min_quantity: 0, max_quantity: 0, reorder_quantity: 0, lead_time_days: 7 },
  });
  const srForm = useForm<z.infer<typeof SrSchema>>({
    resolver: zodResolver(SrSchema),
    defaultValues: { supplier_id: '', ranking: 'approved', quality_score: 0, delivery_score: 0, price_score: 0 },
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [rp, po, sr, sug] = await Promise.all([
        autoReplenishmentApi.listReorderPoints(),
        autoReplenishmentApi.listAutoPos(),
        autoReplenishmentApi.listSupplierRankings(),
        autoReplenishmentApi.replenishmentSuggestions(),
      ]);
      setReorderPoints(rp ?? []);
      setAutoPos(po ?? []);
      setRankings(sr ?? []);
      setSuggestions(sug ?? []);
    } catch (e: any) {
      toast.error(apiErrorMessage(e, 'Failed to load replenishment data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleCreateRp = async (values: z.infer<typeof RpSchema>) => {
    try {
      await autoReplenishmentApi.createReorderPoint(values);
      rpForm.reset();
      setRpOpen(false);
      await load();
      toast.success('Reorder point created');
    } catch (e: any) {
      toast.error(apiErrorMessage(e, 'Failed to create reorder point'));
    }
  };

  const handleCreateSr = async (values: z.infer<typeof SrSchema>) => {
    try {
      await autoReplenishmentApi.upsertSupplierRanking(values);
      srForm.reset();
      setSrOpen(false);
      await load();
      toast.success('Supplier ranking saved');
    } catch (e: any) {
      toast.error(apiErrorMessage(e, 'Failed to save ranking'));
    }
  };

  if (loading) {
    return (
      <div className="p-6">
        <Toaster />
        <div className="flex items-center gap-2 text-muted-foreground">
          <Skeleton className="h-4 w-24" /> <Skeleton className="h-4 w-48" />
        </div>
      </div>
    );
  }

  return (
    <div className="p-6">
      <Toaster />
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Auto Replenishment</h1>
          <p className="text-muted-foreground">Manage reorder points, auto purchase orders, and supplier rankings.</p>
        </div>
        <Button onClick={() => setRpOpen(true)}><Package size={18} className="mr-2" /> Reorder Point</Button>
        <Button onClick={() => setSrOpen(true)} variant="outline"><TrendingUp size={18} className="mr-2" /> Supplier Ranking</Button>
      </div>

      <div className="grid gap-6 md:grid-cols-4">
        <Card>
          <CardHeader className="p-4"><CardTitle>Reorder Points</CardTitle></CardHeader>
          <CardContent>
            {reorderPoints.length === 0 ? <EmptyState title="No reorder points" /> : (
              <Table><TableBody>
                {reorderPoints.map((rp) => (
                  <TableRow key={rp.id}>
                    <TableCell className="font-medium text-xs">{rp.item_id}</TableCell>
                    <TableCell className="text-center text-xs">{rp.min_quantity}</TableCell>
                    <TableCell className="text-right text-xs">{rp.reorder_quantity}</TableCell>
                  </TableRow>
                ))}
              </TableBody></Table>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="p-4"><CardTitle>Auto POs</CardTitle></CardHeader>
          <CardContent>
            {autoPos.length === 0 ? <EmptyState title="No auto POs" /> : (
              <Table><TableBody>
                {autoPos.map((po) => (
                  <TableRow key={po.id}>
                    <TableCell className="font-medium text-xs">{po.po_number}</TableCell>
                    <TableCell className="text-center"><Badge variant="outline">{po.status}</Badge></TableCell>
                    <TableCell className="text-right text-xs">{po.total_amount}</TableCell>
                  </TableRow>
                ))}
              </TableBody></Table>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="p-4"><CardTitle>Supplier Rankings</CardTitle></CardHeader>
          <CardContent>
            {rankings.length === 0 ? <EmptyState title="No rankings" /> : (
              <Table><TableBody>
                {rankings.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-medium text-xs">{r.supplier_id}</TableCell>
                    <TableCell className="text-center"><Badge variant={r.ranking === 'approved' ? 'default' : 'outline'}>{r.ranking}</Badge></TableCell>
                    <TableCell className="text-right text-xs">{r.composite_score}</TableCell>
                  </TableRow>
                ))}
              </TableBody></Table>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="p-4"><CardTitle>Suggestions</CardTitle></CardHeader>
          <CardContent>
            {suggestions.length === 0 ? <EmptyState title="No suggestions" /> : (
              <Table><TableBody>
                {suggestions.map((s) => (
                  <TableRow key={s.reorder_point_id}>
                    <TableCell className="font-medium text-xs">{s.item_id}</TableCell>
                    <TableCell className="text-center text-xs">{s.reorder_quantity}</TableCell>
                    <TableCell className="text-right text-xs">{s.suggested_action}</TableCell>
                  </TableRow>
                ))}
              </TableBody></Table>
            )}
          </CardContent>
        </Card>
      </div>

      <Modal open={rpOpen} onOpenChange={setRpOpen}>
        <form onSubmit={rpForm.handleSubmit(handleCreateRp)} className="p-4">
          <ModalHeader>Create Reorder Point</ModalHeader>
          <ModalContent>
            <Form {...rpForm}>
              <FormField control={rpForm.control} name="item_id" render={({ field }) => (
                <FormItem><FormLabel>Item ID</FormLabel><FormControl {...field} placeholder="SKU-001" /><FormMessage /></FormItem>
              )} />
              <FormField control={rpForm.control} name="min_quantity" render={({ field }) => (
                <FormItem><FormLabel>Min Quantity</FormLabel><FormControl {...field} type="number" /><FormMessage /></FormItem>
              )} />
              <FormField control={rpForm.control} name="reorder_quantity" render={({ field }) => (
                <FormItem><FormLabel>Reorder Qty</FormLabel><FormControl {...field} type="number" /><FormMessage /></FormItem>
              )} />
              <FormField control={rpForm.control} name="lead_time_days" render={({ field }) => (
                <FormItem><FormLabel>Lead Time (days)</FormLabel><FormControl {...field} type="number" /><FormMessage /></FormItem>
              )} />
            </Form>
          </ModalContent>
          <ModalFooter>
            <Button type="button" variant="outline" onClick={() => setRpOpen(false)}>Cancel</Button>
            <Button type="submit">Create</Button>
          </ModalFooter>
        </form>
      </Modal>

      <Modal open={srOpen} onOpenChange={setSrOpen}>
        <form onSubmit={srForm.handleSubmit(handleCreateSr)} className="p-4">
          <ModalHeader>Supplier Ranking</ModalHeader>
          <ModalContent>
            <Form {...srForm}>
              <FormField control={srForm.control} name="supplier_id" render={({ field }) => (
                <FormItem><FormLabel>Supplier ID</FormLabel><FormControl {...field} /><FormMessage /></FormItem>
              )} />
              <FormField control={srForm.control} name="ranking" render={({ field }) => (
                <FormItem><FormLabel>Ranking</FormLabel><FormControl {...field} /><FormMessage /></FormItem>
              )} />
              <FormField control={srForm.control} name="quality_score" render={({ field }) => (
                <FormItem><FormLabel>Quality Score</FormLabel><FormControl {...field} type="number" /><FormMessage /></FormItem>
              )} />
            </Form>
          </ModalContent>
          <ModalFooter>
            <Button type="button" variant="outline" onClick={() => setSrOpen(false)}>Cancel</Button>
            <Button type="submit">Save</Button>
          </ModalFooter>
        </form>
      </Modal>
    </div>
  );
}
