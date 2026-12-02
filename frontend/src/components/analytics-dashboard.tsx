'use client';

import React, { useState, useEffect } from 'react';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui';
import { TrendingUp, TrendingDown, DollarSign, Users, Package, Clock } from 'lucide-react';

interface StatCardProps {
  title: string;
  value: string;
  change: string;
  trend: 'up' | 'down';
  icon: React.ElementType;
}

function StatCard({ title, value, change, trend, icon: Icon }: StatCardProps) {
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-medium text-gray-600">{title}</p>
          <h2 className="text-2xl font-bold text-gray-900">{value}</h2>
          <p className={`text-xs font-medium ${trend === 'up' ? 'text-green-600' : 'text-red-600'}`}>
            {trend === 'up' ? '↑' : '↓'} {change}
          </p>
        </div>
        <div className="w-10 h-10 rounded-lg bg-gray-100 flex items-center justify-center text-gray-500">
          <Icon size={20} />
        </div>
      </div>
    </Card>
  );
}

export function AnalyticsDashboard() {
  const [timeRange, setTimeRange] = useState('30d');

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Analytics Overview</h1>
          <p className="text-gray-600">Real-time insights across your operations</p>
        </div>
        <div className="flex items-center gap-2 border rounded-md p-1 bg-gray-50">
          <button
            onClick={() => setTimeRange('7d')}
            className={`px-3 py-1 text-xs rounded-md ${
              timeRange === '7d' ? 'bg-indigo-600 text-white' : 'text-gray-600 hover:bg-gray-200'
            }`}
          >
            7 Days
          </button>
          <button
            onClick={() => setTimeRange('30d')}
            className={`px-3 py-1 text-xs rounded-md ${
              timeRange === '30d' ? 'bg-indigo-600 text-white' : 'text-gray-600 hover:bg-gray-200'
            }`}
          >
            30 Days
          </button>
          <button
            onClick={() => setTimeRange('90d')}
            className={`px-3 py-1 text-xs rounded-md ${
              timeRange === '90d' ? 'bg-indigo-600 text-white' : 'text-gray-600 hover:bg-gray-200'
            }`}
          >
            90 Days
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard
          title="Total Revenue"
          value="$2.4M"
          change="12.5%"
          trend="up"
          icon={DollarSign}
        />
        <StatCard
          title="Active Suppliers"
          value="1,247"
          change="8.3%"
          trend="up"
          icon={Users}
        />
        <StatCard
          title="Pending Orders"
          value="432"
          change="-5.2%"
          trend="down"
          icon={Package}
        />
        <StatCard
          title="Avg. Delivery Time"
          value="3.2 days"
          change="-12%"
          trend="down"
          icon={Clock}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="col-span-2">
          <CardHeader>
            <CardTitle>Revenue Trend</CardTitle>
          </CardHeader>
          <CardContent className="h-80">
            <div className="flex h-full items-end gap-2 w-full p-4">
              {[10, 15, 8, 12, 18, 22, 14, 20, 25, 16, 30, 28].map((val, i) => (
                <div
                  key={i}
                  className="flex flex-col items-center gap-1"
                  style={{ flex: 1 }}
                >
                  <div
                    className="w-full bg-indigo-600 rounded-t-sm"
                    style={{ height: `${(val / 30) * 100}%` }}
                  />
                  <span className="text-[10px] text-gray-500">{val}k</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Category Distribution</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {[
                { name: 'Electronics', value: 35, color: 'bg-indigo-500' },
                { name: 'Raw Materials', value: 25, color: 'bg-blue-500' },
                { name: 'Components', value: 20, color: 'bg-green-500' },
                { name: 'Packaging', value: 12, color: 'bg-yellow-500' },
                { name: 'Other', value: 8, color: 'bg-gray-500' },
              ].map((item) => (
                <div key={item.name} className="flex items-center justify-between">
                  <span className="text-sm text-gray-700">{item.name}</span>
                  <div className="flex items-center gap-2">
                    <div
                      className={`h-3 rounded-full ${item.color}`}
                      style={{ width: `${item.value}%`, backgroundColor: 'currentColor' }}
                    ></div>
                    <span className="text-xs font-medium">{item.value}%</span>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Alerts</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="space-y-3 p-4">
              <div className="flex items-center gap-3 p-3 rounded bg-amber-50 border border-amber-100">
                <div className="w-8 h-8 rounded-full bg-amber-100 flex items-center justify-center text-amber-600">
                  <Clock size={14} />
                </div>
                <div>
                  <p className="text-sm font-medium text-gray-900">Delayed shipment</p>
                  <p className="text-xs text-gray-500">PO #INV-2024-0152 is 2 days overdue</p>
                </div>
              </div>
              <div className="flex items-center gap-3 p-3 rounded bg-red-50 border border-red-100">
                <div className="w-8 h-8 rounded-full bg-red-100 flex items-center justify-center text-red-600">
                  <TrendingDown size={14} />
                </div>
                <div>
                  <p className="text-sm font-medium text-gray-900">Low stock alert</p>
                  <p className="text-xs text-gray-500">5 SKUs below reorder point</p>
                </div>
              </div>
              <div className="flex items-center gap-3 p-3 rounded bg-green-50 border border-green-100">
                <div className="w-8 h-8 rounded-full bg-green-100 flex items-center justify-center text-green-600">
                  <TrendingUp size={14} />
                </div>
                <div>
                  <p className="text-sm font-medium text-gray-900">New supplier match</p>
                  <p className="text-xs text-gray-500">Premium Industrial Supplies matched 94%</p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}