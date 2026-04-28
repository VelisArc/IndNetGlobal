import Link from "next/link";
import { apiFetch } from "@/lib/api";
import type { Category, Product } from "@/lib/types";

export const dynamic = "force-dynamic";

type CategoryPageProps = {
  params: Promise<{ slug: string }>;
};

function slugify(value: string) {
  return value.toLowerCase().replace(/\s+/g, "-");
}

export default async function CategoryPage({ params }: CategoryPageProps) {
  const { slug } = await params;
  const [products, categories] = await Promise.all([
    apiFetch<Product[]>("/api/v1/catalog/products"),
    apiFetch<Category[]>("/api/v1/catalog/categories"),
  ]);

  const allProducts = products ?? [];
  const allCategories = categories ?? [];

  const category =
    allCategories.find((item) => slugify(item.name) === slug) ??
    allCategories.find((item) =>
      item.children?.some((child) => slugify(child.name) === slug),
    );

  const matchingProducts = allProducts.filter((product) => {
    const categoryName = product.category?.name ?? "";
    const hierarchy = product.category?.hierarchy ?? "";
    return slugify(categoryName) === slug || slugify(hierarchy).includes(slug);
  });

  return (
    <div style={{ maxWidth: 1280, margin: "0 auto", padding: "40px 24px 64px" }}>
      <div style={{ fontSize: 14, color: "var(--text-muted)", marginBottom: 16 }}>
        <Link href="/" style={{ color: "inherit", textDecoration: "none" }}>
          Home
        </Link>{" "}
        /{" "}
        <Link href="/categories" style={{ color: "inherit", textDecoration: "none" }}>
          Categories
        </Link>{" "}
        / {category?.name ?? slug}
      </div>

      <div style={{ marginBottom: 28 }}>
        <h1 style={{ fontSize: 34, fontWeight: 700, marginBottom: 8 }}>
          {category?.name ?? slug.replace(/-/g, " ")}
        </h1>
        <p style={{ color: "var(--text-secondary)", lineHeight: 1.7 }}>
          {category?.hierarchy || "Marketplace discovery category"} with product and
          supplier visibility connected to RFQ and workspace flows.
        </p>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "280px minmax(0, 1fr)",
          gap: 24,
        }}
      >
        <aside className="card">
          <h2 style={{ fontSize: 18, fontWeight: 600, marginBottom: 14 }}>Subcategories</h2>
          <div style={{ display: "grid", gap: 10 }}>
            {(category?.children ?? []).map((child) => (
              <Link
                key={child.id}
                href={`/categories/${slugify(child.name)}`}
                style={{ color: "var(--text-secondary)", textDecoration: "none" }}
              >
                {child.name}
              </Link>
            ))}
            {(category?.children ?? []).length === 0 && (
              <div style={{ color: "var(--text-muted)" }}>No nested subcategories yet.</div>
            )}
          </div>
        </aside>

        <section>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 18, gap: 16, flexWrap: "wrap" }}>
            <div style={{ color: "var(--text-muted)" }}>
              Showing {matchingProducts.length} catalog items
            </div>
            <Link href="/search" className="btn-secondary" style={{ textDecoration: "none" }}>
              Open Full Search
            </Link>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
              gap: 18,
            }}
          >
            {matchingProducts.map((product) => (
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
                    {product.organization?.name || "Supplier"}
                  </div>
                  <div style={{ display: "grid", gap: 6, color: "var(--text-secondary)" }}>
                    <div>Base price: ${Number(product.base_price).toFixed(2)}</div>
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
