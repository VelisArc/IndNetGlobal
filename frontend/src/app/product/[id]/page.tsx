import Link from "next/link";
import { apiFetch } from "@/lib/api";
import type { Product } from "@/lib/types";

export const dynamic = "force-dynamic";

type ProductPageProps = {
  params: Promise<{ id: string }>;
};

export default async function ProductDetailsPage({ params }: ProductPageProps) {
  const { id } = await params;
  const product = await apiFetch<Product>(`/api/v1/catalog/products/${id}`);

  if (!product) {
    return (
      <div style={{ maxWidth: 960, margin: "0 auto", padding: "48px 24px" }}>
        <div className="card">
          <h1 style={{ fontSize: 28, fontWeight: 700, marginBottom: 10 }}>Product not found</h1>
          <Link href="/search" className="btn-secondary" style={{ textDecoration: "none" }}>
            Back to search
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 1200, margin: "0 auto", padding: "40px 24px 64px" }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 30 }}>
        <div className="card" style={{ minHeight: 340, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: 64, marginBottom: 10 }}>CATALOG</div>
            <div style={{ color: "var(--text-muted)" }}>Image and datasheet gallery placeholder</div>
          </div>
        </div>

        <div>
          <div className="badge badge-info" style={{ marginBottom: 12 }}>
            {product.category?.name || "Catalog item"}
          </div>
          <h1 style={{ fontSize: 34, fontWeight: 700, marginBottom: 12 }}>{product.name}</h1>
          <div style={{ color: "var(--text-secondary)", marginBottom: 18 }}>
            Supplier:{" "}
            <Link href={`/supplier/${product.org_id}`} style={{ color: "var(--accent-cyan)", textDecoration: "none" }}>
              {product.organization?.name || "Supplier profile"}
            </Link>
          </div>
          <div className="card" style={{ padding: 18, marginBottom: 18 }}>
            <div style={{ fontSize: 32, fontWeight: 700, marginBottom: 6 }}>
              ${Number(product.base_price).toFixed(2)}
            </div>
            <div style={{ color: "var(--text-secondary)" }}>Base unit price</div>
          </div>
          <div style={{ display: "grid", gap: 10, color: "var(--text-secondary)", marginBottom: 24 }}>
            <div>MOQ: {product.moq.toLocaleString()}</div>
            <div>Lead time: {product.lead_time_days} days</div>
            <div>Category hierarchy: {product.category?.hierarchy || product.category?.name || "N/A"}</div>
          </div>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            <button className="btn-primary">Request Quote</button>
            <Link href="/workspace/rfqs" className="btn-secondary" style={{ textDecoration: "none" }}>
              Compare in Workspace
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
