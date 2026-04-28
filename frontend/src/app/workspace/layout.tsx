import React from 'react';
import Link from 'next/link';

export default function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex h-screen bg-gray-50">
      {/* Sidebar Navigation */}
      <aside className="w-64 bg-white border-r border-gray-200">
        <div className="h-16 flex items-center px-6 border-b border-gray-200">
          <h1 className="text-xl font-bold text-gray-800">Private Workspace</h1>
        </div>
        <nav className="p-4 space-y-1">
          <Link href="/workspace" className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 rounded-md">
            Overview
          </Link>
          <Link href="/workspace/products" className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 rounded-md">
            Products (BOM)
          </Link>
          <Link href="/workspace/suppliers" className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 rounded-md">
            Suppliers
          </Link>
          <Link href="/workspace/rfqs" className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 rounded-md">
            RFQs
          </Link>
        </nav>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 overflow-y-auto">
        <header className="h-16 bg-white border-b border-gray-200 flex items-center px-8">
          <div className="flex-1"></div>
          <div className="flex items-center space-x-4">
            <span className="text-sm font-medium text-gray-700">User Profile</span>
          </div>
        </header>
        <div className="p-8">
          {children}
        </div>
      </main>
    </div>
  );
}
