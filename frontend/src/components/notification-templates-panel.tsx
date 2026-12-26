'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Eye } from 'lucide-react';
import { toast } from 'sonner';
import { apiErrorMessage, apiGet, apiPost } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

interface NotificationTemplate {
  key: string;
  title: string;
  body: string;
  channels: string[];
  priority: string;
}

export function NotificationTemplatesPanel() {
  const role = useAuthStore((state) => state.user?.role);
  const allowed = ['org_admin', 'workspace_owner', 'owner', 'super_admin'].includes(role || '');
  const [templates, setTemplates] = useState<NotificationTemplate[]>([]);
  const [selectedKey, setSelectedKey] = useState('');
  const [contextJson, setContextJson] = useState('{"order_number":"PO-1001","supplier_name":"Acme Steel"}');
  const [preview, setPreview] = useState<{ title: string; body: string; channels: string[]; priority: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [rendering, setRendering] = useState(false);

  const load = useCallback(async () => {
    if (!allowed) return;
    setLoading(true);
    try {
      const data = await apiGet<{ templates: NotificationTemplate[] }>('/private/notifications/templates');
      const list = Array.isArray(data?.templates) ? data.templates : [];
      setTemplates(list);
      if (list.length > 0 && !selectedKey) {
        setSelectedKey(list[0].key);
      }
    } catch {
      setTemplates([]);
    } finally {
      setLoading(false);
    }
  }, [allowed, selectedKey]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!allowed) return null;

  const renderPreview = async () => {
    if (!selectedKey) return;
    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(contextJson || '{}');
    } catch {
      toast.error('Sample context must be valid JSON');
      return;
    }
    setRendering(true);
    try {
      const res = await apiPost<{ title: string; body: string; channels: string[]; priority: string } | null>(
        '/private/notifications/templates/render',
        { template: selectedKey, context: parsed },
      );
      setPreview(res);
      if (!res) toast.error('Template not found');
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not render template preview'));
    } finally {
      setRendering(false);
    }
  };

  return (
    <section className="mt-6 space-y-3 border-t border-border pt-4" aria-label="Notification template preview">
      <div>
        <h3 className="text-sm font-semibold text-text">Notification template preview</h3>
        <p className="text-xs text-text-muted">Inspect platform notification templates and preview rendered output with sample variables.</p>
      </div>
      {loading ? (
        <p className="text-xs text-text-muted">Loading templates…</p>
      ) : templates.length === 0 ? (
        <p className="text-xs text-text-muted">No templates available.</p>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <select
              value={selectedKey}
              onChange={(e) => {
                setSelectedKey(e.target.value);
                setPreview(null);
              }}
              className="flex-1 min-w-[220px] rounded-md border border-border bg-white px-3 py-2 text-xs text-text"
            >
              {templates.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.key} — {t.priority}
                </option>
              ))}
            </select>
            <Button
              type="button"
              size="sm"
              variant="outline"
              isLoading={rendering}
              leftIcon={<Eye className="h-3.5 w-3.5" />}
              onClick={() => void renderPreview()}
            >
              Render Preview
            </Button>
          </div>
          <textarea
            rows={2}
            value={contextJson}
            onChange={(e) => setContextJson(e.target.value)}
            className="w-full rounded-md border border-border bg-white px-3 py-2 font-mono text-xs text-text"
            aria-label="Sample template context JSON"
          />
          {preview && (
            <div className="rounded-md border border-border bg-surface-muted p-3 space-y-1.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold text-text">{preview.title}</p>
                <Badge variant="info">{preview.priority}</Badge>
                {preview.channels?.map((ch) => (
                  <Badge key={ch} variant="default">{ch}</Badge>
                ))}
              </div>
              <p className="text-text-muted whitespace-pre-wrap">{preview.body}</p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
