import Link from 'next/link';

export default async function BOMBuilderPage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = await params;
  const productId = resolvedParams.id;

  return (
    <div className="h-full flex flex-col">
      <div className="mb-4 flex justify-between items-center">
        <div>
          <Link href={`/workspace/products/${productId}`} className="text-sm text-indigo-600 hover:text-indigo-900 inline-block mb-1">
            &larr; Back to Blueprint
          </Link>
          <h2 className="text-2xl font-bold text-gray-900">BOM Builder</h2>
        </div>
        <div className="space-x-2">
          <button className="bg-white border border-gray-300 text-gray-700 px-3 py-1.5 rounded-md hover:bg-gray-50 text-sm font-medium">
            Add Node
          </button>
          <button className="bg-indigo-600 text-white px-3 py-1.5 rounded-md hover:bg-indigo-700 text-sm font-medium">
            Request Quotes
          </button>
        </div>
      </div>

      <div className="flex-1 bg-white border border-gray-200 rounded-lg shadow overflow-hidden flex">
        {/* BOM Tree Sidebar */}
        <div className="w-1/3 border-r border-gray-200 bg-gray-50 overflow-y-auto p-4">
          <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">Component Tree</h3>
          <ul className="space-y-2">
            <li className="text-sm font-medium text-gray-900 flex items-center p-2 bg-white rounded shadow-sm border border-gray-200">
              <span className="mr-2">📱</span> Smartphone Model X (Root)
            </li>
            <ul className="pl-6 space-y-2 mt-2 border-l border-gray-300 ml-3">
              <li className="text-sm text-gray-700 p-2 hover:bg-gray-100 rounded cursor-pointer border border-transparent hover:border-gray-200">
                Display Module
              </li>
              <li className="text-sm text-gray-700 p-2 hover:bg-gray-100 rounded cursor-pointer border border-transparent hover:border-gray-200">
                Main PCB
              </li>
              <li className="text-sm text-gray-700 p-2 bg-indigo-50 text-indigo-700 font-medium rounded border border-indigo-200 cursor-pointer">
                Battery Pack (Selected)
              </li>
              <li className="text-sm text-gray-700 p-2 hover:bg-gray-100 rounded cursor-pointer border border-transparent hover:border-gray-200">
                Shell/Casing
              </li>
            </ul>
          </ul>
        </div>

        {/* Selected Node Details / Sourcing Graph */}
        <div className="w-2/3 p-6 overflow-y-auto">
          <h3 className="text-xl font-medium text-gray-900 border-b border-gray-200 pb-2 mb-4">Battery Pack</h3>

          <div className="mb-6 grid grid-cols-2 gap-4">
             <div>
                <label className="block text-xs font-medium text-gray-500 uppercase">Quantity per unit</label>
                <div className="mt-1 text-sm text-gray-900">1</div>
             </div>
             <div>
                <label className="block text-xs font-medium text-gray-500 uppercase">Target Cost</label>
                <div className="mt-1 text-sm text-gray-900">$12.50</div>
             </div>
          </div>

          <div className="mt-8">
            <div className="flex justify-between items-center mb-4">
              <h4 className="text-lg font-medium text-gray-900">Mapped Suppliers</h4>
              <button className="text-sm text-indigo-600 hover:text-indigo-900 font-medium">+ Map Supplier</button>
            </div>

            <div className="border border-gray-200 rounded-md divide-y divide-gray-200">
              <div className="p-4 bg-gray-50 flex justify-between items-center">
                <div>
                  <div className="flex items-center">
                    <span className="font-medium text-gray-900 mr-2">Shenzhen Energy Co.</span>
                    <span className="px-2 py-0.5 text-xs rounded-full bg-blue-100 text-blue-800">Primary</span>
                  </div>
                  <div className="text-sm text-gray-500 mt-1">Quoted: $13.00 / Lead: 14 days</div>
                </div>
                <button className="text-gray-400 hover:text-gray-600">Edit</button>
              </div>
              <div className="p-4 bg-white flex justify-between items-center opacity-75">
                <div>
                  <div className="flex items-center">
                    <span className="font-medium text-gray-900 mr-2">Taiwan Batteries Ltd</span>
                    <span className="px-2 py-0.5 text-xs rounded-full bg-gray-200 text-gray-800">Fallback</span>
                  </div>
                  <div className="text-sm text-gray-500 mt-1">Quoted: $14.50 / Lead: 7 days</div>
                </div>
                <button className="text-gray-400 hover:text-gray-600">Edit</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
