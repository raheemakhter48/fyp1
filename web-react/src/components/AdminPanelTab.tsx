import { useEffect, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Users,
} from "lucide-react";
import { wellbeingApi } from "../api/client";
import type {
  AdminOverviewResponse,
  AdminUserDetailResponse,
  AppCategory,
  AppRule,
  RuleEnforcement,
  RuleType,
} from "../types/wellbeing";

export function AdminPanelTab() {
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [categories, setCategories] = useState<AppCategory[]>([]);
  const [selectedUser, setSelectedUser] = useState<AdminUserDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Rule Builder State
  const [targetUserId, setTargetUserId] = useState<string>("");
  const [title, setTitle] = useState("");
  const [ruleType, setRuleType] = useState<RuleType>("app_limit");
  const [packageName, setPackageName] = useState("");
  const [categoryId, setCategoryId] = useState<string>("");
  const [maxMinutes, setMaxMinutes] = useState(30);
  const [enforcement, setEnforcement] = useState<RuleEnforcement>("warn");
  const [saving, setSaving] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [ov, cats] = await Promise.all([
        wellbeingApi.getAdminUsersOverview(),
        wellbeingApi.getCategories(),
      ]);
      setOverview(ov);
      setCategories(cats);
    } catch {
      setError("Failed to load Supervisor Overview. Ensure you are signed in as an Admin.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const handleCreateRule = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      await wellbeingApi.createRule({
        user: targetUserId ? Number(targetUserId) : null,
        title: title.trim(),
        rule_type: ruleType,
        package_name:
          ruleType === "app_limit" || ruleType === "block_app" ? packageName.trim() : "",
        app_category:
          ruleType === "category_limit" && categoryId ? Number(categoryId) : null,
        max_minutes: ruleType === "block_app" ? 0 : maxMinutes,
        enforcement,
        is_active: true,
      });
      setTitle("");
      setPackageName("");
      await loadAll();
    } finally {
      setSaving(false);
    }
  };

  const handleToggleRule = async (rule: AppRule) => {
    await wellbeingApi.updateRule(rule.id, { is_active: !rule.is_active });
    await loadAll();
  };

  const handleDeleteRule = async (ruleId: number) => {
    await wellbeingApi.deleteRule(ruleId);
    await loadAll();
  };

  const inspectUser = async (userId: number) => {
    const details = await wellbeingApi.getAdminUserDetails(userId, "7d");
    setSelectedUser(details);
  };

  if (loading && !overview) {
    return (
      <div className="page">
        <p className="muted">Loading Supervisor Analytics & Rules Console...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="page">
        <div className="card" style={{ borderColor: "#fecaca", background: "#fef2f2" }}>
          <strong style={{ color: "#991b1b" }}>{error}</strong>
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Supervisor Console — Users & Rules Tracking</h1>
          <p className="muted">
            Monitor every user&apos;s app usage stats, set global or per-user limits, and track rule violations.
          </p>
        </div>
        <button type="button" className="btn btn-secondary" onClick={() => void loadAll()}>
          <RefreshCw size={15} />
          <span>Sync All Users</span>
        </button>
      </div>

      {/* KPIs */}
      {overview && (
        <div className="kpi-grid">
          <div className="card">
            <div className="kpi-label">Tracked Users</div>
            <div className="kpi-value">{overview.summary.total_users}</div>
            <div className="kpi-sub">Active registered accounts</div>
          </div>
          <div className="card">
            <div className="kpi-label">Active Rules</div>
            <div className="kpi-value">{overview.summary.active_rules_count}</div>
            <div className="kpi-sub">Global & user-specific</div>
          </div>
          <div className="card">
            <div className="kpi-label">Violations Today</div>
            <div className="kpi-value" style={{ color: "#ef4444" }}>
              {overview.summary.total_violations_today}
            </div>
            <div className="kpi-sub">Users exceeding limits</div>
          </div>
          <div className="card">
            <div className="kpi-label">Reporting Date</div>
            <div className="kpi-value" style={{ fontSize: "20px" }}>
              {overview.date}
            </div>
            <div className="kpi-sub">Live database sync</div>
          </div>
        </div>
      )}

      {/* Rule Builder */}
      <div className="card">
        <h3 style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <Plus size={18} />
          <span>Create Tracking / Restriction Rule</span>
        </h3>
        <form
          onSubmit={handleCreateRule}
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
            gap: "12px",
            marginTop: "12px",
          }}
        >
          <div>
            <label className="field-label">Target User</label>
            <select
              className="input"
              value={targetUserId}
              onChange={(e) => setTargetUserId(e.target.value)}
            >
              <option value="">All Users (Global Rule)</option>
              {overview?.users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.username} ({u.first_name || u.email})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="field-label">Rule Title</label>
            <input
              className="input"
              required
              placeholder="e.g. Limit Instagram to 30m"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div>
            <label className="field-label">Rule Type</label>
            <select
              className="input"
              value={ruleType}
              onChange={(e) => setRuleType(e.target.value as RuleType)}
            >
              <option value="app_limit">Specific App Limit</option>
              <option value="category_limit">Category Limit</option>
              <option value="daily_limit">Daily Total Screen Limit</option>
              <option value="block_app">Block App Completely</option>
            </select>
          </div>

          {(ruleType === "app_limit" || ruleType === "block_app") && (
            <div>
              <label className="field-label">App Package / Name</label>
              <input
                className="input"
                required
                placeholder="e.g. com.instagram.android"
                value={packageName}
                onChange={(e) => setPackageName(e.target.value)}
              />
            </div>
          )}

          {ruleType === "category_limit" && (
            <div>
              <label className="field-label">App Category</label>
              <select
                className="input"
                required
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
              >
                <option value="">Select category...</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {ruleType !== "block_app" && (
            <div>
              <label className="field-label">Max Minutes / Day</label>
              <input
                type="number"
                className="input"
                min={1}
                max={1440}
                value={maxMinutes}
                onChange={(e) => setMaxMinutes(Number(e.target.value))}
              />
            </div>
          )}

          <div>
            <label className="field-label">Enforcement</label>
            <select
              className="input"
              value={enforcement}
              onChange={(e) => setEnforcement(e.target.value as RuleEnforcement)}
            >
              <option value="warn">Warn User</option>
              <option value="block">Block / Restrict</option>
              <option value="track">Track Silently</option>
            </select>
          </div>

          <div style={{ display: "flex", alignItems: "flex-end" }}>
            <button type="submit" className="btn btn-primary" disabled={saving} style={{ width: "100%" }}>
              {saving ? "Saving..." : "Save Rule"}
            </button>
          </div>
        </form>
      </div>

      {/* All Users Stats Table */}
      <div className="card">
        <h3 style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <Users size={18} />
          <span>All Users — App Usage & Compliance Overview</span>
        </h3>
        <div style={{ overflowX: "auto", marginTop: "12px" }}>
          <table className="data-table" style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ textAlign: "left", borderBottom: "1px solid #e2e8f0", fontSize: "12px", color: "#64748b" }}>
                <th style={{ padding: "10px 8px" }}>User</th>
                <th style={{ padding: "10px 8px" }}>Today Screen Time</th>
                <th style={{ padding: "10px 8px" }}>Unlocks</th>
                <th style={{ padding: "10px 8px" }}>7d Avg / Day</th>
                <th style={{ padding: "10px 8px" }}>Productive %</th>
                <th style={{ padding: "10px 8px" }}>Top Apps (7d)</th>
                <th style={{ padding: "10px 8px" }}>Rule Status</th>
                <th style={{ padding: "10px 8px" }}>Inspect</th>
              </tr>
            </thead>
            <tbody>
              {overview?.users.map((u) => (
                <tr key={u.id} style={{ borderBottom: "1px solid #f1f5f9", fontSize: "13px" }}>
                  <td style={{ padding: "10px 8px" }}>
                    <strong>{u.username}</strong>
                    <div className="muted" style={{ fontSize: "11px" }}>
                      {u.email || "No email"}
                    </div>
                  </td>
                  <td style={{ padding: "10px 8px" }}>
                    <strong>{u.today_minutes}m</strong>{" "}
                    <span className="muted">/ {u.daily_limit_mins}m</span>
                  </td>
                  <td style={{ padding: "10px 8px" }}>{u.today_unlocks}</td>
                  <td style={{ padding: "10px 8px" }}>{u.week_avg_minutes}m</td>
                  <td style={{ padding: "10px 8px" }}>{u.productive_ratio_pct}%</td>
                  <td style={{ padding: "10px 8px" }}>
                    {u.top_apps.length === 0 ? (
                      <span className="muted">No usage synced</span>
                    ) : (
                      <div style={{ display: "flex", flexWrap: "wrap", gap: "4px" }}>
                        {u.top_apps.slice(0, 3).map((app) => (
                          <span
                            key={app.package_name}
                            style={{
                              fontSize: "11px",
                              padding: "2px 6px",
                              borderRadius: "6px",
                              background: app.is_productive ? "#ecfdf5" : "#fef2f2",
                              color: app.is_productive ? "#065f46" : "#991b1b",
                            }}
                          >
                            {app.app_name} ({app.minutes}m)
                          </span>
                        ))}
                      </div>
                    )}
                  </td>
                  <td style={{ padding: "10px 8px" }}>
                    {u.violations_count > 0 ? (
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "4px",
                          background: "#fee2e2",
                          color: "#991b1b",
                          padding: "3px 8px",
                          borderRadius: "999px",
                          fontSize: "11px",
                          fontWeight: 700,
                        }}
                      >
                        <ShieldAlert size={12} /> {u.violations_count} Violated
                      </span>
                    ) : (
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "4px",
                          background: "#d1fae5",
                          color: "#065f46",
                          padding: "3px 8px",
                          borderRadius: "999px",
                          fontSize: "11px",
                          fontWeight: 700,
                        }}
                      >
                        <CheckCircle2 size={12} /> Compliant
                      </span>
                    )}
                  </td>
                  <td style={{ padding: "10px 8px" }}>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ padding: "4px 10px", fontSize: "12px" }}
                      onClick={() => void inspectUser(u.id)}
                    >
                      <Eye size={13} />
                      <span>Details</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Selected User Drilldown */}
      {selectedUser && (
        <div className="card" style={{ border: "1px solid #bfdbfe", background: "#f8fafc" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h3>
              User Drilldown: {selectedUser.user.username} ({selectedUser.user.email})
            </h3>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setSelectedUser(null)}
            >
              Close
            </button>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px", marginTop: "12px" }}>
            <div>
              <h4 style={{ marginBottom: "8px" }}>Top Apps (Last 7 Days)</h4>
              {selectedUser.analytics.top_apps.length === 0 ? (
                <p className="muted">No app usage logged for this user.</p>
              ) : (
                <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: "6px" }}>
                  {selectedUser.analytics.top_apps.map((a) => (
                    <li
                      key={a.package_name}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        background: "#fff",
                        padding: "8px 10px",
                        borderRadius: "8px",
                        border: "1px solid #e2e8f0",
                        fontSize: "13px",
                      }}
                    >
                      <span>
                        <strong>{a.app_name}</strong>{" "}
                        <span className="muted">({a.category})</span>
                      </span>
                      <span>
                        {a.total_minutes}m • {a.unlock_count} unlocks
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h4 style={{ marginBottom: "8px" }}>Rule Compliance Today</h4>
              {selectedUser.rule_evaluations.length === 0 ? (
                <p className="muted">No active rules for this user.</p>
              ) : (
                <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: "6px" }}>
                  {selectedUser.rule_evaluations.map((r) => (
                    <li
                      key={r.id}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        background: "#fff",
                        padding: "8px 10px",
                        borderRadius: "8px",
                        border: "1px solid #e2e8f0",
                        fontSize: "13px",
                      }}
                    >
                      <span>
                        {r.status === "violated" ? (
                          <AlertTriangle size={13} color="#dc2626" style={{ marginRight: 4 }} />
                        ) : null}
                        <strong>{r.title}</strong>
                      </span>
                      <span
                        style={{
                          fontWeight: 700,
                          color: r.status === "violated" ? "#dc2626" : "#059669",
                        }}
                      >
                        {r.actual_minutes}m / {r.max_minutes}m ({r.status})
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Active Rules Registry */}
      <div className="card">
        <h3>Configured Rules Registry</h3>
        {!overview || overview.rules.length === 0 ? (
          <p className="muted">No rules configured yet. Use the form above to add one.</p>
        ) : (
          <div style={{ display: "grid", gap: "8px", marginTop: "10px" }}>
            {overview.rules.map((r) => (
              <div
                key={r.id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "10px 12px",
                  border: "1px solid #e2e8f0",
                  borderRadius: "8px",
                  opacity: r.is_active ? 1 : 0.6,
                }}
              >
                <div>
                  <strong>{r.title}</strong>{" "}
                  <span className="muted" style={{ fontSize: "12px" }}>
                    • Scope: <strong>{r.username}</strong> • Type: {r.rule_type} •{" "}
                    {r.rule_type === "block_app" ? "Blocked (0m)" : `Max ${r.max_minutes}m`} •{" "}
                    Enforcement: {r.enforcement.toUpperCase()}
                  </span>
                </div>
                <div style={{ display: "flex", gap: "8px" }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ padding: "4px 10px", fontSize: "12px" }}
                    onClick={() => void handleToggleRule(r)}
                  >
                    {r.is_active ? "Pause" : "Enable"}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ padding: "4px 8px", color: "#dc2626" }}
                    onClick={() => void handleDeleteRule(r.id)}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
