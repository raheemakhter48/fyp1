import { useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  CalendarDays,
  LogOut,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Target,
  Timer,
  Users,
} from "lucide-react";
import {
  getStoredTokens,
  saveStoredTokens,
  wellbeingApi,
  type StoredTokens,
} from "./api/client";
import { AdminPanelTab } from "./components/AdminPanelTab";
import { AuthView } from "./components/AuthView";
import { DailyUsageTab } from "./components/DailyUsageTab";
import { DetoxTab } from "./components/DetoxTab";
import { GoalsTab } from "./components/GoalsTab";
import { OverviewTab } from "./components/OverviewTab";
import { RulesTab } from "./components/RulesTab";
import { SettingsTab } from "./components/SettingsTab";
import type { AnalyticsSummaryResponse } from "./types/wellbeing";

type TabId = "overview" | "daily" | "goals" | "rules" | "detox" | "admin" | "settings";

export function App() {
  const [tokens, setTokens] = useState<StoredTokens | null>(() => {
    const stored = getStoredTokens();
    if (stored && !stored.user?.is_staff) {
      saveStoredTokens(null);
      return null;
    }
    return stored;
  });
  const [activeTab, setActiveTab] = useState<TabId>("admin");
  const [range, setRange] = useState<"7d" | "14d" | "30d">("7d");
  const [analytics, setAnalytics] = useState<AnalyticsSummaryResponse | null>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);

  const loadAnalytics = useCallback(async () => {
    if (!tokens) return;
    setLoadingAnalytics(true);
    try {
      const data = await wellbeingApi.getAnalyticsSummary(range);
      setAnalytics(data);
    } catch {
      if (!getStoredTokens()) {
        setTokens(null);
      }
    } finally {
      setLoadingAnalytics(false);
    }
  }, [tokens, range]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  const handleLogout = () => {
    saveStoredTokens(null);
    setTokens(null);
    setAnalytics(null);
  };

  if (!tokens) {
    return <AuthView onAuthenticated={setTokens} />;
  }

  const navItems: Array<{ id: TabId; label: string; icon: typeof BarChart3 }> = [
    { id: "overview", label: "Overview", icon: BarChart3 },
    { id: "daily", label: "Daily Usage", icon: CalendarDays },
    { id: "goals", label: "Goals", icon: Target },
    { id: "rules", label: "Rules & Tracking", icon: ShieldAlert },
    { id: "detox", label: "Detox & Badges", icon: Timer },
    ...(tokens.user?.is_staff
      ? [{ id: "admin" as TabId, label: "Supervisor Console", icon: Users }]
      : []),
    { id: "settings", label: "Settings", icon: Settings },
  ];

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">
            <ShieldCheck size={20} />
          </div>
          <div>
            <div className="brand-title">MindBalance</div>
            <div className="brand-sub">Digital Well-Being</div>
          </div>
        </div>

        <nav className="nav-list">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className={`nav-item ${activeTab === item.id ? "active" : ""}`}
                onClick={() => setActiveTab(item.id)}
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          {tokens.user && (
            <div className="user-chip">
              <strong>{tokens.user.first_name || tokens.user.username}</strong>
              <span>{tokens.user.email}</span>
            </div>
          )}
          <button
            type="button"
            className="nav-item"
            style={{ color: "#fca5a5" }}
            onClick={handleLogout}
          >
            <LogOut size={18} />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      <main className="main-content">
        {activeTab === "overview" && (
          <OverviewTab
            analytics={analytics}
            range={range}
            onRangeChange={setRange}
            loading={loadingAnalytics}
          />
        )}
        {activeTab === "daily" && <DailyUsageTab />}
        {activeTab === "goals" && <GoalsTab onChanged={loadAnalytics} />}
        {activeTab === "rules" && <RulesTab />}
        {activeTab === "detox" && <DetoxTab />}
        {activeTab === "admin" && tokens.user?.is_staff && <AdminPanelTab />}
        {activeTab === "settings" && <SettingsTab onUpdated={loadAnalytics} />}
      </main>
    </div>
  );
}

export default App;
