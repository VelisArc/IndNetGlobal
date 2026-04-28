export default function SearchPage() {
  return (
    <div className="container mx-auto px-4 py-8">
      <h1 className="text-3xl font-bold mb-6">Search Platform</h1>
      <div className="flex gap-6">
        {/* Sidebar Filters */}
        <div className="w-1/4">
          <h2 className="font-semibold text-lg mb-4">Filters</h2>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1">Type</label>
              <select className="w-full border rounded p-2">
                <option>Products</option>
                <option>Suppliers</option>
              </select>
            </div>
            {/* Add more filters like MOQ, Lead Time here */}
          </div>
        </div>

        {/* Search Results */}
        <div className="w-3/4">
          <div className="mb-4">
            <input
              type="text"
              placeholder="Search for products, suppliers..."
              className="w-full border rounded p-3 text-lg"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {/* Mock Product Card */}
            <div className="border rounded-lg p-4 shadow-sm">
              <div className="bg-gray-200 h-40 rounded mb-4"></div>
              <h3 className="font-semibold text-lg">Industrial Widget</h3>
              <p className="text-gray-600 mb-2">By Acme Corp</p>
              <div className="flex justify-between items-center text-sm">
                <span>MOQ: 100</span>
                <span className="font-bold text-blue-600">$12.50</span>
              </div>
              <button className="mt-4 w-full bg-blue-600 text-white py-2 rounded hover:bg-blue-700">
                Contact Supplier
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
