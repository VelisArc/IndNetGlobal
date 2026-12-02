'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { digitalAssetsApi } from '@/lib/digital-assets';
import { apiErrorMessage } from '@/lib/api';
import {
  Plus,
  RefreshCw,
  Trash2,
  Image,
  Loader2,
} from '@/components/icons/lucide-fallback';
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

const UploadSchema = z.object({
  original_filename: z.string().min(1, 'Filename is required'),
  storage_path: z.string().min(1, 'Storage path is required'),
  storage_key: z.string().min(1, 'Storage key is required'),
  mime_type: z.string().min(1, 'MIME type is required'),
  size_bytes: z.coerce.number().min(0),
  folder: z.string().optional(),
  description: z.string().optional(),
});

type DigitalAsset = NonNullable<
  ReturnType<typeof digitalAssetsApi.list> extends Promise<{ items: (infer T)[] }>
    ? T
    : never
>;

export default function DigitalAssetsPage() {
  const [assets, setAssets] = useState<DigitalAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const form = useForm<z.infer<typeof UploadSchema>>({
    resolver: zodResolver(UploadSchema),
    defaultValues: { original_filename: '', storage_path: '', storage_key: '', mime_type: 'application/octet-stream', size_bytes: 0 },
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await digitalAssetsApi.list({ limit: '50' });
      setAssets(res?.items ?? []);
    } catch (e: any) {
      toast.error(apiErrorMessage(e, 'Failed to load assets'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleCreate = async (values: z.infer<typeof UploadSchema>) => {
    try {
      await digitalAssetsApi.upload(values);
      form.reset();
      setOpen(false);
      await load();
      toast.success('Asset registered');
    } catch (e: any) {
      toast.error(apiErrorMessage(e, 'Failed to register asset'));
    }
  };

  const handleRemove = async (id: string) => {
    if (!window.confirm('Delete this asset?')) return;
    try {
      await digitalAssetsApi.remove(id);
      await load();
      toast.success('Deleted');
    } catch (e: any) {
      toast.error(apiErrorMessage(e, 'Failed to delete'));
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
          <h1 className="text-2xl font-semibold tracking-tight">Digital Asset Management</h1>
          <p className="text-muted-foreground">Store, version, and share organizational digital assets.</p>
        </div>
        <Button onClick={() => setOpen(true)}>
          <Plus size={18} className="mr-2" /> Register Asset
        </Button>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between p-4">
          <CardTitle>Assets</CardTitle>
          <Button size="sm" onClick={load}>
            <RefreshCw size={16} className="mr-2" /> Refresh
          </Button>
        </CardHeader>
        <CardContent>
          {assets.length === 0 ? (
            <EmptyState title="No digital assets" description="Register your first digital asset to get started." />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableCell>Filename</TableCell>
                  <TableCell className="text-center">MIME Type</TableCell>
                  <TableCell className="text-right">Size</TableCell>
                  <TableCell className="text-right">Actions</TableCell>
                </TableRow>
              </TableHeader>
              <TableBody>
                {assets.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell className="font-medium truncate" title={a.original_filename}>
                      <Image size={14} className="mr-2" /> {a.original_filename}
                    </TableCell>
                    <TableCell className="text-center text-xs">{a.mime_type}</TableCell>
                    <TableCell className="text-right text-xs">{Number(a.size_bytes / 1024).toFixed(1)} KB</TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="outline" onClick={() => handleRemove(a.id)}>
                        <Trash2 size={14} />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Modal open={open} onOpenChange={setOpen}>
        <form onSubmit={form.handleSubmit(handleCreate)} className="p-4">
          <ModalHeader>Register Digital Asset</ModalHeader>
          <ModalContent>
            <Form {...form}>
              <FormField
                control={form.control}
                name="original_filename"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Original Filename</FormLabel>
                    <FormControl {...field} placeholder="e.g. contract.pdf" />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="storage_path"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Storage Path</FormLabel>
                    <FormControl {...field} placeholder="/uploads/assets/..." />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="storage_key"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Storage Key</FormLabel>
                    <FormControl {...field} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="mime_type"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>MIME Type</FormLabel>
                    <FormControl {...field} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="size_bytes"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Size (bytes)</FormLabel>
                    <FormControl {...field} type="number" />
                    <FormMessage />
                  </FormItem>
                )}
              />
            </Form>
          </ModalContent>
          <ModalFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Register Asset</Button>
          </ModalFooter>
        </form>
      </Modal>
    </div>
  );
}
