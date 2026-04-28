export const runtime = 'edge';

export default function SupplierProfilePage({ params }: { params: { id: string } }) {
  return (
    <div className="container mx-auto px-4 py-8">
      {/* Header Banner */}
      <div className="w-full h-48 bg-gray-800 rounded-t-xl mb-4"></div>

      {/* Profile Header */}
      <div className="bg-white rounded-b-xl shadow-sm border p-6 mb-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 relative">
        <div className="flex items-center gap-6">
          <div className="w-24 h-24 bg-gray-200 rounded-full border-4 border-white shadow-md -mt-16 z-10 flex-shrink-0"></div>
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              Supplier Name {params.id}
              <svg className="w-5 h-5 text-blue-500" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd"></path></svg>
            </h1>
            <p className="text-gray-600">Manufacturer • Electronic Components • ISO 9001</p>
          </div>
        </div>
        <div className="flex gap-3 w-full md:w-auto">
          <button className="flex-1 md:flex-none px-6 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700">Contact</button>
          <button className="flex-1 md:flex-none px-6 py-2 border border-gray-300 rounded-lg font-medium hover:bg-gray-50">Save</button>
        </div>
      </div>

      <div className="flex flex-col md:flex-row gap-8">
        {/* About Sidebar */}
        <div className="w-full md:w-1/3 space-y-6">
          <div className="border rounded-xl p-6 bg-white shadow-sm">
            <h3 className="font-bold text-lg mb-4">About</h3>
            <p className="text-gray-600 text-sm mb-4 leading-relaxed">
              We are a leading manufacturer of high-quality electronic components with over 20 years of experience serving the automotive and consumer electronics industries.
            </p>
            <div className="space-y-3 text-sm">
              <div className="flex justify-between border-b pb-2"><span className="text-gray-500">Founded</span><span className="font-medium">2005</span></div>
              <div className="flex justify-between border-b pb-2"><span className="text-gray-500">Location</span><span className="font-medium">Taiwan</span></div>
              <div className="flex justify-between border-b pb-2"><span className="text-gray-500">Employees</span><span className="font-medium">500-1000</span></div>
            </div>
          </div>

          <div className="border rounded-xl p-6 bg-white shadow-sm">
            <h3 className="font-bold text-lg mb-4">Certifications</h3>
            <div className="flex flex-wrap gap-2">
              <span className="px-3 py-1 bg-gray-100 text-gray-700 text-xs rounded-full border">ISO 9001:2015</span>
              <span className="px-3 py-1 bg-gray-100 text-gray-700 text-xs rounded-full border">RoHS Compliant</span>
            </div>
          </div>
        </div>

        {/* Product Catalog */}
        <div className="w-full md:w-2/3">
          <h2 className="text-xl font-bold mb-6">Product Catalog</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            {/* Mock Products */}
            <div className="border rounded-lg p-4 bg-white shadow-sm">
              <div className="bg-gray-200 h-40 rounded mb-4"></div>
              <h4 className="font-semibold mb-1">Microcontroller Unit V2</h4>
              <p className="text-sm text-gray-500 mb-2">Integrated Circuits</p>
              <div className="font-bold">$2.50 <span className="text-xs font-normal text-gray-500">MOQ: 1000</span></div>
            </div>
            <div className="border rounded-lg p-4 bg-white shadow-sm">
              <div className="bg-gray-200 h-40 rounded mb-4"></div>
              <h4 className="font-semibold mb-1">Capacitor Pack</h4>
              <p className="text-sm text-gray-500 mb-2">Passive Components</p>
              <div className="font-bold">$0.10 <span className="text-xs font-normal text-gray-500">MOQ: 5000</span></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
