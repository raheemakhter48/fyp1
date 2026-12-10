import { useEffect, useState, type FormEvent } from "react";
import { Save } from "lucide-react";
import { wellbeingApi } from "../api/client";
import type { UserProfile } from "../types/wellbeing";

interface SettingsTabProps {
  onUpdated: () => void;
}

export function SettingsTab({ onUpdated }: SettingsTabProps) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    wellbeingApi.getProfile().then(setProfile);
  }, []);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSaving(true);
    setSavedMsg(null);
    try {
      const updated = await wellbeingApi.updateProfile({
        first_name: profile.first_name,
        last_name: profile.last_name,
        email: profile.email,
        daily_limit_mins: profile.daily_limit_mins,
        quiet_start_time: profile.quiet_start_time,
        quiet_end_time: profile.quiet_end_time,
        notifications_enabled: profile.notifications_enabled,
        focus_reminder_interval_mins: profile.focus_reminder_interval_mins,
      });
      setProfile(updated);
      setSavedMsg("Profile preferences saved.");
      onUpdated();
    } finally {
      setSaving(false);
    }
  };

  if (!profile) return <div className="card">Loading profile settings...</div>;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Profile & Well-Being Limits</h1>
          <p>Configure daily screen-time limits, sleep/quiet hours, and reminders</p>
        </div>
      </div>

      <div className="card" style={{ maxWidth: 720 }}>
        {savedMsg && (
          <div className="tip-item success" style={{ marginBottom: 16 }}>
            <p>{savedMsg}</p>
          </div>
        )}

        <form onSubmit={handleSave} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="form-grid">
            <div className="field">
              <label>First Name</label>
              <input
                className="input"
                value={profile.first_name}
                onChange={(e) => setProfile({ ...profile, first_name: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Last Name</label>
              <input
                className="input"
                value={profile.last_name}
                onChange={(e) => setProfile({ ...profile, last_name: e.target.value })}
              />
            </div>
          </div>

          <div className="form-grid">
            <div className="field">
              <label>Daily Screen-Time Limit (Minutes)</label>
              <input
                className="input"
                type="number"
                min={15}
                max={1440}
                value={profile.daily_limit_mins}
                onChange={(e) =>
                  setProfile({ ...profile, daily_limit_mins: Number(e.target.value) })
                }
              />
            </div>
            <div className="field">
              <label>Focus Reminder Interval (Minutes)</label>
              <input
                className="input"
                type="number"
                min={10}
                max={240}
                value={profile.focus_reminder_interval_mins}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    focus_reminder_interval_mins: Number(e.target.value),
                  })
                }
              />
            </div>
          </div>

          <div className="form-grid">
            <div className="field">
              <label>Quiet Hours Start</label>
              <input
                className="input"
                type="time"
                value={profile.quiet_start_time.slice(0, 5)}
                onChange={(e) =>
                  setProfile({ ...profile, quiet_start_time: `${e.target.value}:00` })
                }
              />
            </div>
            <div className="field">
              <label>Quiet Hours End</label>
              <input
                className="input"
                type="time"
                value={profile.quiet_end_time.slice(0, 5)}
                onChange={(e) =>
                  setProfile({ ...profile, quiet_end_time: `${e.target.value}:00` })
                }
              />
            </div>
          </div>

          <label style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={profile.notifications_enabled}
              onChange={(e) =>
                setProfile({ ...profile, notifications_enabled: e.target.checked })
              }
            />
            <span>Enable well-being limit & quiet-hour notifications</span>
          </label>

          <div>
            <button className="btn btn-primary" type="submit" disabled={saving}>
              <Save size={16} /> {saving ? "Saving..." : "Save Preferences"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
