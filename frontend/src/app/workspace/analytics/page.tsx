"use client";
export default function AnalyticsPage() {
  const charts = [
    { title: "Procurement Spend", value: "$284,500", change: "+12.5%", data: [30, 45, 55, 40, 65, 80, 72, 90, 85, 95, 88, 100] },
    { title: "RFQ Response Rate", value: "87%", change: "+3.2%", data: [70, 72, 68, 75, 80, 78, 82, 85, 83, 87, 86, 87] },
    { title: "Supplier Lead Time (avg)", value: "14.2 days", change: "-2.1 days", data: [20, 19, 18, 17, 16, 16, 15, 15, 14, 14, 14, 14] },
    { title: "Cost Savings", value: "$42,300", change: "+18%", data: [10, 15, 20, 22, 25, 28, 30, 33, 36, 38, 40, 42] },
  ];

  return (
    <div className="animate-fade-in">
      <div style={{ marginBottom: 32 }}>
        <h1 style={{ fontSize: 28, fontWeight: 700 }}>Analytics & Insights</h1>
        <p style={{ color: "var(--text-muted)", marginTop: 4 }}>Track procurement performance, spend, and supplier metrics</p>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 20, marginBottom: 32 }}>
        {charts.map((c, i) => (
          <div key={i} className="card">
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 20 }}>
              <div>
                <div style={{ fontSize: 13, color: "var(--text-muted)" }}>{c.title}</div>
                <div style={{ fontSize: 28, fontWeight: 700, marginTop: 4 }}>{c.value}</div>
              </div>
              <span className="badge badge-success">{c.change}</span>
            </div>
            {/* Mini bar chart */}
            <div style={{ display: "flex", alignItems: "end", gap: 4, height: 60 }}>
              {c.data.map((v, j) => (
                <div key={j} style={{ flex: 1, height: `${v}%`, background: `linear-gradient(to top, var(--accent-primary), var(--accent-secondary))`, borderRadius: 4, opacity: 0.6 + (j / c.data.length) * 0.4, transition: "height 0.3s ease" }} />
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="card">
        <h3 style={{ fontSize: 18, fontWeight: 600, marginBottom: 20 }}>🤖 AI Insights</h3>
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {[
            { icon: "💡", text: "PrimeSource Industries offers 7% lower prices on battery cells compared to market average.", type: "badge-info" },
            { icon: "⚠️", text: "Lead time for chipsets has increased by 5 days. Consider alternate suppliers.", type: "badge-warning" },
            { icon: "✅", text: "Your procurement efficiency is 15% above industry benchmark.", type: "badge-success" },
            { icon: "📊", text: "Consolidating PCB orders could save $8,400 in Q3.", type: "badge-primary" },
          ].map((insight, i) => (
            <div key={i} style={{ display: "flex", gap: 12, alignItems: "center", padding: "12px 16px", background: "var(--bg-secondary)", borderRadius: 10 }}>
              <span style={{ fontSize: 20 }}>{insight.icon}</span>
              <span style={{ fontSize: 14, color: "var(--text-secondary)", flex: 1 }}>{insight.text}</span>
              <span className={`badge ${insight.type}`}>AI</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
