import React from 'react';
import Link from 'next/link';

export function Navigation() {
  return (
    <nav className="space-y-1">
      <Link href="/workspace" className="block px-4 py-2 text-sm font-medium text-gray-900 bg-gray-100 rounded-md">
        Overview
      </Link>
      <Link href="/workspace/products" className="block px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 hover:text-gray-900 rounded-md">
        Products
      </Link>
      <Link href="/workspace/suppliers" className="block px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 hover:text-gray-900 rounded-md">
        Suppliers
      </Link>
    </nav>
  );
}
