'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Folder,
  Package,
  Search,
  RefreshCw,
  ChevronDown,
  Plus,
  Edit,
  Trash2,
  Image as ImageIcon,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPost, apiPut, apiDelete, apiErrorMessage } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Modal, ModalBody, ModalHeader } from '@/components/ui/modal';
import { SkeletonTable } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { Toaster, toast } from 'sonner';
import { ColumnDef, flexRender, getCoreRowModel, getPaginationRowModel, useReactTable } from '@tanstack/react-table';
import Image from 'next/image';

// ---------------------------------------------------------------- types

const PRODUCT_TYPES = ['raw-material', 'finished-good', 'service', 'component'] as const;
type ProductType = (typeof PRODUCT_TYPES)[number];

const PRODUCT_STATUSES = ['active', 'inactive', 'discontinued', 'draft'] as const;
type ProductStatus = (typeof PRODUCT_STATUSES)[number];

interface Category {
  id: string;
  name: string;
  code: string;
  description?: string | null;
  parent_id?: string | null;
  product_count?: number;
  created_at: string;
}

interface Product {
  id: string;
  name: string;
  code: string;
  description?: string | null;
  product_type: ProductType;
  status: ProductStatus;
  cost_price?: number | null;
  selling_price?: number | null;
  uom?: string | null;
  category_id?: string | null;
  images: ProductImage[];
  created_at: string;
}

interface ProductImage {
  id: string;
  product_id: string;
  url: string;
  alt_text?: string | null;
  sort_order: number;
  mime_type: string;
  created_at: string;
}

// ---------------------------------------------------------------- constants

const TYPE_BADGE_TONE: Record<ProductType, 'default' | 'primary' | 'secondary' | 'success' | 'destructive' | 'outline'> = {
  'raw-material': 'outline',
  'finished-good': 'primary',
  'service': 'success',
  'component': 'secondary',
};

const STATUS_BADGE_TONE: Record<ProductStatus, 'default' | 'primary' | 'secondary' | 'success' | 'destructive' | 'outline'> = {
  active: 'success',
  inactive: 'outline',
  discontinued: 'destructive',
  draft: 'outline',
};

const num = (value: unknown): number => Number(value) || 0;

