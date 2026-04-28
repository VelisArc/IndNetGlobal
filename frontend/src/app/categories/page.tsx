import Link from "next/link";
import { apiFetch } from "@/lib/api";
import type { Category } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function CategoriesPage() {
  const categories = (await apiFetch<Category[]>("/api/v1/catalog/categories")) ?? [];

  return (
    <div style={{ maxWidth: 1280, margin: "0 auto", padding: "40px 24px 64px" }}>
      <div style={{ marginBottom: 28 }}>
        <h1 style={{ fontSize: 34, fontWeight: 700, marginBottom: 8 }}>
          Category Directory
        </h1>
        <p style={{ color: "var(--text-secondary)", maxWidth: 760, lineHeight: 1.7 }}>
          Canonical categories help normalize supplier catalogs, BOM components,
          search filters, and alternate sourcing logic across the platform.
        </p>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
          gap: 20,
        }}
      >
        {categories.map((category) => (
          <Link
            key={category.id}
            href={`/categories/${category.name.toLowerCase().replace(/\s+/g, "-")}`}
            style={{ textDecoration: "none" }}
          >
            <div className="card">
              <div style={{ fontSize: 20, fontWeight: 600, marginBottom: 8 }}>
                {category.name}
              </div>
              <div style={{ color: "var(--text-muted)", marginBottom: 10 }}>
                {category.hierarchy || "Marketplace taxonomy"}
              </div>
              <div className="badge badge-primary">
                {category.children?.length ?? 0} subcategories
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
