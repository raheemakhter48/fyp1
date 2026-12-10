import { useEffect, useState } from "react";
import { Calendar } from "lucide-react";
import { wellbeingApi } from "../api/client";
import type { DailyUsageResponse } from "../types/wellbeing";

export function DailyUsageTab() {
  const today = new Date().toISOString().slice(0, 10);
  const [selectedDate, setSelectedDate] = useState(today);
  const [data, setData] = useState<DailyUsageResponse | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setLoading(true);
    wellbeingApi
      .getDailyUsage(selectedDate)
      .then(setData)
      .finally(() => setLoading(false));
  }, [selectedDate]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Daily App Breakdown</h1>
          <p>Inspect app-wise and category-wise usage synced from Android</p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Calendar size={18} color="#64748b" />
          <input
            type="date"
            className="input"
            style={{ width: "auto" }}
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
          />
        </div>
      </div>

      {loading && !data ? (
        <div className="card">Loading daily usage...</div>
      ) : data ? (
        <>
          <div className="kpi-grid">
            <div className="card kpi-card">
              <div className="kpi-top">
                <span>Total Screen Time</span>
              </div>
              <div className="kpi-value">{data.total_minutes} mins</div>
              <div className="kpi-hint">
                {data.limit_progress_pct}% of {data.daily_limit_mins}m daily limit
              </div>
            </div>
            <div className="card kpi-card">
              <div className="kpi-top">
                <span>Total Unlocks</span>
              </div>
              <div className="kpi-value">{data.total_unlocks}</div>
              <div className="kpi-hint">{data.apps.length} apps recorded</div>
            </div>
          </div>

          <div className="card" style={{ marginBottom: 20 }}>
            <h3 className="card-title">Category Breakdown ({data.date})</h3>
            {data.categories.length === 0 ? (
              <p style={{ color: "#64748b" }}>No usage records found for this date.</p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {data.categories.map((c) => (
                  <div key={c.name}>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        marginBottom: 4,
                        fontSize: "0.9rem",
                      }}
                    >
                      <span>
                        <strong>{c.name}</strong>{" "}
                        <span
                          className={`badge ${c.is_productive ? "badge-success" : "badge-warning"}`}
                        >
                          {c.is_productive ? "Productive" : "Leisure / Distracting"}
                        </span>
                      </span>
                      <span>
                        {c.duration_minutes}m ({c.percentage}%)
                      </span>
                    </div>
                    <div className="progress-track">
                      <div
                        className="progress-fill"
                        style={{ width: `${c.percentage}%`, backgroundColor: c.color }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card">
            <h3 className="card-title">App-Wise Usage Log</h3>
            {data.apps.length === 0 ? (
              <p style={{ color: "#64748b" }}>No app records for {data.date}.</p>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table>
                  <thead>
                    <tr>
                      <th>Application</th>
                      <th>Package</th>
                      <th>Category</th>
                      <th>Duration</th>
                      <th>Unlocks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.apps.map((app) => (
                      <tr key={app.id}>
                        <td>
                          <strong>{app.app_name}</strong>
                        </td>
                        <td style={{ color: "#64748b", fontSize: "0.82rem" }}>
                          {app.package_name}
                        </td>
                        <td>
                          <span
                            className="badge"
                            style={{
                              background: `${app.category_color}20`,
                              color: app.category_color,
                            }}
                          >
                            {app.category_name}
                          </span>
                        </td>
                        <td>{app.duration_minutes} mins</td>
                        <td>{app.unlock_count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}