const money = (value: unknown, currency = 'INR'): string => {
  const amount = num(value);
  try {
    return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString('en-IN')}`;
  }
};

const dateLabel = (value?: string | null): string => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

// ---------------------------------------------------------------- page

export default function CatalogPage() {
  const [summary, setSummary] = useState<{
    total_products: number;
    active_products: number;
    total_categories: number;
    total_images: number;
  } | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'dashboard' | 'categories' | 'products'>('dashboard');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');

  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [categoryForm, setCategoryForm] = useState({ name: '', code: '', description: '' });

  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [productForm, setProductForm] = useState({
    name: '',
    code: '',
    description: '',
    product_type: 'finished-good' as ProductType,
    status: 'active' as ProductStatus,
    cost_price: '',
    selling_price: '',
    uom: 'each',
    category_id: '',
  });

  const loadAll = useCallback(async () => {
    try {
      const [summaryRes, categoriesRes, productsRes] = await Promise.all([
        apiGet<{ total_products: number; active_products: number; total_categories: number; total_images: number }>('/private/catalog/summary'),
        apiGet<Category[]>('/private/catalog/categories'),
        apiGet<Product[]>('/private/catalog/products'),
      ]);
      setSummary(summaryRes || null);
      setCategories(Array.isArray(categoriesRes) ? categoriesRes : []);
      setProducts(Array.isArray(productsRes) ? productsRes : []);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not load catalog data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Category form handling
  const handleCategorySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingCategory) {
        await apiPut(`/private/catalog/categories/${editingCategory.id}`, categoryForm);
        toast.success('Category updated successfully');
      } else {
        await apiPost('/private/catalog/categories', categoryForm);
        toast.success('Category created successfully');
      }
      setCategoryModalOpen(false);
      setEditingCategory(null);
      setCategoryForm({ name: '', code: '', description: '' });
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not save category'));
    }
  };

  const openCategoryModal = (category?: Category) => {
    if (category) {
      setEditingCategory(category);
      setCategoryForm({
        name: category.name,
        code: category.code,
        description: category.description || '',
      });
    } else {
      setEditingCategory(null);
      setCategoryForm({ name: '', code: '', description: '' });
    }
    setCategoryModalOpen(true);
  };

  const handleDeleteCategory = async (id: string) => {
    try {
      await apiDelete(`/private/catalog/categories/${id}`);
      toast.success('Category deleted successfully');
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not delete category'));
    }
  };

  // Product form handling
  const handleProductSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingProduct) {
        await apiPut(`/private/catalog/products/${editingProduct.id}`, productForm);
        toast.success('Product updated successfully');
      } else {
        await apiPost('/private/catalog/products', productForm);
        toast.success('Product created successfully');
      }
      setProductModalOpen(false);
      setEditingProduct(null);
      setProductForm({
        name: '',
        code: '',
        description: '',
        product_type: 'finished-good',
        status: 'active',
        cost_price: '',
        selling_price: '',
        uom: 'each',
        category_id: '',
      });
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not save product'));
    }
  };

  const openProductModal = (product?: Product) => {
    if (product) {
      setEditingProduct(product);
      setProductForm({
        name: product.name,
        code: product.code,
        description: product.description || '',
        product_type: product.product_type,
        status: product.status,
        cost_price: product.cost_price?.toString() || '',
        selling_price: product.selling_price?.toString() || '',
        uom: product.uom || 'each',
        category_id: product.category_id || '',
      });
    } else {
      setEditingProduct(null);
      setProductForm({
        name: '',
        code: '',
        description: '',
        product_type: 'finished-good',
        status: 'active',
        cost_price: '',
        selling_price: '',
        uom: 'each',
        category_id: categoryFilter,
      });
    }
    setProductModalOpen(true);
  };

  // Filtered data
  const filteredProducts = useMemo(() => {
    return products.filter(p => {
      const matchesSearch = p.name.toLowerCase().includes(search.toLowerCase()) ||
                           p.code.toLowerCase().includes(search.toLowerCase());
      const matchesCategory = !categoryFilter || p.category_id === categoryFilter;
      return matchesSearch && matchesCategory;
    });
  }, [products, search, categoryFilter]);

  // Categories table columns
  const categoryColumns: ColumnDef<Category>[] = useMemo(() => [
    {
      accessorKey: 'code',
      header: 'Code',
      cell: ({ getValue }) => (
        <span className="font-mono text-xs text-slate-600">{getValue<string>()}</span>
      ),
    },
    {
      accessorKey: 'name',
      header: 'Name',
      cell: ({ getValue }) => <span className="font-medium text-slate-900">{getValue<string>()}</span>,
    },
    {
      accessorKey: 'description',
      header: 'Description',
      cell: ({ getValue }) => <span className="text-slate-500 text-sm">{getValue<string | null>() || '-'}</span>,
    },
    {
      accessorKey: 'product_count',
      header: 'Products',
      cell: ({ getValue }) => (
        <span className="text-slate-600">{getValue<number | null>() ?? 0}</span>
      ),
    },
    {
      id: 'actions',
      header: '',
      cell: ({ row }) => (
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" onClick={() => openCategoryModal(row.original)}>
            <Edit className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="sm" onClick={() => handleDeleteCategory(row.original.id)}>
            <Trash2 className="h-4 w-4 text-red-500" />
          </Button>
        </div>
      ),
    },
  ], []);

  // Products table columns
  const productColumns: ColumnDef<Product>[] = useMemo(() => [
    {
      accessorKey: 'code',
      header: 'Code',
      cell: ({ getValue }) => (
        <span className="font-mono text-xs text-slate-600">{getValue<string>()}</span>
      ),
    },
    {
      accessorKey: 'name',
      header: 'Name',
      cell: ({ getValue }) => <span className="font-medium text-slate-900">{getValue<string>()}</span>,
    },
    {
      accessorKey: 'product_type',
      header: 'Type',
      cell: ({ getValue }) => {
        const type = getValue<ProductType>();
        return (
          <Badge variant={TYPE_BADGE_TONE[type] || 'outline'}>
            {type.replace('-', ' ')}
          </Badge>
        );
      },
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ getValue }) => {
        const status = getValue<ProductStatus>();
        return (
          <Badge variant={STATUS_BADGE_TONE[status] || 'outline'}>
            {status}
          </Badge>
        );
      },
    },
    {
      accessorKey: 'selling_price',
      header: 'Price',
      cell: ({ getValue }) => (
        <span className="font-medium text-slate-900">
          {getValue<number | null>() ? money(getValue<number | null>()) : '-'}
        </span>
      ),
    },
    {
      accessorKey: 'images',
      header: 'Images',
      cell: ({ getValue }) => {
        const images = getValue<ProductImage[]>();
        return (
          <div className="flex gap-1">
            {images.slice(0, 3).map(img => (
              <Image
                key={img.id}
                src={img.url}
                alt={img.alt_text || 'Product image'}
                width={32}
                height={32}
                className="rounded border"
              />
            ))}
            {images.length > 3 && (
              <span className="text-xs text-slate-500">+{images.length - 3}</span>
            )}
          </div>
        );
      },
    },
    {
      id: 'actions',
      header: '',
      cell: ({ row }) => (
        <Button variant="ghost" size="sm" onClick={() => openProductModal(row.original)}>
          <Edit className="h-4 w-4" />
        </Button>
      ),
    },
  ], []);

  // Tables
  const categoryTable = useReactTable({
    data: categories,
    columns: categoryColumns,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  const productTable = useReactTable({
    data: filteredProducts,
    columns: productColumns,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  // Loading state
  if (loading) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold text-slate-900">Catalog</h1>
        </div>
        <SkeletonTable rows={6} />
      </div>
    );
  }

  // Empty state
  if (activeTab === 'dashboard') {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold text-slate-900">Catalog Management</h1>
        <p className="text-sm text-slate-500">
          Manage product catalog, categories, and asset images for your procurement operations.
        </p>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            { label: 'Products', value: summary?.total_products ?? 0 },
            { label: 'Active Products', value: summary?.active_products ?? 0 },
            { label: 'Categories', value: summary?.total_categories ?? 0 },
            { label: 'Images', value: summary?.total_images ?? 0 },
          ].map((kpi) => (
            <Card key={kpi.label} className="!rounded-none border-slate-200 bg-white p-3 shadow-none">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {kpi.label}
              </p>
              <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">{kpi.value}</p>
            </Card>
          ))}
        </div>

        <Card className="!rounded-none border-slate-200 bg-white shadow-none">
          <div className="p-4">
            <h3 className="text-sm font-bold text-slate-900 mb-3">Quick Actions</h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              <Button variant="outline" onClick={() => { setActiveTab('categories'); openCategoryModal(); }}>
                Add Category
              </Button>
              <Button variant="outline" onClick={() => { setActiveTab('products'); openProductModal(); }}>
                Add Product
              </Button>
              <Button variant="outline" onClick={() => setActiveTab('dashboard')}>
                View Dashboard
              </Button>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900 capitalize">
          {activeTab.replace('-', ' ')}
        </h1>
        <Button variant="outline" size="sm" onClick={loadAll}>
          <RefreshCw className="h-4 w-4 mr-2" />
          Refresh
        </Button>
      </div>

      {activeTab === 'categories' && (
        <Card className="!rounded-none border-slate-200 bg-white shadow-none">
          <div className="p-4 flex justify-end">
            <Button size="sm" onClick={() => openCategoryModal()}>
              <Plus className="h-4 w-4 mr-2" />
              Add Category
            </Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="px-3 py-2 text-left">Code</th>
                  <th className="px-3 py-2 text-left">Name</th>
                  <th className="px-3 py-2 text-left">Description</th>
                  <th className="px-3 py-2 text-left">Products</th>
                  <th className="px-3 py-2 text-left"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {categories.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-3 py-4 text-center text-slate-500">
                      No categories found
                    </td>
                  </tr>
                ) : (
                  categoryTable.getRowModel().getRows().map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50">
                      {categoryTable.getAllColumns().map((column) => (
                        <td key={column.id} className="px-3 py-2">
                          {flexRender(column.columnDef, row.getCellContext())}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {activeTab === 'products' && (
        <>
          <div className="flex gap-3">
            <div className="flex-1 min-w-64">
              <Input
                placeholder="Search products..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                leftIcon={<Search className="h-4 w-4" />}
              />
            </div>
            <Select
              placeholder="Filter by category..."
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              <option value="">All Categories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </Select>
          </div>

          <Card className="!rounded-none border-slate-200 bg-white shadow-none">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-3 py-2 text-left">Code</th>
                    <th className="px-3 py-2 text-left">Name</th>
                    <th className="px-3 py-2 text-left">Type</th>
                    <th className="px-3 py-2 text-left">Status</th>
                    <th className="px-3 py-2 text-left">Price</th>
                    <th className="px-3 py-2 text-left">Images</th>
                    <th className="px-3 py-2 text-left"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredProducts.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-3 py-4 text-center text-slate-500">
                        No products found
                      </td>
                    </tr>
                  ) : (
                    productTable.getRowModel().getRows().map((row) => (
                      <tr key={row.id} className="hover:bg-slate-50">
                        {productTable.getAllColumns().map((column) => (
                          <td key={column.id} className="px-3 py-2">
                            {flexRender(column.columnDef, row.getCellContext())}
                          </td>
                        ))}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      {/* Category Modal */}
      <Modal
        isOpen={categoryModalOpen}
        onClose={() => {
          setCategoryModalOpen(false);
          setEditingCategory(null);
        }}
        title={editingCategory ? 'Edit Category' : 'New Category'}
        size="lg"
      >
        <form onSubmit={handleCategorySubmit}>
          <ModalHeader>{editingCategory ? 'Edit Category' : 'New Category'}</ModalHeader>
          <ModalBody>
            <div className="space-y-3">
              <Input
                label="Name"
                name="name"
                value={categoryForm.name}
                onChange={(e) => setCategoryForm({ ...categoryForm, name: e.target.value })}
                required
                placeholder="Enter category name"
              />
              <Input
                label="Code"
                name="code"
                value={categoryForm.code}
                onChange={(e) => setCategoryForm({ ...categoryForm, code: e.target.value })}
                required
                placeholder="e.g., CAT-001"
              />
              <Input
                label="Description"
                name="description"
                value={categoryForm.description}
                onChange={(e) => setCategoryForm({ ...categoryForm, description: e.target.value })}
                multiline
                rows={3}
                placeholder="Category description"
              />
            </div>
          </ModalBody>
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <Button type="button" variant="ghost" onClick={() => setCategoryModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              {editingCategory ? 'Update Category' : 'Create Category'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Product Modal */}
      <Modal
        isOpen={productModalOpen}
        onClose={() => {
          setProductModalOpen(false);
          setEditingProduct(null);
        }}
        title={editingProduct ? 'Edit Product' : 'New Product'}
        size="lg"
      >
        <form onSubmit={handleProductSubmit}>
          <ModalHeader>{editingProduct ? 'Edit Product' : 'New Product'}</ModalHeader>
          <ModalBody>
            <div className="space-y-3">
              <Input
                label="Name"
                name="name"
                value={productForm.name}
                onChange={(e) => setProductForm({ ...productForm, name: e.target.value })}
                required
                placeholder="Enter product name"
              />
              <Input
                label="Code"
                name="code"
                value={productForm.code}
                onChange={(e) => setProductForm({ ...productForm, code: e.target.value })}
                required
                placeholder="e.g., PROD-001"
              />
              <Input
                label="Description"
                name="description"
                value={productForm.description}
                onChange={(e) => setProductForm({ ...productForm, description: e.target.value })}
                multiline
                rows={3}
                placeholder="Product description"
              />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Select
                  label="Product Type"
                  value={productForm.product_type}
                  onChange={(e) => setProductForm({ ...productForm, product_type: e.target.value as ProductType })}
                >
                  {PRODUCT_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type.replace('-', ' ')}
                    </option>
                  ))}
                </Select>
                <Select
                  label="Status"
                  value={productForm.status}
                  onChange={(e) => setProductForm({ ...productForm, status: e.target.value as ProductStatus })}
                >
                  {PRODUCT_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  label="Cost Price"
                  name="cost_price"
                  type="number"
                  value={productForm.cost_price}
                  onChange={(e) => setProductForm({ ...productForm, cost_price: e.target.value })}
                  placeholder="0.00"
                />
                <Input
                  label="Selling Price"
                  name="selling_price"
                  type="number"
                  value={productForm.selling_price}
                  onChange={(e) => setProductForm({ ...productForm, selling_price: e.target.value })}
                  placeholder="0.00"
                />
              </div>
              <Input
                label="Unit of Measure"
                name="uom"
                value={productForm.uom}
                onChange={(e) => setProductForm({ ...productForm, uom: e.target.value })}
                placeholder="e.g., each, kg, liter"
              />
            </div>
          </ModalBody>
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <Button type="button" variant="ghost" onClick={() => setProductModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              {editingProduct ? 'Update Product' : 'Create Product'}
            </Button>
          </div>
        </form>
      </Modal>

      <Toaster position="top-right" />
    </div>
  );
}