"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError, DEMO_TOKEN_KEY, postJson } from "@/lib/api";

type RegisterResponse = {
  token: string;
  name: string;
  email: string;
  organization: {
    id: string;
    name: string;
    type: string;
  };
};

export default function RegisterPage() {
  const router = useRouter();
  const [form, setForm] = useState({
    name: "Demo Buyer",
    email: "new-buyer@example.com",
    password: "password123",
    orgName: "Demo Buyer Labs",
    orgType: "Buyer",
  });
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleRegister() {
    try {
      setLoading(true);
      setMessage(null);
      const result = await postJson<RegisterResponse, typeof form>("/api/v1/auth/register", form);
      localStorage.setItem(DEMO_TOKEN_KEY, result.token);
      setMessage(`Organization ${result.organization.name} created. Redirecting to workspace...`);
      router.push("/workspace");
    } catch (error) {
      if (error instanceof ApiError) {
        setMessage(error.message);
      } else {
        setMessage("Registration failed. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24 }}>
      <div className="card" style={{ width: "min(100%, 540px)", boxShadow: "var(--shadow-soft)" }}>
        <h1 style={{ fontSize: 30, fontWeight: 700, marginBottom: 8 }}>Create organization</h1>
        <p style={{ color: "var(--text-secondary)", marginBottom: 22 }}>
          Start a buyer, supplier, or manufacturer workspace and test the local flows.
        </p>
        <div
          style={{ display: "grid", gap: 14 }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              void handleRegister();
            }
          }}
        >
          {[
            ["Your name", "name"],
            ["Email", "email"],
            ["Password", "password"],
            ["Organization", "orgName"],
            ["Organization type", "orgType"],
          ].map(([label, key]) => (
            <div key={key}>
              <label style={{ display: "block", marginBottom: 6, fontSize: 13 }}>{label}</label>
              <input
                className="input"
                type={key === "password" ? "password" : "text"}
                value={form[key as keyof typeof form]}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    [key]: event.target.value,
                  }))
                }
              />
            </div>
          ))}
          <button className="btn-primary" onClick={handleRegister} disabled={loading}>
            {loading ? "Creating..." : "Create Account"}
          </button>
          {message && (
            <div className={`badge ${message.toLowerCase().includes("created") ? "badge-success" : "badge-danger"}`}>
              {message}
            </div>
          )}
          <div style={{ color: "var(--text-muted)", fontSize: 13 }}>
            Already have access?{" "}
            <Link href="/auth/login" style={{ color: "var(--accent-cyan)" }}>
              Sign in
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
