'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Building2,
  Cpu,
  Factory,
  Flame,
  FlaskConical,
  HeartPulse,
  Layers,
  Package,
  Printer,
  Search,
  Shield,
  Truck,
  Wrench,
  Zap,
  Sparkles,
  ChevronRight,
  CircleDot
} from 'lucide-react';
import { apiGet } from '@/lib/api';
import { PublicHeader } from '@/components/public-header';
import { PublicFooter } from '@/components/public-footer';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import type { Category } from '@/lib/types';

const defaultCategories = [
  {
    name: 'Agriculture & Farming',
    slug: 'agriculture-farming',
    icon: Package,
    description: 'Agricultural equipment, seeds, fertilizers, irrigation systems, and commercial farming supplies.',
  },
  {
    name: 'Automotive & Transportation',
    slug: 'automotive-transportation',
    icon: Truck,
    description: 'Commercial vehicles, fleet parts, engines, automotive components, and logistics supplies.',
  },
  {
    name: 'Building & Construction',
    slug: 'building-construction',
    icon: Building2,
    description: 'Cement, steel beams, heavy equipment, plumbing fixtures, and construction hardware.',
  },
  {
    name: 'Chemicals & Materials',
    slug: 'chemicals-materials',
    icon: FlaskConical,
    description: 'Industrial chemicals, polymers, bulk solvents, raw materials, and specialty reagents.',
  },
  {
    name: 'Electrical Equipment',
    slug: 'electrical-equipment',
    icon: Zap,
    description: 'Transformers, switchgears, industrial wiring, cables, panels, and distribution systems.',
  },
  {
    name: 'Electronics & Components',
    slug: 'electronics-components',
    icon: Cpu,
    description: 'Semiconductors, passive components, PCBs, sensors, and electronic sub-assemblies.',
  },
  {
    name: 'Energy & Power',
    slug: 'energy-power',
    icon: Flame,
    description: 'Solar power systems, generators, battery storage, turbines, and renewable energy equipment.',
  },
  {
    name: 'Healthcare & Medical',
    slug: 'healthcare-medical',
    icon: HeartPulse,
    description: 'Hospital equipment, medical consumables, diagnostic tools, and surgical instruments.',
  },
  {
    name: 'Industrial Machinery',
    slug: 'industrial-machinery',
    icon: Factory,
    description: 'CNC machines, heavy presses, assembly line robotics, compressors, and hydraulic systems.',
  },
  {
    name: 'Metals & Mining',
    slug: 'metals-mining',
    icon: Layers,
    description: 'Steel coils, aluminum sheets, copper rods, metal alloys, ores, and mining extraction gear.',
  },
  {
    name: 'Packaging & Printing',
    slug: 'packaging-printing',
    icon: Printer,
    description: 'Corrugated cartons, industrial pallets, labeling machinery, films, and bulk packaging.',
  },
  {
    name: 'Plastics & Rubber',
    slug: 'plastics-rubber',
    icon: Layers,
    description: 'Extruded rubber profiles, injection molding resins, plastic films, and silicone seals.',
  },
  {
    name: 'Safety & Security',
    slug: 'safety-security',
    icon: Shield,
    description: 'PPE equipment, industrial surveillance, fire suppression, safety barriers, and gas detection.',
  },
  {
    name: 'Tools & Hardware',
    slug: 'tools-hardware',
    icon: Wrench,
    description: 'Precision measuring tools, pneumatic tools, fasteners, drills, abrasives, and fixtures.',
  },
];

