'use client';

import ProductDetailPage from './[id]/page';

/** Static shell used by Pages rewrites for `/product/:id` deep links. */
export default function ProductRouteShell() {
  return <ProductDetailPage />;
}
