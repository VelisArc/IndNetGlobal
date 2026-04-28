import Link from 'next/link';

export default async function ProductDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = await params;
  const productId = resolvedParams.id;

  return (
    <div>
      <div className="mb-6">
        <Link href="/workspace/products" className="text-sm text-indigo-600 hover:text-indigo-900 mb-2 inline-block">
          &larr; Back to Products
        </Link>
        <div className="flex justify-between items-end">
          <div>
            <h2 className="text-3xl font-bold text-gray-900">Smartphone Model X</h2>
            <p className="text-gray-500 mt-1">Product ID: {productId}</p>
          </div>
          <div className="space-x-3">
            <Link href={`/workspace/products/${productId}/bom`} className="bg-indigo-600 text-white px-4 py-2 rounded-md hover:bg-indigo-700 font-medium">
              Open BOM Builder
            </Link>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="col-span-2 bg-white shadow rounded-lg p-6 border border-gray-200">
          <h3 className="text-lg font-medium text-gray-900 mb-4">Product Details</h3>
          <dl className="grid grid-cols-1 gap-x-4 gap-y-6 sm:grid-cols-2">
            <div className="sm:col-span-1">
              <dt className="text-sm font-medium text-gray-500">Category</dt>
              <dd className="mt-1 text-sm text-gray-900">Consumer Electronics</dd>
            </div>
            <div className="sm:col-span-1">
              <dt className="text-sm font-medium text-gray-500">Target Cost</dt>
              <dd className="mt-1 text-sm text-gray-900">$245.00</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-sm font-medium text-gray-500">Description</dt>
              <dd className="mt-1 text-sm text-gray-900">Next generation flagship smartphone blueprint.</dd>
            </div>
          </dl>
        </div>
        <div className="col-span-1 bg-white shadow rounded-lg p-6 border border-gray-200">
          <h3 className="text-lg font-medium text-gray-900 mb-4">BOM Summary</h3>
          <ul className="space-y-3">
            <li className="flex justify-between text-sm">
              <span className="text-gray-500">Total Components</span>
              <span className="font-medium text-gray-900">42</span>
            </li>
            <li className="flex justify-between text-sm">
              <span className="text-gray-500">Suppliers Mapped</span>
              <span className="font-medium text-gray-900">12 / 42</span>
            </li>
            <li className="flex justify-between text-sm">
              <span className="text-gray-500">Estimated Cost</span>
              <span className="font-medium text-orange-600">$180.50 (Partial)</span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