export default function CategoriesDirectoryPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    let mounted = true;
    const loadCategories = async () => {
      try {
        const data = await apiGet<Category[]>('/public/catalog/categories');
        if (mounted && Array.isArray(data) && data.length > 0) {
          setCategories(data);
        }
      } catch {
        // Fallback gracefully to default curated categories
      } finally {
        if (mounted) setLoading(false);
      }
    };
    loadCategories();
    return () => {
      mounted = false;
    };
  }, []);

  // Merge live categories with default curated metadata (descriptions and icons)
  const displayCategories = useMemo(() => {
    if (categories.length > 0) {
      return categories.map((cat) => {
        const matchingDefault = defaultCategories.find(
          (d) => d.slug === cat.slug || d.name.toLowerCase() === cat.name.toLowerCase(),
        );
        return {
          id: cat.id,
          name: cat.name,
          slug: cat.slug || cat.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
          description: cat.description || matchingDefault?.description || `${cat.name} supplies and industrial components`,
          icon: matchingDefault?.icon || Factory,
          children: cat.children || [],
        };
      });
    }

    return defaultCategories.map((item, idx) => ({
      id: `default-${idx}`,
      name: item.name,
      slug: item.slug,
      description: item.description,
      icon: item.icon,
      children: [],
    }));
  }, [categories]);

  const filteredCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return displayCategories;
    return displayCategories.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.children.some((child) => child.name.toLowerCase().includes(q)),
    );
  }, [displayCategories, searchQuery]);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between">
      <PublicHeader />

      <main className="flex-1">
        {/* Hero Section */}
        <section className="border-b border-slate-200 bg-white py-14 lg:py-18">
          <div className="page-shell max-w-5xl text-center">
            <div className="inline-flex items-center gap-2 border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-slate-700 mb-6">
              <Sparkles className="h-3.5 w-3.5 text-amber-500" />
              Industrial Supply Taxonomy
            </div>
            <h1 className="text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl lg:text-6xl">
              Industrial Categories
            </h1>
            <p className="mt-4 max-w-2xl mx-auto text-base text-slate-600 sm:text-lg">
              Explore verified Indian manufacturers, distributors, and bulk suppliers categorized across primary industrial sectors.
            </p>

            <div className="mt-8 max-w-xl mx-auto relative">
              <Search className="absolute left-3.5 top-3.5 h-5 w-5 text-slate-400" />
              <Input
                type="text"
                placeholder="Search categories, sectors, materials, or equipment…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-11 h-12 text-sm border-slate-300 bg-white shadow-sm focus:border-slate-900 focus:ring-0"
              />
            </div>
          </div>
        </section>

        {/* Categories Grid */}
        <section className="py-12 lg:py-16">
          <div className="page-shell">
            <div className="flex items-center justify-between mb-8">
              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  {searchQuery ? `Search Results (${filteredCategories.length})` : 'All Industrial Sectors'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Direct connections to verified factory-floor producers and stockists
                </p>
              </div>
              <Link
                href="/search"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:underline"
              >
                Browse Marketplace <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {loading ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 9 }).map((_, i) => (
                  <div key={i} className="border border-slate-200 bg-white p-6 space-y-3">
                    <Skeleton className="h-10 w-10" />
                    <Skeleton className="h-6 w-3/4" />
                    <Skeleton className="h-12 w-full" />
                  </div>
                ))}
              </div>
            ) : filteredCategories.length === 0 ? (
              <div className="border border-slate-200 bg-white p-12 text-center">
                <Package className="mx-auto h-10 w-10 text-slate-300 mb-3" />
                <h3 className="text-base font-semibold text-slate-800">No categories found</h3>
                <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                  No matching category found for &ldquo;{searchQuery}&rdquo;. Try another search term or explore the full marketplace.
                </p>
                <Link
                  href="/search"
                  className="mt-4 inline-flex items-center gap-2 border border-slate-900 bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  Search Full Marketplace
                </Link>
              </div>
            ) : (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {filteredCategories.map((cat) => {
                  const Icon = cat.icon;
                  return (
                    <div
                      key={cat.slug}
                      className="group flex flex-col justify-between border border-slate-200 bg-white p-6 transition-all duration-200 hover:border-slate-400 hover:shadow-md"
                    >
                      <div>
                        <div className="flex items-center justify-between mb-4">
                          <div className="flex h-12 w-12 items-center justify-center border border-slate-200 bg-slate-50 text-slate-800 group-hover:bg-slate-900 group-hover:text-white transition-colors duration-200">
                            <Icon className="h-6 w-6" />
                          </div>
                          {cat.children && cat.children.length > 0 && (
                            <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 border border-slate-200">
                              {cat.children.length} subcategories
                            </span>
                          )}
                        </div>

                        <h3 className="text-lg font-bold text-slate-900 group-hover:text-blue-700 transition-colors">
                          <Link href={`/categories/${cat.slug}`}>
                            {cat.name}
                          </Link>
                        </h3>
                        <p className="mt-2 text-xs leading-relaxed text-slate-600">
                          {cat.description}
                        </p>

                        {cat.children && cat.children.length > 0 && (
                          <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap gap-1.5">
                            {cat.children.slice(0, 4).map((child: any) => (
                              <Link
                                key={child.id || child.slug}
                                href={`/search?category=${encodeURIComponent(child.name)}`}
                                className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-700 bg-slate-50 border border-slate-200 px-2 py-1 hover:border-slate-400 hover:bg-white transition-colors"
                              >
                                <CircleDot className="h-2 w-2 text-slate-400" />
                                {child.name}
                              </Link>
                            ))}
                            {cat.children.length > 4 && (
                              <Link
                                href={`/categories/${cat.slug}`}
                                className="text-[10px] font-semibold text-slate-500 self-center hover:text-slate-900 ml-1"
                              >
                                +{cat.children.length - 4} more
                              </Link>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
                        <Link
                          href={`/categories/${cat.slug}`}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 group-hover:text-blue-700 transition-colors"
                        >
                          Explore Category
                          <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                        </Link>
                        <Link
                          href={`/search?category=${encodeURIComponent(cat.name)}`}
                          className="text-[11px] font-medium text-slate-500 hover:text-slate-900"
                        >
                          Search Products
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
