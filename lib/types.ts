export type TaskRow = {
  id: string;
  user_id: string;
  title: string;
  notes: string | null;
  is_archived: boolean;
  activated_on: string;
  archived_on: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export type CompletionRow = {
  id: string;
  user_id: string;
  task_id: string;
  completed_date: string;
  completed_at: string;
  created_at: string;
};

export type ProfileRow = {
  id: string;
  reminder_enabled: boolean;
  reminder_time: string | null;
  created_at: string;
  updated_at: string;
};

export type PushSubscriptionRow = {
  id: string;
  user_id: string;
  endpoint: string;
  subscription: Record<string, unknown>;
  device_name: string | null;
  created_at: string;
  updated_at: string;
};

export type DaySummary = {
  date: string;
  totalTaskCount: number;
  completedTaskCount: number;
  completed: boolean;
};

export type StreakStats = {
  currentStreak: number;
  longestStreak: number;
  todaySummary: DaySummary;
  recentDays: DaySummary[];
};
