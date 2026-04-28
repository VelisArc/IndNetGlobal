import Link from "next/link";
import { apiFetch } from "@/lib/api";
import type { Organization, Product } from "@/lib/types";

export const dynamic = "force-dynamic";

type SupplierPageProps = {
  params: Promise<{ id: string }>;
};

export default async function SupplierProfilePage({ params }: SupplierPageProps) {
  const { id } = await params;
  const [organization, products] = await Promise.all([
    apiFetch<Organization>(`/api/v1/orgs/${id}`),
    apiFetch<Product[]>("/api/v1/catalog/products"),
  ]);

  const supplierProducts = (products ?? []).filter((product) => product.org_id === id);

  if (!organization) {
    return (
      <div style={{ maxWidth: 960, margin: "0 auto", padding: "48px 24px" }}>
        <div className="card">
          <h1 style={{ fontSize: 28, fontWeight: 700, marginBottom: 10 }}>Supplier not found</h1>
          <Link href="/search" className="btn-secondary" style={{ textDecoration: "none" }}>
            Back to search
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 1200, margin: "0 auto", padding: "40px 24px 64px" }}>
      <div className="card" style={{ marginBottom: 24 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 18, flexWrap: "wrap" }}>
          <div>
            <div className="badge badge-success" style={{ marginBottom: 10 }}>
              Verified business profile
            </div>
            <h1 style={{ fontSize: 34, fontWeight: 700, marginBottom: 8 }}>{organization.name}</h1>
            <p style={{ color: "var(--text-secondary)", lineHeight: 1.7 }}>
              {organization.type} organization with workspace-linked supplier profile,
              contact routing, and marketplace catalog presence.
            </p>
          </div>
          <div style={{ display: "flex", gap: 10, alignItems: "start", flexWrap: "wrap" }}>
            <button className="btn-primary">Contact Supplier</button>
            <Link href="/workspace/suppliers" className="btn-secondary" style={{ textDecoration: "none" }}>
              Add to Network
            </Link>
          </div>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "320px minmax(0, 1fr)", gap: 24 }}>
        <aside className="card">
          <h2 style={{ fontSize: 20, fontWeight: 600, marginBottom: 14 }}>Profile Snapshot</h2>
          <div style={{ display: "grid", gap: 10, color: "var(--text-secondary)" }}>
            <div>Type: {organization.type}</div>
            <div>GST / Tax ID: {organization.tax_id || "Not published"}</div>
            <div>Users: {organization.users?.length ?? 0}</div>
            <div>Teams: {organization.teams?.length ?? 0}</div>
          </div>
        </aside>

        <section>
          <h2 style={{ fontSize: 22, fontWeight: 600, marginBottom: 16 }}>Catalog</h2>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))",
              gap: 18,
            }}
          >
            {supplierProducts.map((product) => (
              <Link
                key={product.id}
                href={`/product/${product.id}`}
                style={{ textDecoration: "none" }}
              >
                <div className="card">
                  <div style={{ fontSize: 18, fontWeight: 600, color: "var(--text-primary)", marginBottom: 8 }}>
                    {product.name}
                  </div>
                  <div style={{ color: "var(--text-muted)", marginBottom: 12 }}>
                    {product.category?.name || "Catalog"}
                  </div>
                  <div style={{ display: "grid", gap: 6, color: "var(--text-secondary)" }}>
                    <div>Price: ${Number(product.base_price).toFixed(2)}</div>
                    <div>MOQ: {product.moq.toLocaleString()}</div>
                    <div>Lead time: {product.lead_time_days} days</div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
