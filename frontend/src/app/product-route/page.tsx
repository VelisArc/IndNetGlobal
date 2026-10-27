'use client';

import ProductDetailPage from '../product/[id]/page';

/** Static Pages shell for the `/product/:id` deep-link rewrite. */
export default function ProductDeepLinkShell() {
  return <ProductDetailPage />;
}
