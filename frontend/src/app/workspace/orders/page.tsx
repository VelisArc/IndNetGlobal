"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import type { PurchaseOrder } from "@/lib/types";

export default function OrdersPage() {
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);

  useEffect(() => {
    apiFetch<PurchaseOrder[]>("/api/v1/procurement/orders").then((result) => {
      if (result) setOrders(result);
    });
  }, []);

  return (
    <div className="animate-fade-in">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 32, gap: 16, flexWrap: "wrap" }}>
        <div>
          <h1 style={{ fontSize: 28, fontWeight: 700 }}>Purchase Orders</h1>
          <p style={{ color: "var(--text-muted)", marginTop: 4 }}>
            Track procurement orders, supplier commitments, and delivery schedules.
          </p>
        </div>
        <button className="btn-primary">New Order</button>
      </div>
      <div className="table-container">
        <table>
          <thead>
            <tr>
              <th>PO Number</th>
              <th>Supplier</th>
              <th>Amount</th>
              <th>Delivery</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((order) => (
              <tr key={order.id}>
                <td>{order.po_number}</td>
                <td>{order.supplier_organization?.name || "-"}</td>
                <td>${Number(order.total_amount).toLocaleString()} {order.currency}</td>
                <td>{order.expected_delivery}</td>
                <td>{order.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
