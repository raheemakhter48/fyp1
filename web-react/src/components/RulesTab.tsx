import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, RefreshCw, ShieldAlert } from "lucide-react";
import { wellbeingApi } from "../api/client";
import type { RuleEvaluation } from "../types/wellbeing";

export function RulesTab() {
  const [rules, setRules] = useState<RuleEvaluation[]>([]);
  const [loading, setLoading] = useState(true);

  const loadRules = async () => {
    setLoading(true);
    try {
      const data = await wellbeingApi.getRuleEvaluations();
      setRules(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadRules();
  }, []);

  const violatedCount = rules.filter((r) => r.status === "violated").length;
  const warningCount = rules.filter((r) => r.status === "warning").length;

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Active Rules & App Tracking</h1>
          <p className="muted">
            Rules assigned by your supervisor or global policy, tracked live against today&apos;s app usage.
          </p>
        </div>
        <button type="button" className="btn btn-secondary" onClick={() => void loadRules()}>
          <RefreshCw size={15} />
          <span>Refresh Tracking</span>
        </button>
      </div>

      <div className="kpi-grid">
        <div className="card">
          <div className="kpi-label">Active Rules</div>
          <div className="kpi-value">{rules.length}</div>
          <div className="kpi-sub">Global & personal limits</div>
        </div>
        <div className="card">
          <div className="kpi-label">Compliant</div>
          <div className="kpi-value" style={{ color: "#10b981" }}>
            {rules.filter((r) => r.status === "compliant").length}
          </div>
          <div className="kpi-sub">Within allowed thresholds</div>
        </div>
        <div className="card">
          <div className="kpi-label">Approaching Limit</div>
          <div className="kpi-value" style={{ color: "#f59e0b" }}>
            {warningCount}
          </div>
          <div className="kpi-sub">80%+ of allowed time</div>
        </div>
        <div className="card">
          <div className="kpi-label">Violations Today</div>
          <div className="kpi-value" style={{ color: "#ef4444" }}>
            {violatedCount}
          </div>
          <div className="kpi-sub">Exceeded assigned rule</div>
        </div>
      </div>

      <div className="card">
        <h3>Rule Compliance Breakdown</h3>
        {loading ? (
          <p className="muted">Loading active rules...</p>
        ) : rules.length === 0 ? (
          <p className="muted">No active tracking rules assigned to your account.</p>
        ) : (
          <div style={{ display: "grid", gap: "12px", marginTop: "12px" }}>
            {rules.map((rule) => {
              const badgeColor =
                rule.status === "violated"
                  ? "#fee2e2"
                  : rule.status === "warning"
                    ? "#fef3c7"
                    : "#d1fae5";
              const textColor =
                rule.status === "violated"
                  ? "#991b1b"
                  : rule.status === "warning"
                    ? "#92400e"
                    : "#065f46";

              return (
                <div
                  key={rule.id}
                  style={{
                    border: "1px solid #e2e8f0",
                    borderLeft: `4px solid ${textColor}`,
                    borderRadius: "10px",
                    padding: "14px 16px",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "12px",
                    flexWrap: "wrap",
                  }}
                >
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 700 }}>
                      {rule.status === "violated" ? (
                        <ShieldAlert size={16} color="#dc2626" />
                      ) : rule.status === "warning" ? (
                        <AlertTriangle size={16} color="#d97706" />
                      ) : (
                        <CheckCircle2 size={16} color="#059669" />
                      )}
                      <span>{rule.title}</span>
                      <span
                        style={{
                          fontSize: "11px",
                          padding: "2px 8px",
                          borderRadius: "999px",
                          background: "#f1f5f9",
                          color: "#475569",
                          fontWeight: 600,
                        }}
                      >
                        {rule.scope === "global" ? "Global Rule" : "Assigned to You"}
                      </span>
                    </div>
                    <div className="muted" style={{ fontSize: "13px", marginTop: "4px" }}>
                      Target:{" "}
                      <strong>
                        {rule.package_name || rule.category_name || "Total Daily Screen Time"}
                      </strong>{" "}
                      • Enforcement: <strong style={{ textTransform: "uppercase" }}>{rule.enforcement}</strong>
                    </div>
                  </div>

                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontWeight: 700, fontSize: "15px" }}>
                      {rule.actual_minutes}m / {rule.max_minutes}m
                    </div>
                    <span
                      style={{
                        display: "inline-block",
                        marginTop: "4px",
                        fontSize: "11px",
                        fontWeight: 700,
                        padding: "3px 10px",
                        borderRadius: "999px",
                        backgroundColor: badgeColor,
                        color: textColor,
                        textTransform: "uppercase",
                      }}
                    >
                      {rule.status === "violated"
                        ? `Violated (+${rule.exceeded_by_minutes}m)`
                        : rule.status}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
