'use client';

import React, { useState } from 'react';
import { apiPost, apiErrorMessage } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Label } from '@/components/ui/label';

const WIDGET_TYPES = ['chart', 'table', 'kpi', 'text', 'gauge', 'heatmap'];

export function BIWidgetBuilder() {
  const [dashboardName, setDashboardName] = useState('');
  const [widgetType, setWidgetType] = useState('chart');
  const [widgetTitle, setWidgetTitle] = useState('');
  const [widgets, setWidgets] = useState<Array<{ id: string; type: string; title: string }>>([]);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const addWidget = () => {
    if (!widgetTitle.trim()) return;
    setWidgets((current) => [
      ...current,
      { id: `widget-${Date.now()}`, type: widgetType, title: widgetTitle.trim() },
    ]);
    setWidgetTitle('');
  };

  const saveDashboard = async () => {
    if (!dashboardName.trim() || widgets.length === 0) {
      setMessage('Add a dashboard name and at least one widget.');
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      await apiPost('/api/v1/private/bi/dashboards', {
        name: dashboardName.trim(),
        widgets: widgets.map((widget, index) => ({
          id: widget.id,
          type: widget.type,
          title: widget.title,
          position: { x: 0, y: index, w: 6, h: 4 },
        })),
      });
      setMessage('Dashboard saved successfully.');
      setDashboardName('');
      setWidgets([]);
    } catch (err) {
      setMessage(apiErrorMessage(err, 'Unable to save dashboard'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Widget Builder</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="space-y-1">
          <Label htmlFor="bi-dashboard-name">Dashboard name</Label>
          <Input
            id="bi-dashboard-name"
            value={dashboardName}
            onChange={(event) => setDashboardName(event.target.value)}
            placeholder="Sales overview"
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <Label htmlFor="bi-widget-type">Widget type</Label>
            <Select id="bi-widget-type" value={widgetType} onValueChange={(value) => setWidgetType(String(value))}>
              {WIDGET_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="bi-widget-title">Widget title</Label>
            <Input
              id="bi-widget-title"
              value={widgetTitle}
              onChange={(event) => setWidgetTitle(event.target.value)}
              placeholder="Revenue by region"
              onKeyDown={(event) => {
                if (event.key === 'Enter') addWidget();
              }}
            />
          </div>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={addWidget}>
          Add widget
        </Button>
        {widgets.length > 0 ? (
          <ul className="space-y-1 text-sm text-slate-600">
            {widgets.map((widget) => (
              <li key={widget.id} className="flex items-center justify-between rounded border border-slate-100 px-2 py-1">
                <span>{widget.title}</span>
                <span className="text-xs uppercase text-slate-400">{widget.type}</span>
              </li>
            ))}
          </ul>
        ) : null}
        <Button type="button" size="sm" onClick={saveDashboard} disabled={saving}>
          {saving ? 'Saving...' : 'Save dashboard'}
        </Button>
        {message ? <p className="text-xs text-slate-500">{message}</p> : null}
      </CardContent>
    </Card>
  );
}

export default BIWidgetBuilder;
