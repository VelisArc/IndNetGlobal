'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { workflowApi } from '@/lib/workflow-engine';
import { apiErrorMessage } from '@/lib/api';
import {
  Plus,
  RefreshCw,
  Play,
  Trash2,
  Edit3,
  FileText,
  Loader2,
  ChevronRight,
} from '@/components/icons/lucide-fallback';
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Modal, ModalHeader, ModalContent, ModalFooter } from '@/components/ui/modal';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useForm } from 'react-hook-form';

const CreateDefinitionSchema = z.object({
  name: z.string().min(2, 'Name is required'),
  description: z.string().optional(),
  status: z.enum(['draft', 'active', 'archived']),
});

type WorkflowDefinition = NonNullable<
  ReturnType<typeof workflowApi.listDefinitions> extends Promise<{ items: (infer T)[] }>
    ? T
    : never
>;

export default function WorkflowEnginePage() {
  const [definitions, setDefinitions] = useState<WorkflowDefinition[]>([]);
  const [executions, setExecutions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const form = useForm<z.infer<typeof CreateDefinitionSchema>>({
    resolver: zodResolver(CreateDefinitionSchema),
    defaultValues: { name: '', description: '', status: 'draft' },
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [defs, execs] = await Promise.all([
        workflowApi.listDefinitions({ limit: '50' }),
        workflowApi.listExecutions({ limit: '20' }),
      ]);
      setDefinitions(defs?.items ?? []);
      setExecutions(execs?.items ?? []);
    } catch (e: any) {
      toast.error(apiErrorMessage(e, 'Failed to load workflows'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleCreate = async (values: z.infer<typeof CreateDefinitionSchema>) => {
    try {
      await workflowApi.createDefinition(values);
      form.reset();
      setOpen(false);
      await load();
      toast.success('Workflow definition created');
    } catch (e: any) {
      toast.error(apiErrorMessage(e, 'Failed to create workflow definition'));
    }
  };

  const handleStart = async (id: string) => {
    try {
      await workflowApi.startExecution({ definition_id: id });
      await load();
      toast.success('Workflow execution started');
    } catch (e: any) {
      toast.error(apiErrorMessage(e, 'Failed to start execution'));
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this workflow definition?')) return;
    try {
      await workflowApi.deleteDefinition(id);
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
          <h1 className="text-2xl font-semibold tracking-tight">Workflow Engine</h1>
          <p className="text-muted-foreground">Design, execute, and monitor multi-step business workflows.</p>
        </div>
        <Button onClick={() => setOpen(true)}>
          <Plus size={18} className="mr-2" /> New Definition
        </Button>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between p-4">
            <CardTitle>Definitions</CardTitle>
            <Button size="sm" onClick={load}>
              <RefreshCw size={16} className="mr-2" /> Refresh
            </Button>
          </CardHeader>
          <CardContent>
            {definitions.length === 0 ? (
              <EmptyState title="No workflow definitions" description="Create your first workflow definition to automate business processes." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableCell>Name</TableCell>
                    <TableCell className="text-center">Status</TableCell>
                    <TableCell className="text-right">Actions</TableCell>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {definitions.map((d) => (
                    <TableRow key={d.id}>
                      <TableCell className="font-medium">{d.name}</TableCell>
                      <TableCell className="text-center">
                        <Badge variant={d.status === 'active' ? 'default' : 'secondary'}>
                          {d.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" onClick={() => handleStart(d.id)}>
                          <Play size={14} className="mr-1" /> Run
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
          <CardFooter className="p-4 pt-0">
            {definitions.length > 0 && (
              <Button size="sm" asChild>
                <a href="/workspace/workflow-engine/executions">View Executions {<ChevronRight size={14} className="ml-1" />}</a>
              </Button>
            )}
          </CardFooter>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between p-4">
            <CardTitle>Recent Executions</CardTitle>
          </CardHeader>
          <CardContent>
            {executions.length === 0 ? (
              <EmptyState title="No executions yet" description="Start a workflow definition to see executions here." />
            ) : (
              <Table>
                <TableBody>
                  {executions.slice(0, 8).map((e) => (
                    <TableRow key={e.id}>
                      <TableCell className="font-medium truncate" title={e.id}>
                        {e.id.slice(0, 8)}...
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge variant="outline">{e.status}</Badge>
                      </TableCell>
                      <TableCell className="text-right text-xs text-muted-foreground">
                        {new Date(e.created_at).toLocaleString()}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      <Modal open={open} onOpenChange={setOpen}>
        <form onSubmit={form.handleSubmit(handleCreate)} className="p-4">
          <ModalHeader>Create Workflow Definition</ModalHeader>
          <ModalContent>
            <Form {...form}>
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Name</FormLabel>
                    <FormControl {...field} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Description</FormLabel>
                    <FormControl {...field} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="status"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Status</FormLabel>
                    <Select {...field} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select status" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="draft">Draft</SelectItem>
                          <SelectItem value="active">Active</SelectItem>
                          <SelectItem value="archived">Archived</SelectItem>
                        </SelectContent>
                      </FormControl>
                    </Select>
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
            <Button type="submit">Create Definition</Button>
          </ModalFooter>
        </form>
      </Modal>
    </div>
  );
}
