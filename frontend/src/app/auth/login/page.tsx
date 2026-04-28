"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError, DEMO_TOKEN_KEY, postJson } from "@/lib/api";

type LoginResponse = {
  token: string;
  name: string;
  email: string;
};

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("admin@techvision.com");
  const [password, setPassword] = useState("password123");
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleLogin() {
    try {
      setLoading(true);
      setMessage(null);
      const result = await postJson<LoginResponse, { email: string; password: string }>("/api/v1/auth/login", {
        email,
        password,
      });

      localStorage.setItem(DEMO_TOKEN_KEY, result.token);
      setMessage(`Welcome back, ${result.name}. Redirecting to workspace...`);
      router.push("/workspace");
    } catch (error) {
      if (error instanceof ApiError) {
        setMessage(error.message);
      } else {
        setMessage("Login failed. Please verify the backend is running.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24 }}>
      <div className="card" style={{ width: "min(100%, 460px)", boxShadow: "var(--shadow-soft)" }}>
        <h1 style={{ fontSize: 30, fontWeight: 700, marginBottom: 8 }}>Sign in</h1>
        <p style={{ color: "var(--text-secondary)", marginBottom: 22 }}>
          Demo credentials are pre-filled so you can test the local workspace quickly.
        </p>
        <div
          style={{ display: "grid", gap: 14 }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              void handleLogin();
            }
          }}
        >
          <div>
            <label style={{ display: "block", marginBottom: 6, fontSize: 13 }}>Email</label>
            <input className="input" value={email} onChange={(event) => setEmail(event.target.value)} />
          </div>
          <div>
            <label style={{ display: "block", marginBottom: 6, fontSize: 13 }}>Password</label>
            <input className="input" type="password" value={password} onChange={(event) => setPassword(event.target.value)} />
          </div>
          <button className="btn-primary" onClick={handleLogin} disabled={loading}>
            {loading ? "Signing in..." : "Sign In"}
          </button>
          {message && (
            <div className={`badge ${message.toLowerCase().includes("welcome") ? "badge-success" : "badge-danger"}`}>
              {message}
            </div>
          )}
          <div style={{ color: "var(--text-muted)", fontSize: 13 }}>
            Need a new organization?{" "}
            <Link href="/auth/register" style={{ color: "var(--accent-cyan)" }}>
              Register here
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
