import {
  BarChart,
  Bar,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Activity, Clock, Download, Flame, Lightbulb, Smartphone, Target } from "lucide-react";
import type { AnalyticsSummaryResponse } from "../types/wellbeing";

interface OverviewTabProps {
  analytics: AnalyticsSummaryResponse | null;
  range: "7d" | "14d" | "30d";
  onRangeChange: (r: "7d" | "14d" | "30d") => void;
  loading: boolean;
}

export function OverviewTab({
  analytics,
  range,
  onRangeChange,
  loading,
}: OverviewTabProps) {
  if (loading && !analytics) {
    return <div className="card">Loading analytics summary...</div>;
  }

  if (!analytics) {
    return <div className="card">No analytics available yet.</div>;
  }

  const { summary_stats, daily_trend, category_breakdown, goal_comparisons, recommendations } =
    analytics;

  const exportCsvReport = () => {
    const headers = [
      "Date",
      "Total Minutes",
      "Productive Minutes",
      "Distracting Minutes",
      "Unlocks",
      "Daily Limit (min)",
    ];
    const rows = daily_trend.map((d) => [
      d.date,
      d.total_minutes,
      d.productive_minutes,
      d.distracting_minutes,
      d.unlock_count,
      d.limit_minutes,
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `mindbalance-report-${analytics.range}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Digital Well-Being Overview</h1>
          <p>
            Insights from {analytics.start_date} to {analytics.end_date}
          </p>
        </div>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={exportCsvReport}>
            <Download size={15} /> Export CSV
          </button>
          <div className="pill-group">
            {(["7d", "14d", "30d"] as const).map((r) => (
              <button
                key={r}
                type="button"
                className={`pill-btn ${range === r ? "active" : ""}`}
                onClick={() => onRangeChange(r)}
              >
                {r === "7d" ? "7 Days" : r === "14d" ? "14 Days" : "30 Days"}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="kpi-grid">
        <div className="card kpi-card">
          <div className="kpi-top">
            <span>Avg Daily Screen Time</span>
            <Clock size={18} color="#4f46e5" />
          </div>
          <div className="kpi-value">{summary_stats.avg_daily_minutes}m</div>
          <div className="kpi-hint">
            Target limit: {summary_stats.daily_limit_mins}m / day
          </div>
        </div>

        <div className="card kpi-card">
          <div className="kpi-top">
            <span>Avg Daily Unlocks</span>
            <Smartphone size={18} color="#f59e0b" />
          </div>
          <div className="kpi-value">{summary_stats.avg_daily_unlocks}</div>
          <div className="kpi-hint">{summary_stats.total_unlocks} total pickups</div>
        </div>

        <div className="card kpi-card">
          <div className="kpi-top">
            <span>Productive Ratio</span>
            <Activity size={18} color="#10b981" />
          </div>
          <div className="kpi-value">{summary_stats.productive_ratio_pct}%</div>
          <div className="kpi-hint">Study & utility apps share</div>
        </div>

        <div className="card kpi-card">
          <div className="kpi-top">
            <span>Current Balance Streak</span>
            <Flame size={18} color="#ef4444" />
          </div>
          <div className="kpi-value">{summary_stats.current_streak} days</div>
          <div className="kpi-hint">Consecutive days under limit</div>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <h3 className="card-title">Daily Screen Time Trend (Productive vs Distracting)</h3>
          <div style={{ width: "100%", height: 290 }}>
            <ResponsiveContainer>
              <BarChart data={daily_trend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tickFormatter={(d: string) => d.slice(5)} fontSize={12} />
                <YAxis unit="m" fontSize={12} />
                <Tooltip />
                <Legend />
                <Bar
                  dataKey="productive_minutes"
                  name="Productive (min)"
                  stackId="a"
                  fill="#10b981"
                  radius={[0, 0, 0, 0]}
                />
                <Bar
                  dataKey="distracting_minutes"
                  name="Distracting (min)"
                  stackId="a"
                  fill="#ef4444"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card">
          <h3 className="card-title">Screen Time by Category</h3>
          {category_breakdown.length === 0 ? (
            <p style={{ color: "#64748b" }}>No category data logged in this window.</p>
          ) : (
            <div style={{ width: "100%", height: 290 }}>
              <ResponsiveContainer>
                <PieChart>
                  <Pie
                    data={category_breakdown}
                    dataKey="total_minutes"
                    nameKey="name"
                    innerRadius={62}
                    outerRadius={100}
                    paddingAngle={3}
                  >
                    {category_breakdown.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v: number) => `${v} mins`} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <h3 className="card-title">Daily Unlocks vs Screen Limit</h3>
          <div style={{ width: "100%", height: 250 }}>
            <ResponsiveContainer>
              <LineChart data={daily_trend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tickFormatter={(d: string) => d.slice(5)} fontSize={12} />
                <YAxis fontSize={12} />
                <Tooltip />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="total_minutes"
                  name="Total Usage (min)"
                  stroke="#4f46e5"
                  strokeWidth={2.5}
                />
                <Line
                  type="monotone"
                  dataKey="limit_minutes"
                  name="Daily Limit (min)"
                  stroke="#94a3b8"
                  strokeDasharray="5 5"
                />
                <Line
                  type="monotone"
                  dataKey="unlock_count"
                  name="Unlocks"
                  stroke="#f59e0b"
                  strokeWidth={2}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card">
          <h3 className="card-title">
            <Target size={18} color="#4f46e5" /> Goal Progress Snapshot
          </h3>
          {goal_comparisons.length === 0 ? (
            <p style={{ color: "#64748b" }}>
              No active goals yet. Create a goal in the Goals tab to track your limits.
            </p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {goal_comparisons.map((g) => {
                const barColor =
                  g.status === "exceeded"
                    ? "#ef4444"
                    : g.status === "warning"
                      ? "#f59e0b"
                      : "#10b981";
                return (
                  <div key={g.id}>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        marginBottom: 6,
                        fontSize: "0.9rem",
                      }}
                    >
                      <strong>
                        {g.title}{" "}
                        <span style={{ color: "#64748b", fontWeight: 400 }}>({g.period})</span>
                      </strong>
                      <span>
                        {g.actual_minutes}m / {g.target_minutes}m ({g.percentage}%)
                      </span>
                    </div>
                    <div className="progress-track">
                      <div
                        className="progress-fill"
                        style={{
                          width: `${Math.min(100, g.percentage)}%`,
                          backgroundColor: barColor,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <h3 className="card-title">
          <Lightbulb size={18} color="#f59e0b" /> Personalized Recommendations
        </h3>
        <div className="tip-list">
          {recommendations.map((tip, index) => (
            <div key={index} className={`tip-item ${tip.severity}`}>
              <h4>{tip.title}</h4>
              <p>{tip.message}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
