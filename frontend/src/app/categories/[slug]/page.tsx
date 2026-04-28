export const runtime = 'edge';

export default function CategoryPage({ params }: { params: { slug: string } }) {
  return (
    <div className="container mx-auto px-4 py-8">
      {/* Breadcrumbs */}
      <div className="text-sm text-gray-500 mb-6">
        Home &gt; Categories &gt; <span className="text-gray-900 font-medium">{params.slug}</span>
      </div>

      <h1 className="text-3xl font-bold mb-8 capitalize">{params.slug.replace('-', ' ')}</h1>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        {/* Subcategories sidebar */}
        <div className="md:col-span-1 border-r pr-4">
          <h2 className="font-semibold text-lg mb-4">Subcategories</h2>
          <ul className="space-y-2 text-gray-600">
            <li className="hover:text-blue-600 cursor-pointer">Subcategory 1</li>
            <li className="hover:text-blue-600 cursor-pointer">Subcategory 2</li>
            <li className="hover:text-blue-600 cursor-pointer">Subcategory 3</li>
          </ul>
        </div>

        {/* Category Products */}
        <div className="md:col-span-3">
          <div className="flex justify-between items-center mb-6">
            <span className="text-gray-600">Showing 24 products</span>
            <select className="border rounded p-2 text-sm">
              <option>Sort by: Popular</option>
              <option>Price: Low to High</option>
              <option>Price: High to Low</option>
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {/* Mock Product */}
            <div className="border rounded-lg p-4 shadow-sm hover:shadow-md transition">
              <div className="bg-gray-200 h-48 rounded mb-4 flex items-center justify-center text-gray-500">
                Product Image
              </div>
              <h3 className="font-medium text-lg mb-1">{params.slug} Item</h3>
              <p className="text-sm text-gray-500 mb-3">Supplier Name</p>
              <p className="font-bold text-lg">$99.00</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
