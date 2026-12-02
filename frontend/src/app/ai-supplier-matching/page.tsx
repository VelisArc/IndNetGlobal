'use client';

import React, { useState, useEffect } from 'react';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Select,
  SelectTrigger,
  SelectValue,
  Separator,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui';
import { Search, Filter, BarChart3, Users, MapPin, DollarSign, ShieldCheck } from '@/components/icons/lucide-fallback';

interface SupplierMatch {
  id: string;
  name: string;
  score: number;
  category: string;
  location: string;
  rating: number;
  price: string;
  reliability: number;
  riskScore: number;
  matchReasons: string[];
}

export function AiSupplierMatchingPage() {
  const [matches, setMatches] = useState<SupplierMatch[]>([]);
  const [loading, setLoading] = useState(false);
  const [category, setCategory] = useState('');
  const [location, setLocation] = useState('');

  useEffect(() => {
    loadMatches();
  }, []);

  const loadMatches = async () => {
    setLoading(true);
    // Simulate API call
    await new Promise((r) => setTimeout(r, 800));
    setMatches([
      {
        id: 'sup_001',
        name: 'Premium Industrial Supplies',
        score: 0.94,
        category: 'Electronics',
        location: 'Mumbai, India',
        rating: 4.8,
        price: '₹450/unit',
        reliability: 0.99,
        riskScore: 0.12,
        matchReasons: [
          'Exact category match',
          'Within 50km radius',
          '4.8/5 rating',
          'Competitive pricing',
          '99.2% on-time delivery',
        ],
      },
      {
        id: 'sup_002',
        name: 'Global Sourcing Partners',
        score: 0.87,
        category: 'Electronics',
        location: 'Delhi, India',
        rating: 4.5,
        price: '₹520/unit',
        reliability: 0.94,
        riskScore: 0.18,
        matchReasons: [
          'Strong capability overlap',
          'Within 100km radius',
          '4.5/5 rating',
          'Volume discounts available',
        ],
      },
      {
        id: 'sup_003',
        name: 'TechComponent Direct',
        score: 0.82,
        category: 'Electronics',
        location: 'Bangalore, India',
        rating: 4.3,
        price: '₹480/unit',
        reliability: 0.91,
        riskScore: 0.23,
        matchReasons: [
          'Good capability match',
          'Same-day shipping',
          '4.3/5 rating',
          'Net-30 payment terms',
        ],
      },
    ]);
    setLoading(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">AI Supplier Matching</h1>
          <p className="text-gray-600">
            Find the best suppliers using AI-powered matching based on category, location,
            rating, price, and reliability.
          </p>
        </div>
        <Button className="bg-indigo-600 hover:bg-indigo-700">
          <Search size={18} className="mr-2" />
          Run New Match
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <BarChart3 size={24} className="text-indigo-600" />
              <div>
                <p className="text-xs text-gray-500">Matches Found</p>
                <p className="text-xl font-bold text-gray-900">{matches.length}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <Users size={24} className="text-blue-600" />
              <div>
                <p className="text-xs text-gray-500">Avg. Score</p>
                <p className="text-xl font-bold text-gray-900">
                  {matches.length > 0 ? ((matches.reduce((sum, m) => sum + m.score, 0) / matches.length) * 100).toFixed(0) + '%' : '0%'}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <DollarSign size={24} className="text-green-600" />
              <div>
                <p className="text-xs text-gray-500">Avg. Price</p>
                <p className="text-xl font-bold text-gray-900">₹483/unit</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <ShieldCheck size={24} className="text-purple-600" />
              <div>
                <p className="text-xs text-gray-500">Avg. Reliability</p>
                <p className="text-xl font-bold text-gray-900">
                  {matches.length > 0 ? ((matches.reduce((sum, m) => sum + m.reliability, 0) / matches.length) * 100).toFixed(0) + '%' : '0%'}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex gap-4">
        <div className="flex-1">
          <Input
            placeholder="Filter by category..."
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            leftComponent={<Search className="mr-2 h-4 w-4 text-gray-400" />}
          />
        </div>
        <div className="flex-1">
          <Input
            placeholder="Filter by location..."
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            leftComponent={<MapPin className="mr-2 h-4 w-4 text-gray-400" />}
          />
        </div>
        <Button>
          <Filter size={18} className="mr-2" />
          Apply Filters
        </Button>
      </div>

      <Separator />

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b text-xs uppercase font-semibold text-gray-500 bg-gray-50">
              <th className="pb-3">Supplier</th>
              <th className="pb-3">AI Score</th>
              <th className="pb-3">Category</th>
              <th className="pb-3">Location</th>
              <th className="pb-3">Rating</th>
              <th className="pb-3">Price</th>
              <th className="pb-3">Reliability</th>
              <th className="pb-3">Risk</th>
              <th className="pb-3">Match Reasons</th>
              <th className="pb-3">Action</th>
            </tr>
          </thead>
          <tbody>
            {matches.map((supplier) => (
              <tr key={supplier.id} className="border-b hover:bg-gray-50">
                <td className="py-4">
                  <div className="font-medium text-gray-900">{supplier.name}</div>
                </td>
                <td className="py-4">
                  <div className={`w-24 bg-gray-200 rounded-full h-2.5 dark:bg-gray-700`}>
                    <div
                      className={`bg-indigo-600 h-2.5 rounded-full`}
                      style={{ width: `${supplier.score * 100}%` }}
                    ></div>
                  </div>
                  <div className="text-xs font-medium mt-1">
                    {(supplier.score * 100).toFixed(0)}%
                  </div>
                </td>
                <td className="py-4 text-gray-700">{supplier.category}</td>
                <td className="py-4 text-gray-700">{supplier.location}</td>
                <td className="py-4 text-gray-700">{supplier.rating}</td>
                <td className="py-4 text-gray-700">{supplier.price}</td>
                <td className="py-4 text-gray-700">
                  {(supplier.reliability * 100).toFixed(0)}%
                </td>
                <td className="py-4">
                  <span
                    className={`px-2 py-0.5 rounded text-xs font-medium ${
                      supplier.riskScore < 0.2
                        ? 'bg-green-100 text-green-700'
                        : supplier.riskScore < 0.4
                        ? 'bg-yellow-100 text-yellow-700'
                        : 'bg-red-100 text-red-700'
                    }`}
                  >
                    {(supplier.riskScore * 100).toFixed(0)}%
                  </span>
                </td>
                <td className="py-4">
                  <ul className="text-xs text-gray-600 space-y-1">
                    {supplier.matchReasons.map((reason, i) => (
                      <li key={i} className="flex items-center gap-1">
                        <span className="text-green-500">●</span> {reason}
                      </li>
                    ))}
                  </ul>
                </td>
                <td className="py-4">
                  <Button size="sm" variant="outline">
                    Connect
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}