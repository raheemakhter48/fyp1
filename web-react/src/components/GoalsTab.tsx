import { useEffect, useState, type FormEvent } from "react";
import { Plus, Trash2 } from "lucide-react";
import { wellbeingApi } from "../api/client";
import type { AppCategory, Goal } from "../types/wellbeing";

interface GoalsTabProps {
  onChanged: () => void;
}

export function GoalsTab({ onChanged }: GoalsTabProps) {
  const [goals, setGoals] = useState<Goal[]>([]);
  const [categories, setCategories] = useState<AppCategory[]>([]);
  const [title, setTitle] = useState("");
  const [categoryId, setCategoryId] = useState<string>("");
  const [packageName, setPackageName] = useState("");
  const [targetMinutes, setTargetMinutes] = useState(45);
  const [period, setPeriod] = useState<"daily" | "weekly">("daily");
  const [saving, setSaving] = useState(false);

  const load = async () => {
    const [g, c] = await Promise.all([
      wellbeingApi.getGoals(),
      wellbeingApi.getCategories(),
    ]);
    setGoals(g);
    setCategories(c);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await wellbeingApi.createGoal({
        title: title.trim() || undefined,
        app_category: categoryId ? Number(categoryId) : null,
        package_name: packageName.trim(),
        target_minutes: targetMinutes,
        period,
      });
      setTitle("");
      setPackageName("");
      await load();
      onChanged();
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (goal: Goal) => {
    await wellbeingApi.updateGoal(goal.id, { is_active: !goal.is_active });
    await load();
    onChanged();
  };

  const handleDelete = async (id: number) => {
    await wellbeingApi.deleteGoal(id);
    await load();
    onChanged();
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Screen-Time Goals</h1>
          <p>Set daily or weekly targets per app category or Android package</p>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 24 }}>
        <h3 className="card-title">
          <Plus size={18} /> Create New Goal
        </h3>
        <form onSubmit={handleCreate}>
          <div className="form-grid" style={{ marginBottom: 14 }}>
            <div className="field">
              <label>Goal Title</label>
              <input
                className="input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Cap Social Media"
              />
            </div>

            <div className="field">
              <label>Category (Optional)</label>
              <select
                className="select"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
              >
                <option value="">Any / Package-specific</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label>Android Package (Optional)</label>
              <input
                className="input"
                value={packageName}
                onChange={(e) => setPackageName(e.target.value)}
                placeholder="com.instagram.android"
              />
            </div>

            <div className="field">
              <label>Target (Minutes)</label>
              <input
                className="input"
                type="number"
                min={1}
                max={10080}
                value={targetMinutes}
                onChange={(e) => setTargetMinutes(Number(e.target.value))}
                required
              />
            </div>

            <div className="field">
              <label>Period</label>
              <select
                className="select"
                value={period}
                onChange={(e) => setPeriod(e.target.value as "daily" | "weekly")}
              >
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
              </select>
            </div>
          </div>

          <button className="btn btn-primary" type="submit" disabled={saving}>
            {saving ? "Saving..." : "Add Goal"}
          </button>
        </form>
      </div>

      <div className="card">
        <h3 className="card-title">Configured Goals ({goals.length})</h3>
        {goals.length === 0 ? (
          <p style={{ color: "#64748b" }}>No goals configured yet.</p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {goals.map((goal) => {
              const exceeded = goal.progress_percentage >= 100;
              return (
                <div
                  key={goal.id}
                  style={{
                    padding: 16,
                    border: "1px solid #e2e8f0",
                    borderRadius: 12,
                    opacity: goal.is_active ? 1 : 0.6,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: 10,
                      marginBottom: 10,
                    }}
                  >
                    <div>
                      <strong>
                        {goal.title || goal.category_name || goal.package_name || "Overall Limit"}
                      </strong>
                      <div style={{ fontSize: "0.82rem", color: "#64748b", marginTop: 2 }}>
                        {goal.period.toUpperCase()} • Target: {goal.target_minutes} mins
                        {goal.category_name ? ` • Category: ${goal.category_name}` : ""}
                        {goal.package_name ? ` • Package: ${goal.package_name}` : ""}
                      </div>
                    </div>

                    <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                      <span
                        className={`badge ${exceeded ? "badge-danger" : "badge-success"}`}
                      >
                        {goal.actual_minutes}m / {goal.target_minutes}m ({goal.progress_percentage}
                        %)
                      </span>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => toggleActive(goal)}
                      >
                        {goal.is_active ? "Pause" : "Resume"}
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={() => handleDelete(goal.id)}
                        title="Delete Goal"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>

                  <div className="progress-track">
                    <div
                      className="progress-fill"
                      style={{
                        width: `${Math.min(100, goal.progress_percentage)}%`,
                        backgroundColor: exceeded ? "#ef4444" : "#10b981",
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
  );
}
