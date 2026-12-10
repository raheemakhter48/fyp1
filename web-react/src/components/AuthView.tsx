import { useState, type FormEvent } from "react";
import { ShieldCheck } from "lucide-react";
import { saveStoredTokens, wellbeingApi, type StoredTokens } from "../api/client";

interface AuthViewProps {
  onAuthenticated: (tokens: StoredTokens) => void;
}

export function AuthView({ onAuthenticated }: AuthViewProps) {
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const tokens = await wellbeingApi.login(username.trim(), password);
      if (!tokens.user?.is_staff) {
        saveStoredTokens(null);
        setError("Access denied: Web portal is restricted to Admin accounts only.");
        return;
      }
      onAuthenticated(tokens);
    } catch (err: unknown) {
      const axiosErr = err as {
        response?: { data?: Record<string, string | string[]> };
      };
      if (!axiosErr?.response) {
        setError(
          "Cannot reach backend at http://127.0.0.1:8000. Start backend-drf server first."
        );
      } else {
        const data = axiosErr.response.data;
        if (typeof data?.detail === "string") {
          setError(data.detail);
        } else {
          setError("Invalid Admin credentials. Please check username and password.");
        }
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20 }}>
          <div className="brand-icon">
            <ShieldCheck size={22} />
          </div>
          <div>
            <h2 style={{ margin: 0, fontSize: "1.25rem" }}>MindBalance Admin</h2>
            <span style={{ color: "#64748b", fontSize: "0.84rem" }}>
              Supervisor &amp; User App Tracking Portal
            </span>
          </div>
        </div>

        {error && <div className="error-banner">{error}</div>}

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div className="field">
            <label>Admin Username or Email</label>
            <input
              className="input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="admin"
              required
            />
          </div>

          <div className="field">
            <label>Password</label>
            <input
              className="input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
            />
          </div>

          <button className="btn btn-primary" type="submit" disabled={loading}>
            {loading ? "Signing in..." : "Sign In as Admin"}
          </button>
        </form>

        <div
          style={{
            marginTop: 16,
            paddingTop: 14,
            borderTop: "1px solid #e2e8f0",
            fontSize: "0.8rem",
            color: "#64748b",
            textAlign: "center",
          }}
        >
          Users log in via the Mobile App. Web access is Admin-only.
        </div>
      </div>
    </div>
  );
}
