import { apiFetch } from "@/lib/api";
import type { GeoListing } from "@/lib/types";

export const dynamic = "force-dynamic";

function formatCurrency(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);
}

export default async function GeoPage() {
  const listings = (await apiFetch<GeoListing[]>("/api/v1/geo")) ?? [];
  const totalArea = listings.reduce((sum, listing) => sum + (listing.area_sqft || 0), 0);
  const verifiedCount = listings.filter((listing) => listing.is_verified).length;

  return (
    <div style={{ maxWidth: 1280, margin: "0 auto", padding: "40px 24px 64px" }}>
      <div style={{ marginBottom: 28 }}>
        <h1 style={{ fontSize: 34, fontWeight: 700, marginBottom: 10 }}>
          Geo Commerce
        </h1>
        <p style={{ color: "var(--text-secondary)", maxWidth: 760, lineHeight: 1.7 }}>
          Industrial land, warehouse, and regional expansion opportunities with
          state-district-city metadata, verification status, and direct contact workflows.
        </p>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
          gap: 16,
          marginBottom: 24,
        }}
      >
        <div className="metric-card">
          <div style={{ fontSize: 12, color: "var(--text-muted)" }}>Listings</div>
          <div className="metric-value">{listings.length}</div>
        </div>
        <div className="metric-card">
          <div style={{ fontSize: 12, color: "var(--text-muted)" }}>Verified</div>
          <div className="metric-value">{verifiedCount}</div>
        </div>
        <div className="metric-card">
          <div style={{ fontSize: 12, color: "var(--text-muted)" }}>Coverage Area</div>
          <div className="metric-value">{Math.round(totalArea / 1000)}k sqft</div>
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
          gap: 18,
        }}
      >
        {listings.map((listing) => (
          <div key={listing.id} className="card">
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12, marginBottom: 12 }}>
              <div className="badge badge-info">{listing.listing_type}</div>
              <div className={`badge ${listing.is_verified ? "badge-success" : "badge-warning"}`}>
                {listing.is_verified ? "Verified" : "Pending review"}
              </div>
            </div>
            <h2 style={{ fontSize: 20, fontWeight: 600, marginBottom: 8 }}>{listing.title}</h2>
            <p style={{ color: "var(--text-secondary)", marginBottom: 14 }}>
              {listing.city}, {listing.district}, {listing.state}, {listing.country}
            </p>
            <div style={{ display: "grid", gap: 8, color: "var(--text-secondary)", fontSize: 14 }}>
              <div>Area: {listing.area_sqft.toLocaleString()} sqft</div>
              <div>Usage: {listing.usage_type}</div>
              <div>Zoning: {listing.zoning || "General"}</div>
              <div>Price: {formatCurrency(listing.price)}</div>
              <div>PIN: {listing.pin_code}</div>
            </div>
            <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
              <button className="btn-primary" style={{ flex: 1, justifyContent: "center" }}>
                Contact Lead
              </button>
              <button className="btn-secondary" style={{ flex: 1 }}>
                View Parcel
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
