export const runtime = 'edge';

export default function ProductDetailsPage({ params }: { params: { id: string } }) {
  return (
    <div className="container mx-auto px-4 py-8">
      <div className="flex flex-col md:flex-row gap-12">
        {/* Product Images */}
        <div className="w-full md:w-1/2">
          <div className="bg-gray-200 w-full h-96 rounded-lg mb-4 flex items-center justify-center text-gray-500">
            Main Image
          </div>
          <div className="flex gap-4 overflow-x-auto">
            <div className="bg-gray-200 w-24 h-24 rounded flex-shrink-0"></div>
            <div className="bg-gray-200 w-24 h-24 rounded flex-shrink-0"></div>
            <div className="bg-gray-200 w-24 h-24 rounded flex-shrink-0"></div>
          </div>
        </div>

        {/* Product Info */}
        <div className="w-full md:w-1/2">
          <div className="mb-2 text-sm text-blue-600 font-medium">Category Name</div>
          <h1 className="text-3xl font-bold mb-4">Industrial Grade Steel Pipe {params.id}</h1>

          <div className="flex items-center gap-4 mb-6 pb-6 border-b">
            <div className="font-semibold text-gray-700">Supplier: <span className="text-blue-600">SteelCo Manufacturing</span></div>
            <span className="bg-green-100 text-green-800 text-xs px-2 py-1 rounded font-medium">Verified Supplier</span>
          </div>

          <div className="mb-8">
            <div className="text-3xl font-bold text-gray-900 mb-2">$45.00 <span className="text-sm font-normal text-gray-500">/ unit</span></div>
            <div className="flex gap-8 text-sm text-gray-600">
              <div><span className="font-medium text-gray-900">MOQ:</span> 500 units</div>
              <div><span className="font-medium text-gray-900">Lead Time:</span> 14 days</div>
            </div>
          </div>

          <div className="mb-8">
            <h3 className="font-semibold text-lg mb-3">Key Specifications</h3>
            <ul className="space-y-2 text-sm">
              <li className="flex border-b pb-2"><span className="w-1/3 text-gray-500">Material</span><span className="w-2/3 font-medium">Stainless Steel 304</span></li>
              <li className="flex border-b pb-2"><span className="w-1/3 text-gray-500">Diameter</span><span className="w-2/3 font-medium">2 inches</span></li>
              <li className="flex border-b pb-2"><span className="w-1/3 text-gray-500">Thickness</span><span className="w-2/3 font-medium">5mm</span></li>
            </ul>
          </div>

          <div className="flex gap-4">
            <button className="flex-1 bg-blue-600 text-white py-3 rounded-lg font-medium hover:bg-blue-700 transition">
              Request Quote (RFQ)
            </button>
            <button className="flex-1 border border-gray-300 py-3 rounded-lg font-medium hover:bg-gray-50 transition">
              Contact Supplier
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
