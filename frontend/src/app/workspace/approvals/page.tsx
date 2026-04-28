"use client";

const pending = [
  { type: "Purchase Order", title: "PO-2026-002 | Battery Cells", amount: "$76,000", requester: "Priya Sharma", priority: "High", date: "2026-04-27" },
  { type: "RFQ", title: "Camera Module Sourcing", amount: "-", requester: "Neha Singh", priority: "Medium", date: "2026-04-26" },
  { type: "BOM Change", title: "Add backup charger supplier", amount: "-", requester: "Rajesh Kumar", priority: "Low", date: "2026-04-25" },
];

export default function ApprovalsPage() {
  return (
    <div className="animate-fade-in">
      <div style={{ marginBottom: 32 }}>
        <h1 style={{ fontSize: 28, fontWeight: 700 }}>Approvals</h1>
        <p style={{ color: "var(--text-muted)", marginTop: 4 }}>
          Review purchase orders, RFQs, sourcing changes, and controlled workflow actions.
        </p>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
          gap: 16,
          marginBottom: 32,
        }}
      >
        <div className="metric-card"><div style={{ fontSize: 12, color: "var(--text-muted)" }}>Pending</div><div className="metric-value">3</div></div>
        <div className="metric-card"><div style={{ fontSize: 12, color: "var(--text-muted)" }}>Approved Today</div><div className="metric-value">5</div></div>
        <div className="metric-card"><div style={{ fontSize: 12, color: "var(--text-muted)" }}>Rejected</div><div className="metric-value">1</div></div>
      </div>

      <div style={{ display: "grid", gap: 12 }}>
        {pending.map((item) => (
          <div key={item.title} className="card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
            <div>
              <div style={{ fontSize: 15, fontWeight: 600 }}>{item.title}</div>
              <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>
                {item.type} | By {item.requester} | {item.date}
              </div>
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              {item.amount !== "-" && <span style={{ fontSize: 14, fontWeight: 600 }}>{item.amount}</span>}
              <span className={`badge ${item.priority === "High" ? "badge-danger" : item.priority === "Medium" ? "badge-warning" : "badge-info"}`}>
                {item.priority}
              </span>
              <button className="btn-primary" style={{ padding: "6px 16px", fontSize: 13 }}>Approve</button>
              <button className="btn-secondary" style={{ padding: "6px 16px", fontSize: 13 }}>Reject</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
