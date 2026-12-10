import { useEffect, useState } from "react";
import { Award, CheckCircle2, Play, Square, Timer } from "lucide-react";
import { wellbeingApi } from "../api/client";
import type { DetoxSession, ProgressSummaryResponse } from "../types/wellbeing";

export function DetoxTab() {
  const [sessions, setSessions] = useState<DetoxSession[]>([]);
  const [progress, setProgress] = useState<ProgressSummaryResponse | null>(null);
  const [title, setTitle] = useState("Deep Study Focus");
  const [plannedMins, setPlannedMins] = useState(25);
  const [activeSession, setActiveSession] = useState<DetoxSession | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);

  const loadData = async () => {
    const [s, p] = await Promise.all([
      wellbeingApi.getDetoxSessions(),
      wellbeingApi.getProgress(),
    ]);
    setSessions(s);
    setProgress(p);
  };

  useEffect(() => {
    void loadData();
  }, []);

  const startSession = async () => {
    const created = await wellbeingApi.startDetoxSession(title, plannedMins);
    setActiveSession(created);
    setSecondsLeft(plannedMins * 60);
    await loadData();
  };

  const finishSession = async (status: "completed" | "cancelled") => {
    if (!activeSession) return;
    const targetId = activeSession.id;
    setActiveSession(null);
    setSecondsLeft(0);
    await wellbeingApi.updateDetoxSession(targetId, { status });
    await loadData();
  };

  useEffect(() => {
    if (!activeSession || secondsLeft <= 0) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          const id = activeSession.id;
          setActiveSession(null);
          void wellbeingApi
            .updateDetoxSession(id, { status: "completed" })
            .then(loadData);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeSession, secondsLeft]);

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Guided Detox & Achievements</h1>
          <p>Run distraction-free focus sprints and earn well-being badges</p>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <h3 className="card-title">
            <Timer size={18} color="#4f46e5" /> Guided Detox Timer
          </h3>

          {activeSession ? (
            <div>
              <p style={{ margin: 0, color: "#64748b" }}>
                Active Session: <strong>{activeSession.title}</strong>
              </p>
              <div className="detox-clock">
                {mm}:{ss}
              </div>
              <div style={{ display: "flex", gap: 10 }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => finishSession("completed")}
                >
                  <CheckCircle2 size={16} /> Mark Complete
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() => finishSession("cancelled")}
                >
                  <Square size={16} /> Cancel
                </button>
              </div>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div className="field">
                <label>Focus Session Title</label>
                <input
                  className="input"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>
              <div className="field">
                <label>Duration (Minutes)</label>
                <div className="pill-group">
                  {[15, 25, 45, 60].map((m) => (
                    <button
                      key={m}
                      type="button"
                      className={`pill-btn ${plannedMins === m ? "active" : ""}`}
                      onClick={() => setPlannedMins(m)}
                    >
                      {m}m
                    </button>
                  ))}
                </div>
              </div>
              <button type="button" className="btn btn-primary" onClick={startSession}>
                <Play size={16} /> Start Focus Detox
              </button>
            </div>
          )}
        </div>

        <div className="card">
          <h3 className="card-title">
            <Award size={18} color="#10b981" /> Streaks & Achievements
          </h3>
          {progress && (
            <>
              <div style={{ display: "flex", gap: 16, marginBottom: 16 }}>
                <div className="badge badge-info">
                  Current Streak: {progress.current_streak} days
                </div>
                <div className="badge badge-success">
                  Best Streak: {progress.longest_streak} days
                </div>
              </div>
              <div className="achievement-grid">
                {progress.all_achievements.map((ach) => (
                  <div
                    key={ach.id}
                    className={`achievement-card ${ach.unlocked ? "unlocked" : ""}`}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        marginBottom: 4,
                      }}
                    >
                      <strong>{ach.name}</strong>
                      <span
                        className={`badge ${ach.unlocked ? "badge-success" : "badge-info"}`}
                      >
                        {ach.unlocked ? "Unlocked" : "Locked"}
                      </span>
                    </div>
                    <p style={{ margin: 0, fontSize: "0.82rem", color: "#475569" }}>
                      {ach.description}
                    </p>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      <div className="card">
        <h3 className="card-title">Recent Detox Sessions</h3>
        {sessions.length === 0 ? (
          <p style={{ color: "#64748b" }}>No detox sessions recorded yet.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Title</th>
                <th>Planned</th>
                <th>Status</th>
                <th>Started</th>
              </tr>
            </thead>
            <tbody>
              {sessions.map((s) => (
                <tr key={s.id}>
                  <td>{s.title}</td>
                  <td>{s.planned_minutes} mins</td>
                  <td>
                    <span
                      className={`badge ${
                        s.status === "completed"
                          ? "badge-success"
                          : s.status === "cancelled"
                            ? "badge-danger"
                            : "badge-info"
                      }`}
                    >
                      {s.status}
                    </span>
                  </td>
                  <td>{new Date(s.start_time).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
