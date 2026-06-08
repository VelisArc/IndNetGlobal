'use client';

export const runtime = 'edge';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, MapPin, Package } from 'lucide-react';
import { apiGet } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Pagination } from '@/components/ui/pagination';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { PublicHeader } from '@/components/public-header';
import { PublicFooter } from '@/components/public-footer';
import { Toaster, toast } from 'sonner';
import type { Product } from '@/lib/types';

const SUB_CATEGORIES: Record<string, string[]> = {
  'industrial-machinery': ['CNC Machines', 'Packaging Equipment', 'Material Handling', 'Industrial Tools', 'Robotics', 'Hydraulics'],
  'electronics-components': ['Semiconductors', 'Connectors', 'PCBs', 'Sensors', 'Microcontrollers', 'Capacitors', 'Resistors'],
  'chemicals-materials': ['Industrial Chemicals', 'Polymers', 'Adhesives', 'Coatings', 'Solvents', 'Lubricants'],
  'automotive-parts': ['Engine Parts', 'Electrical Components', 'Suspension', 'Brakes', 'Transmission', 'Body Parts'],
  'raw-materials': ['Steel', 'Aluminum', 'Copper', 'Plastics', 'Composites', 'Rubber'],
  'packaging': ['Boxes', 'Labels', 'Film', 'Containers', 'Straps', 'Pallet'],
  'safety-equipment': ['PPE', 'Gloves', 'Helmets', 'Safety Glasses', 'Harnesses', 'Signs'],
  'tools-hardware': ['Hand Tools', 'Power Tools', 'Fasteners', 'Abrasives', 'Measuring'],
};

const CATEGORY_NAMES: Record<string, string> = {
  'industrial-machinery': 'Industrial Machinery',
  'electronics-components': 'Electronics & Components',
  'chemicals-materials': 'Chemicals & Materials',
  'automotive-parts': 'Automotive Parts',
  'raw-materials': 'Raw Materials',
  'packaging': 'Packaging',
  'safety-equipment': 'Safety Equipment',
  'tools-hardware': 'Tools & Hardware',
};

export default function CategoryPage() {
  const params = useParams();
  const slug = params.slug as string;
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSub, setSelectedSub] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const subCategories = SUB_CATEGORIES[slug] || [];

  useEffect(() => {
    const fetchProducts = async () => {
      setLoading(true);
      try {
        const categoryName = CATEGORY_NAMES[slug] || slug.replace(/-/g, ' ');
        const params: any = { q: selectedSub || categoryName, page, limit: 20 };
        const data = await apiGet<{ products: Product[]; totalPages: number }>('/public/catalog/products', params);
        setProducts(data.products ?? []);
        setTotalPages(data.totalPages ?? 1);
      } catch { toast.error('Failed to load products'); }
      finally { setLoading(false); }
    };
    fetchProducts();
  }, [slug, selectedSub, page]);

  useEffect(() => { setPage(1); }, [selectedSub]);

  const categoryName = CATEGORY_NAMES[slug] || slug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

  return (
    <div className="min-h-screen bg-surface-muted">
      <Toaster position="top-right" />
      <PublicHeader />
      <section className="hero-panel py-10">
        <div className="page-shell">
          <Link href="/" className="inline-flex items-center gap-1 text-sm text-white/70 hover:text-white mb-4">
            <ArrowLeft className="w-4 h-4" /> Back to Home
          </Link>
          <h1 className="text-4xl font-bold text-white">{categoryName}</h1>
          <p className="text-sm text-white/75 mt-2 max-w-2xl">Browse products and suppliers related to this category.</p>
        </div>
      </section>
      <section className="page-shell py-6">
        {subCategories.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-8">
            <button onClick={() => { setSelectedSub(''); setPage(1); }}
              className={`px-3 py-1.5 text-sm rounded-md font-medium transition-all ${!selectedSub ? 'bg-primary-600 text-white shadow-sm' : 'bg-white text-text-muted border border-border hover:border-primary-300'}`}>
              All
            </button>
            {subCategories.map((sub) => (
              <button key={sub} onClick={() => { setSelectedSub(sub); setPage(1); }}
                className={`px-3 py-1.5 text-sm rounded-md font-medium transition-all ${selectedSub === sub ? 'bg-primary-600 text-white shadow-sm' : 'bg-white text-text-muted border border-border hover:border-primary-300'}`}>
                {sub}
              </button>
            ))}
          </div>
        )}

        {loading ? (
          <div className="workspace-product-list grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (<Card key={i} className="p-0 overflow-hidden"><Skeleton variant="card" className="rounded-none" /><div className="p-4 space-y-2"><Skeleton variant="text" className="w-3/4" /><Skeleton variant="text" className="w-1/2" /></div></Card>))}
          </div>
        ) : products.length === 0 ? (
          <EmptyState icon={<Package className="w-8 h-8 text-text-light" />} title="No products found in this category" description="Check back later for new listings" />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {products.map((product) => (
              <Link key={product.id} href={`/product/${product.id}`}>
                <Card hover className="p-0 overflow-hidden h-full">
                  <div className="aspect-[4/3] bg-surface-muted flex items-center justify-center overflow-hidden">
                    {product.images?.[0]?.url ? (
                      <img src={product.images[0].url} alt={product.name} className="w-full h-full object-cover hover:scale-105 transition-transform duration-300" />
                    ) : (
                      <div className="flex flex-col items-center gap-2 text-text-light"><Package className="w-8 h-8" /><span className="text-xs">No image</span></div>
                    )}
                  </div>
                  <div className="p-4">
                    <h3 className="font-semibold text-text mb-1 line-clamp-1">{product.name}</h3>
                    <p className="text-sm text-text-muted mb-2">{product.brand?.name || 'Unknown'}</p>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-text-light">MOQ: {product.moq || product.min_order_quantity || 'N/A'}</span>
                      {product.origin_country && <span className="flex items-center gap-1 text-text-light"><MapPin className="w-3 h-3" />{product.origin_country}</span>}
                    </div>
                  </div>
                </Card>
              </Link>
            ))}
          </div>
        )}

        {totalPages > 1 && (
          <div className="mt-8"><Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} /></div>
        )}
      </section>
      <PublicFooter />
    </div>
  );
}
