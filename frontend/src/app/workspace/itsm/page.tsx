'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Toaster, toast } from 'sonner';
import { apiGet, apiPost, apiErrorMessage } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Modal, ModalContent, ModalDescription, ModalFooter, ModalHeader, ModalTitle } from '@/components/ui/modal';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import {
  AlertCircle,
  Bug,
  Plus,
  RefreshCw,
  Play,
  User,
  Clock,
  ShieldAlert,
  FileText,
} from '@/components/icons/lucide-fallback';

const INCIDENT_PRIORITIES = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'critical', label: 'Critical' },
];

const INCIDENT_STATUSES = [
  { value: 'open', label: 'Open' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'pending_user', label: 'Pending User' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'closed', label: 'Closed' },
  { value: 'reopened', label: 'Reopened' },
];

const INCIDENT_CATEGORIES = [
  { value: 'incident', label: 'Incident' },
  { value: 'service_request', label: 'Service Request' },
  { value: 'problem', label: 'Problem' },
  { value: 'change_request', label: 'Change Request' },
];

const CHANGE_TYPES = [
  { value: 'standard', label: 'Standard' },
  { value: 'normal', label: 'Normal' },
  { value: 'emergency', label: 'Emergency' },
];

function formatDate(date: string | null | undefined): string {
  if (!date) return '—';
  return new Date(date).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export default function ItsmPage() {
  const [summary, setSummary] = useState<any>(null);
  const [incidents, setIncidents] = useState<any[]>([]);
  const [problems, setProblems] = useState<any[]>([]);
  const [changes, setChanges] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [createIncidentOpen, setCreateIncidentOpen] = useState(false);
  const [incidentForm, setIncidentForm] = useState({
    incident_number: '',
    title: '',
    description: '',
    category: 'incident' as string,
    priority: 'medium' as string,
    requester_id: '',
    requester_name: '',
    tags: '' as string,
  });

  const [createProblemOpen, setCreateProblemOpen] = useState(false);
  const [problemForm, setProblemForm] = useState({
    problem_number: '',
    title: '',
    description: '',
    priority: 'medium' as string,
  });

  const [createChangeOpen, setCreateChangeOpen] = useState(false);
  const [changeForm, setChangeForm] = useState({
    change_number: '',
    title: '',
    description: '',
    type: 'standard' as string,
  });

  const [assignOpen, setAssignOpen] = useState(false);
  const [selectedIncident, setSelectedIncident] = useState<any>(null);
  const [assignForm, setAssignForm] = useState({
    assignee_id: '',
    assignee_name: '',
    assignee_email: '',
  });

  const fetchSummary = useCallback(async () => {
    try {
      const res = await apiGet<any>('/private/itsm/summary');
      setSummary(res);
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to load summary'));
    }
  }, []);

  const fetchIncidents = useCallback(async () => {
    try {
      const res = await apiGet<any[]>('/private/itsm/incidents');
      setIncidents(res || []);
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to load incidents'));
    }
  }, []);

  const fetchProblems = useCallback(async () => {
    try {
      const res = await apiGet<any[]>('/private/itsm/problems');
      setProblems(res || []);
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to load problems'));
    }
  }, []);

  const fetchChanges = useCallback(async () => {
    try {
      const res = await apiGet<any[]>('/private/itsm/changes');
      setChanges(res || []);
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to load changes'));
    }
  }, []);

  useEffect(() => {
    fetchSummary();
    fetchIncidents();
    fetchProblems();
    fetchChanges();
  }, [fetchSummary, fetchIncidents, fetchProblems, fetchChanges]);

  const handleCreateIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiPost('/private/itsm/incidents', {
        ...incidentForm,
        tags: incidentForm.tags.split(',').map((t) => t.trim()).filter(Boolean),
      });
      setCreateIncidentOpen(false);
      setIncidentForm({
        incident_number: '',
        title: '',
        description: '',
        category: 'incident',
        priority: 'medium',
        requester_id: '',
        requester_name: '',
        tags: '',
      });
      await fetchIncidents();
      await fetchSummary();
      toast.success('Incident created');
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to create incident'));
    }
  };

  const handleAssignIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIncident) return;
    try {
      await apiPost(`/private/itsm/incidents/${selectedIncident.id}/assign`, {
        ...assignForm,
      });
      setAssignOpen(false);
      setSelectedIncident(null);
      setAssignForm({ assignee_id: '', assignee_name: '', assignee_email: '' });
      await fetchIncidents();
      await fetchSummary();
      toast.success('Incident assigned');
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to assign incident'));
    }
  };

  const handleUpdateIncidentStatus = async (id: string, status: string) => {
    try {
      await apiPost(`/private/itsm/incidents/${id}`, { status });
      await fetchIncidents();
      await fetchSummary();
      toast.success('Incident updated');
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to update incident'));
    }
  };

  const handleCreateProblem = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiPost('/private/itsm/problems', problemForm);
      setCreateProblemOpen(false);
      setProblemForm({
        problem_number: '',
        title: '',
        description: '',
        priority: 'medium',
      });
      await fetchProblems();
      await fetchSummary();
      toast.success('Problem created');
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to create problem'));
    }
  };

  const handleCreateChange = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiPost('/private/itsm/changes', changeForm);
      setCreateChangeOpen(false);
      setChangeForm({
        change_number: '',
        title: '',
        description: '',
        type: 'standard',
      });
      await fetchChanges();
      await fetchSummary();
      toast.success('Change created');
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to create change'));
    }
  };

  const priorityBadge = (priority: string) => {
    const variants: Record<string, string> = {
      low: 'success',
      medium: 'default',
      high: 'warning',
      critical: 'destructive',
    };
    return <Badge variant={(variants[priority] || 'default') as any}>{priority}</Badge>;
  };

  const statusBadge = (status: string) => {
    const variants: Record<string, string> = {
      open: 'default',
      in_progress: 'primary',
      pending_user: 'warning',
      resolved: 'success',
      closed: 'secondary',
      reopened: 'destructive',
      investigating: 'primary',
      known_error: 'warning',
      submitted: 'default',
      assessment: 'default',
      approved: 'success',
      scheduled: 'primary',
      implementing: 'primary',
      implemented: 'success',
      reviewed: 'secondary',
      rejected: 'destructive',
      cancelled: 'outline',
      draft: 'default',
    };
    return <Badge variant={(variants[status] || 'default') as any}>{status}</Badge>;
  };

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <Skeleton className="h-8 w-32" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Toaster />
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">IT Service Management</h1>
          <p className="text-muted-foreground">
            Incident, problem, and change management for IT operations and
            service delivery.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={() => setCreateIncidentOpen(true)}>
            <Plus className="mr-2 h-4 w-4" /> New Incident
          </Button>
          <Button variant="outline" onClick={fetchIncidents}>
            <RefreshCw className="mr-2 h-4 w-4" /> Refresh
          </Button>
        </div>
      </div>

      {summary && (
        <div className="grid gap-4 md:grid-cols-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-medium">Open Incidents</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{summary.open_incidents}</div>
              <div className="text-xs text-muted-foreground">
                {summary.critical_incidents} critical
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-medium">Total Incidents</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{summary.total_incidents}</div>
              <div className="text-xs text-muted-foreground">
                {summary.resolved_incidents} resolved
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-medium">Open Problems</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{summary.open_problems}</div>
              <div className="text-xs text-muted-foreground">
                {summary.total_problems} total
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-medium">Changes</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{summary.total_changes}</div>
              <div className="text-xs text-muted-foreground">
                {summary.implemented_changes} implemented
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      <Separator />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Incidents</CardTitle>
              <CardDescription>
                Track and manage IT incidents and service requests.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-2 mb-4">
                {INCIDENT_STATUSES.map((s) => (
                  <Button
                    key={s.value}
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      // filter would be applied client-side or via API
                    }}
                  >
                    {s.label}
                  </Button>
                ))}
              </div>
              {incidents.length === 0 ? (
                <EmptyState
                  title="No incidents yet"
                  description="Create your first incident to begin tracking."
                  action={
                    <Button onClick={() => setCreateIncidentOpen(true)}>
                      Create Incident
                    </Button>
                  }
                />
              ) : (
                <div className="space-y-2">
                  {incidents.map((inc) => (
                    <Card
                      key={inc.id}
                      className="hover:shadow-sm transition-shadow border-b border-border/50 last:border-0"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <AlertCircle className="h-4 w-4 text-muted-foreground" />
                          <h3 className="font-semibold">{inc.title}</h3>
                          <span className="ml-auto text-xs font-medium">
                            {formatDate(inc.created_at)}
                          </span>
                        </div>
                        <div className="flex gap-1">
                          {priorityBadge(inc.priority)}{' '}
                          {statusBadge(inc.status)}
                        </div>
                      </div>
                      <p className="text-sm text-muted-foreground mt-1 truncate">
                        {inc.description}
                      </p>
                      <div className="mt-3 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <User className="h-3 w-3 text-muted-foreground" />
                          <span className="text-xs text-muted-foreground">
                            {inc.requester_name || '—'}
                          </span>
                        </div>
                        <div className="flex gap-1">
                          {inc.status === 'open' && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setSelectedIncident(inc);
                                setAssignForm({
                                  assignee_id: '',
                                  assignee_name: '',
                                  assignee_email: '',
                                });
                                setAssignOpen(true);
                              }}
                            >
                              <User className="h-3 w-3 mr-1" /> Assign
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              handleUpdateIncidentStatus(
                                inc.id,
                                inc.status === 'open' ? 'in_progress' : 'open',
                              )
                            }
                          >
                            <Play className="h-3 w-3 mr-1" />
                          </Button>
                        </div>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-1">
          <Card>
            <CardHeader>
              <CardTitle>Quick Actions</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button
                onClick={() => setCreateIncidentOpen(true)}
                className="w-full"
              >
                <AlertCircle className="mr-2 h-4 w-4" /> New Incident
              </Button>
              <Button
                onClick={() => setCreateProblemOpen(true)}
                className="w-full"
              >
                <Bug className="mr-2 h-4 w-4" /> New Problem
              </Button>
              <Button
                onClick={() => setCreateChangeOpen(true)}
                className="w-full"
              >
                <ShieldAlert className="mr-2 h-4 w-4" /> New Change
              </Button>
              <Separator />
              <h4 className="text-sm font-semibold">Incidents by Priority</h4>
              <div className="space-y-2">
                {INCIDENT_PRIORITIES.map((p) => {
                  const count = incidents.filter(
                    (i) => i.priority === p.value,
                  ).length;
                  return (
                    <Card key={p.value} className="p-3 border-0 bg-muted/50">
                      <div className="flex justify-between items-center">
                        <span className="text-sm">{p.label}</span>
                        <span className="text-xs font-medium">{count}</span>
                      </div>
                    </Card>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Problems</CardTitle>
            </CardHeader>
            <CardContent>
              {problems.length === 0 ? (
                <EmptyState
                  title="No problems"
                  description="Root-cause problems behind recurring incidents."
                  action={
                    <Button
                      onClick={() => setCreateProblemOpen(true)}
                      size="sm"
                    >
                      Create Problem
                    </Button>
                  }
                />
              ) : (
                <div className="space-y-2">
                  {problems.map((p) => (
                    <Card
                      key={p.id}
                      className="border-b border-border/50 last:border-0 p-2"
                    >
                      <div className="flex justify-between items-start gap-2">
                        <div className="flex-1">
                          <p className="text-xs text-muted-foreground truncate">
                            {p.problem_number}
                          </p>
                          <p className="text-xs font-medium truncate">
                            {p.title}
                          </p>
                        </div>
                        {priorityBadge(p.priority)}
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Changes</CardTitle>
            </CardHeader>
            <CardContent>
              {changes.length === 0 ? (
                <EmptyState
                  title="No changes"
                  description="Approved and scheduled changes."
                  action={
                    <Button
                      onClick={() => setCreateChangeOpen(true)}
                      size="sm"
                    >
                      Create Change
                    </Button>
                  }
                />
              ) : (
                <div className="space-y-2">
                  {changes.map((c) => (
                    <Card
                      key={c.id}
                      className="border-b border-border/50 last:border-0 p-2"
                    >
                      <div className="flex justify-between items-start gap-2">
                        <div className="flex-1">
                          <p className="text-xs text-muted-foreground truncate">
                            {c.change_number}
                          </p>
                          <p className="text-xs font-medium truncate">
                            {c.title}
                          </p>
                        </div>
                        {statusBadge(c.status)}
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <Modal open={createIncidentOpen} onOpenChange={setCreateIncidentOpen}>
        <ModalContent>
          <ModalHeader>
            <ModalTitle>Create Incident</ModalTitle>
            <ModalDescription>
              Log a new IT incident or service request.
            </ModalDescription>
          </ModalHeader>
          <form onSubmit={handleCreateIncident} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">Incident Number</label>
                <Input
                  value={incidentForm.incident_number}
                  onChange={(e) =>
                    setIncidentForm({
                      ...incidentForm,
                      incident_number: e.target.value,
                    })
                  }
                  placeholder="e.g. INC-2026-001"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Category</label>
                <Select
                  value={incidentForm.category}
                  onValueChange={(v) =>
                    setIncidentForm({ ...incidentForm, category: v })
                  }
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {INCIDENT_CATEGORIES.map((c) => (
                      <SelectItem key={c.value} value={c.value}>
                        {c.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">Priority</label>
                <Select
                  value={incidentForm.priority}
                  onValueChange={(v) =>
                    setIncidentForm({ ...incidentForm, priority: v })
                  }
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {INCIDENT_PRIORITIES.map((p) => (
                      <SelectItem key={p.value} value={p.value}>
                        {p.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Requester Name</label>
                <Input
                  value={incidentForm.requester_name}
                  onChange={(e) =>
                    setIncidentForm({
                      ...incidentForm,
                      requester_name: e.target.value,
                    })
                  }
                  placeholder="Requester name"
                />
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Title</label>
              <Input
                value={incidentForm.title}
                onChange={(e) =>
                  setIncidentForm({ ...incidentForm, title: e.target.value })
                }
                placeholder="e.g. Email server down"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Description</label>
              <Textarea
                value={incidentForm.description}
                onChange={(e) =>
                  setIncidentForm({
                    ...incidentForm,
                    description: e.target.value,
                  })
                }
                placeholder="Describe the incident"
                className="min-h-[100px]"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Tags (comma-separated)</label>
              <Input
                value={incidentForm.tags}
                onChange={(e) =>
                  setIncidentForm({ ...incidentForm, tags: e.target.value })
                }
                placeholder="outage, network, email"
              />
            </div>
            <ModalFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateIncidentOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit">Create Incident</Button>
            </ModalFooter>
          </form>
        </ModalContent>
      </Modal>

      <Modal open={assignOpen} onOpenChange={setAssignOpen}>
        <ModalContent>
          <ModalHeader>
            <ModalTitle>
              Assign Incident: {selectedIncident?.title || ''}
            </ModalTitle>
          </ModalHeader>
          <form onSubmit={handleAssignIncident} className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Assignee ID</label>
              <Input
                value={assignForm.assignee_id}
                onChange={(e) =>
                  setAssignForm({ ...assignForm, assignee_id: e.target.value })
                }
                placeholder="User ID"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Assignee Name</label>
              <Input
                value={assignForm.assignee_name}
                onChange={(e) =>
                  setAssignForm({ ...assignForm, assignee_name: e.target.value })
                }
                placeholder="Full name"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Email</label>
              <Input
                type="email"
                value={assignForm.assignee_email}
                onChange={(e) =>
                  setAssignForm({
                    ...assignForm,
                    assignee_email: e.target.value,
                  })
                }
                placeholder="assignee@company.com"
              />
            </div>
            <ModalFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setAssignOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit">Assign</Button>
            </ModalFooter>
          </form>
        </ModalContent>
      </Modal>

      <Modal open={createProblemOpen} onOpenChange={setCreateProblemOpen}>
        <ModalContent>
          <ModalHeader>
            <ModalTitle>Create Problem</ModalTitle>
            <ModalDescription>
              Record a root-cause problem behind recurring incidents.
            </ModalDescription>
          </ModalHeader>
          <form onSubmit={handleCreateProblem} className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Problem Number</label>
              <Input
                value={problemForm.problem_number}
                onChange={(e) =>
                  setProblemForm({ ...problemForm, problem_number: e.target.value })
                }
                placeholder="e.g. PRB-2026-001"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">Priority</label>
                <Select
                  value={problemForm.priority}
                  onValueChange={(v) =>
                    setProblemForm({ ...problemForm, priority: v })
                  }
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {INCIDENT_PRIORITIES.map((p) => (
                      <SelectItem key={p.value} value={p.value}>
                        {p.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Title</label>
              <Input
                value={problemForm.title}
                onChange={(e) =>
                  setProblemForm({ ...problemForm, title: e.target.value })
                }
                placeholder="e.g. Recurring DNS failures"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Description</label>
              <Textarea
                value={problemForm.description}
                onChange={(e) =>
                  setProblemForm({ ...problemForm, description: e.target.value })
                }
                placeholder="Describe the problem"
                className="min-h-[100px]"
              />
            </div>
            <ModalFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateProblemOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit">Create Problem</Button>
            </ModalFooter>
          </form>
        </ModalContent>
      </Modal>

      <Modal open={createChangeOpen} onOpenChange={setCreateChangeOpen}>
        <ModalContent>
          <ModalHeader>
            <ModalTitle>Create Change</ModalTitle>
            <ModalDescription>
              Propose a controlled change to IT services.
            </ModalDescription>
          </ModalHeader>
          <form onSubmit={handleCreateChange} className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Change Number</label>
              <Input
                value={changeForm.change_number}
                onChange={(e) =>
                  setChangeForm({ ...changeForm, change_number: e.target.value })
                }
                placeholder="e.g. CHG-2026-001"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Type</label>
                <Select
                  value={changeForm.type}
                  onValueChange={(v) =>
                    setChangeForm({ ...changeForm, type: v })
                  }
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {CHANGE_TYPES.map((t) => (
                      <SelectItem key={t.value} value={t.value}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Title</label>
              <Input
                value={changeForm.title}
                onChange={(e) =>
                  setChangeForm({ ...changeForm, title: e.target.value })
                }
                placeholder="e.g. Database upgrade"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Description</label>
              <Textarea
                value={changeForm.description}
                onChange={(e) =>
                  setChangeForm({ ...changeForm, description: e.target.value })
                }
                placeholder="Describe the change"
                className="min-h-[100px]"
              />
            </div>
            <ModalFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateChangeOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit">Create Change</Button>
            </ModalFooter>
          </form>
        </ModalContent>
      </Modal>
    </div>
  );
}
