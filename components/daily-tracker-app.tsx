"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { User } from "@supabase/supabase-js";
import { AuthPanel } from "@/components/auth-panel";
import { calculateStreakStats, formatReminderLabel } from "@/lib/streak";
import { formatDateLabel, todayKey } from "@/lib/date";
import { getDeviceLabel, getPushPublicKey, urlBase64ToUint8Array } from "@/lib/push";
import { getSupabaseClient, hasSupabaseEnv } from "@/lib/supabase/client";
import type { CompletionRow, ProfileRow, TaskRow } from "@/lib/types";

type LoadState = "booting" | "ready" | "error";

const defaultProfile: ProfileRow = {
  id: "",
  reminder_enabled: false,
  reminder_time: "08:00:00",
  created_at: "",
  updated_at: "",
};

export function DailyTrackerApp() {
  if (!hasSupabaseEnv()) {
    return (
      <main className="app-shell centered-shell">
        <section className="panel status-panel">
          <p className="eyebrow">Setup needed</p>
          <h1>Connect Supabase to launch the app.</h1>
          <p className="lede">
            Add <code>NEXT_PUBLIC_SUPABASE_URL</code> and <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code>{" "}
            to your local environment and Vercel project settings, then reload.
          </p>
        </section>
      </main>
    );
  }

  const supabase = getSupabaseClient();
  const [user, setUser] = useState<User | null>(null);
  const [loadState, setLoadState] = useState<LoadState>("booting");
  const [loadMessage, setLoadMessage] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [completions, setCompletions] = useState<CompletionRow[]>([]);
  const [profile, setProfile] = useState<ProfileRow>(defaultProfile);
  const [taskTitle, setTaskTitle] = useState("");
  const [taskNotes, setTaskNotes] = useState("");
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [reminderTime, setReminderTime] = useState("08:00");
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function bootstrap() {
      const { data, error } = await supabase.auth.getSession();
      if (!isMounted) {
        return;
      }

      if (error) {
        setLoadState("error");
        setLoadMessage(error.message);
        return;
      }

      const sessionUser = data.session?.user ?? null;
      setUser(sessionUser);

      if (sessionUser) {
        const loaded = await loadWorkspace(sessionUser.id, true);
        if (loaded) {
          setLoadState("ready");
        }
        return;
      }

      setLoadState("ready");
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, session) => {
      const nextUser = session?.user ?? null;
      setUser(nextUser);

      if (!nextUser) {
        setTasks([]);
        setCompletions([]);
        setProfile(defaultProfile);
        setReminderEnabled(false);
        setReminderTime("08:00");
        setStatus(null);
        return;
      }

      await loadWorkspace(nextUser.id, false);
    });

    void bootstrap();

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) {
      return;
    }

    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Quiet failure. The app still works without the cache shell.
    });
  }, []);

  useEffect(() => {
    if (!profile.reminder_enabled || !profile.reminder_time) {
      return;
    }

    if (!("Notification" in window) || Notification.permission !== "granted") {
      return;
    }

    const [hours, minutes] = profile.reminder_time.split(":").map(Number);

    const tick = () => {
      const now = new Date();
      if (now.getHours() !== hours || now.getMinutes() !== minutes) {
        return;
      }

      const reminderKey = `daily-streak-reminder:${todayKey()}`;
      if (window.localStorage.getItem(reminderKey)) {
        return;
      }

      window.localStorage.setItem(reminderKey, "1");
      new Notification("Daily tasks are ready", {
        body: "Finish today's checklist to keep your streak alive.",
      });
    };

    const interval = window.setInterval(tick, 30_000);
    return () => window.clearInterval(interval);
  }, [profile.reminder_enabled, profile.reminder_time]);

  async function loadWorkspace(userId: string, fatal = false) {
    setRefreshing(true);
    setStatus(null);
    try {
      const [tasksResult, completionsResult, profileResult] = await Promise.all([
        supabase
          .from("tasks")
          .select("id, user_id, title, notes, is_archived, activated_on, archived_on, sort_order, created_at, updated_at")
          .eq("user_id", userId)
          .order("sort_order", { ascending: true })
          .order("created_at", { ascending: true }),
        supabase
          .from("task_completions")
          .select("id, user_id, task_id, completed_date, completed_at, created_at")
          .eq("user_id", userId)
          .order("completed_date", { ascending: true })
          .order("completed_at", { ascending: true }),
        supabase
          .from("profiles")
          .select("id, reminder_enabled, reminder_time, created_at, updated_at")
          .eq("id", userId)
          .maybeSingle(),
      ]);

      if (tasksResult.error) {
        throw tasksResult.error;
      }

      if (completionsResult.error) {
        throw completionsResult.error;
      }

      if (profileResult.error) {
        throw profileResult.error;
      }

      setTasks(tasksResult.data ?? []);
      setCompletions(completionsResult.data ?? []);

      const nextProfile = profileResult.data ?? {
        ...defaultProfile,
        id: userId,
      };
      setProfile(nextProfile);
      setReminderEnabled(nextProfile.reminder_enabled);
      setReminderTime((nextProfile.reminder_time ?? "08:00:00").slice(0, 5));
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not load your workspace.";
      if (fatal) {
        setLoadState("error");
        setLoadMessage(message);
      } else {
        setStatus(message);
      }
      return false;
    } finally {
      setRefreshing(false);
    }
  }

  async function refreshAfterChange() {
    if (!user) {
      return;
    }

    await loadWorkspace(user.id, false);
  }

  async function handleSignOut() {
    await supabase.auth.signOut();
  }

  async function getAuthHeaders() {
    const { data } = await supabase.auth.getSession();
    const accessToken = data.session?.access_token;

    if (!accessToken) {
      throw new Error("Please sign in again to manage push notifications.");
    }

    return {
      Authorization: `Bearer ${accessToken}`,
    };
  }

  async function savePushSubscription(subscription: PushSubscription) {
    const response = await fetch("/api/push/subscribe", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(await getAuthHeaders()),
      },
      body: JSON.stringify({
        subscription: subscription.toJSON(),
        deviceName: getDeviceLabel(),
      }),
    });

    const payload = (await response.json().catch(() => null)) as
      | { error?: string }
      | null;

    if (!response.ok) {
      throw new Error(payload?.error ?? "Could not save the push subscription.");
    }
  }

  async function enablePushNotifications() {
    if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) {
      setStatus("This browser does not support push notifications.");
      return;
    }

    const permission =
      Notification.permission === "granted"
        ? "granted"
        : await Notification.requestPermission();

    if (permission !== "granted") {
      setStatus("Push notifications were not enabled.");
      return;
    }

    const vapidPublicKey = getPushPublicKey();
    if (!vapidPublicKey) {
      setStatus("Add the public VAPID key before enabling push.");
      return;
    }

    try {
      const registration = await navigator.serviceWorker.ready;
      const existingSubscription = await registration.pushManager.getSubscription();
      const subscription =
        existingSubscription ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
        }));

      await savePushSubscription(subscription);
      setStatus(
        existingSubscription
          ? "Push notifications are already enabled on this device."
          : "Push notifications enabled on this device.",
      );
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not enable push notifications.");
    }
  }

  async function sendTestPush() {
    try {
      const response = await fetch("/api/push/send-test", {
        method: "POST",
        headers: {
          ...(await getAuthHeaders()),
        },
      });

      const payload = (await response.json().catch(() => null)) as
        | { error?: string; sent?: number }
        | null;

      if (!response.ok) {
        throw new Error(payload?.error ?? "Could not send the test push.");
      }

      setStatus(`Test push sent to ${payload?.sent ?? 0} device${payload?.sent === 1 ? "" : "s"}.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not send the test push.");
    }
  }

  async function handleAddTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || !taskTitle.trim()) {
      return;
    }

    setRefreshing(true);
    try {
      const nextSortOrder = (tasks.at(-1)?.sort_order ?? 0) + 1;
      const { error } = await supabase.from("tasks").insert({
        user_id: user.id,
        title: taskTitle.trim(),
        notes: taskNotes.trim() || null,
        activated_on: todayKey(),
        sort_order: nextSortOrder,
      });

      if (error) {
        throw error;
      }

      setTaskTitle("");
      setTaskNotes("");
      setStatus("Task added.");
      await refreshAfterChange();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not add the task.");
    } finally {
      setRefreshing(false);
    }
  }

  async function setTaskCompletion(taskId: string, completed: boolean) {
    if (!user) {
      return;
    }

    setRefreshing(true);
    try {
      const today = todayKey();
      if (completed) {
        const { error } = await supabase.from("task_completions").upsert(
          {
            user_id: user.id,
            task_id: taskId,
            completed_date: today,
            completed_at: new Date().toISOString(),
          },
          { onConflict: "task_id,completed_date" },
        );

        if (error) {
          throw error;
        }
      } else {
        const { error } = await supabase
          .from("task_completions")
          .delete()
          .eq("task_id", taskId)
          .eq("completed_date", today);

        if (error) {
          throw error;
        }
      }

      await refreshAfterChange();
      setStatus(completed ? "Task checked off." : "Task reopened.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not update the task.");
    } finally {
      setRefreshing(false);
    }
  }

  async function completeAllTasks() {
    if (!user) {
      return;
    }

    const activeTaskIds = activeTasks.map((task) => task.id);
    const rows = activeTaskIds
      .filter((taskId) => !todayCompletionSet.has(taskId))
      .map((taskId) => ({
        user_id: user.id,
        task_id: taskId,
        completed_date: todayKey(),
        completed_at: new Date().toISOString(),
      }));

    if (rows.length === 0) {
      return;
    }

    setRefreshing(true);
    try {
      const { error } = await supabase.from("task_completions").upsert(rows, {
        onConflict: "task_id,completed_date",
      });

      if (error) {
        throw error;
      }

      setStatus("All active tasks marked complete for today.");
      await refreshAfterChange();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not complete all tasks.");
    } finally {
      setRefreshing(false);
    }
  }

  async function archiveTask(task: TaskRow) {
    if (!user) {
      return;
    }

    setRefreshing(true);
    try {
      const { error } = await supabase
        .from("tasks")
        .update({
          is_archived: true,
          archived_on: todayKey(),
        })
        .eq("id", task.id)
        .eq("user_id", user.id);

      if (error) {
        throw error;
      }

      setStatus("Task archived.");
      await refreshAfterChange();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not archive the task.");
    } finally {
      setRefreshing(false);
    }
  }

  async function restoreTask(task: TaskRow) {
    if (!user) {
      return;
    }

    setRefreshing(true);
    try {
      const { error } = await supabase
        .from("tasks")
        .update({
          is_archived: false,
          archived_on: null,
          activated_on: todayKey(),
        })
        .eq("id", task.id)
        .eq("user_id", user.id);

      if (error) {
        throw error;
      }

      setStatus("Task restored.");
      await refreshAfterChange();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not restore the task.");
    } finally {
      setRefreshing(false);
    }
  }

  async function saveReminderSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) {
      return;
    }

    setRefreshing(true);
    try {
      const { error } = await supabase.from("profiles").upsert({
        id: user.id,
        reminder_enabled: reminderEnabled,
        reminder_time: `${reminderTime}:00`,
      });

      if (error) {
        throw error;
      }

      setStatus("Reminder settings saved.");
      await refreshAfterChange();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not save reminder settings.");
    } finally {
      setRefreshing(false);
    }
  }

  async function enableNotifications() {
    if (!("Notification" in window)) {
      setStatus("This browser does not support notifications.");
      return;
    }

    const permission = await Notification.requestPermission();
    setStatus(
      permission === "granted"
        ? "Notifications enabled for this device."
        : "Notifications were not enabled.",
    );
  }

  if (loadState === "booting") {
    return (
      <main className="app-shell centered-shell">
        <section className="panel status-panel">
          <p className="eyebrow">Loading</p>
          <h1>Opening your workspace...</h1>
          <p className="lede">Preparing your checklist and streak data.</p>
        </section>
      </main>
    );
  }

  if (loadState === "error") {
    return (
      <main className="app-shell centered-shell">
        <section className="panel status-panel">
          <p className="eyebrow">Something went wrong</p>
          <h1>We could not load the app.</h1>
          <p className="lede">{loadMessage ?? "Please reload and try again."}</p>
        </section>
      </main>
    );
  }

  if (!user) {
    return <AuthPanel />;
  }

  const today = todayKey();
  const activeTasks = tasks.filter((task) => isTaskActiveToday(task));
  const archivedTasks = tasks.filter((task) => task.is_archived);
  const todayCompletionSet = new Set(
    completions.filter((completion) => completion.completed_date === today).map((row) => row.task_id),
  );
  const streakStats = calculateStreakStats(tasks, completions);
  const allActiveDone = activeTasks.length > 0 && activeTasks.every((task) => todayCompletionSet.has(task.id));
  const completionRatio = activeTasks.length === 0 ? 0 : todayCompletionSet.size / activeTasks.length;

  function isTaskActiveToday(task: TaskRow) {
    return !task.is_archived && task.activated_on <= today;
  }

  return (
    <main className="app-shell">
      <section className="panel hero">
        <div className="section-copy">
          <p className="eyebrow">Private daily checklist</p>
          <h1>Keep the streak alive.</h1>
          <p className="lede">
            Every day counts only when every active task is completed. Your streak advances
            as a single global chain.
          </p>
        </div>

        <div className="hero-actions">
          <button className="ghost-button" type="button" onClick={enableNotifications}>
            Enable alerts
          </button>
          <button className="ghost-button" type="button" onClick={handleSignOut}>
            Sign out
          </button>
        </div>
      </section>

      <section className="stat-grid">
        <article className="stat-card">
          <div className="stat-label">Current streak</div>
          <div className="stat-value">{streakStats.currentStreak}</div>
          <div className="stat-subtitle">
            {allActiveDone ? "Perfect day. Your streak continues." : "Finish every task today."}
          </div>
        </article>

        <article className="stat-card">
          <div className="stat-label">Longest streak</div>
          <div className="stat-value">{streakStats.longestStreak}</div>
          <div className="stat-subtitle">Best run recorded from your checklist history.</div>
        </article>

        <article className="stat-card">
          <div className="stat-label">Today</div>
          <div className="stat-value">
            {streakStats.todaySummary.completedTaskCount}/{streakStats.todaySummary.totalTaskCount}
          </div>
          <div className="stat-subtitle">
            {activeTasks.length === 0
              ? "Add your first task to begin."
              : "Tasks complete out of the active checklist."}
          </div>
        </article>
      </section>

      <section className="panel">
        <div className="section-header">
          <div className="section-copy">
            <h2>Today's checklist</h2>
            <p>
              {activeTasks.length === 0
                ? "No active tasks yet."
                : allActiveDone
                  ? "Everything is complete."
                  : `${activeTasks.length - todayCompletionSet.size} task${
                      activeTasks.length - todayCompletionSet.size === 1 ? "" : "s"
                    } left.`}
            </p>
          </div>

          <button
            className="primary-button"
            type="button"
            onClick={completeAllTasks}
            disabled={activeTasks.length === 0 || allActiveDone || refreshing}
          >
            Complete all
          </button>
        </div>

        <div className="progress-track" aria-hidden="true">
          <span className="progress-fill" style={{ width: `${Math.round(completionRatio * 100)}%` }} />
        </div>

        {activeTasks.length > 0 ? (
          <ul className="task-list">
            {activeTasks.map((task) => {
              const checked = todayCompletionSet.has(task.id);

              return (
                <li className="task-card" key={task.id}>
                  <label className="task-main">
                    <input
                      className="task-check"
                      type="checkbox"
                      checked={checked}
                      onChange={(event) => void setTaskCompletion(task.id, event.target.checked)}
                    />
                    <div>
                      <div className="task-title">{task.title}</div>
                      {task.notes ? <div className="task-note">{task.notes}</div> : null}
                    </div>
                  </label>

                  <div className="task-meta">
                    <div className="muted small">
                      Added {formatDateLabel(task.activated_on, false)}
                    </div>
                    <div className="task-actions">
                      <button
                        className="secondary-button"
                        type="button"
                        onClick={() => void archiveTask(task)}
                      >
                        Archive
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="empty-state">
            Your checklist is empty. Add a few daily habits to get the streak moving.
          </div>
        )}
      </section>

      <section className="form-grid">
        <form className="panel" onSubmit={handleAddTask}>
          <div className="section-copy" style={{ marginBottom: 14 }}>
            <h2>Add a task</h2>
            <p>Keep it simple. Add recurring daily work, habits, or personal goals.</p>
          </div>

          <div className="field-grid">
            <label className="field-grid">
              <span className="label">Task title</span>
              <input
                className="input"
                type="text"
                value={taskTitle}
                onChange={(event) => setTaskTitle(event.target.value)}
                placeholder="Drink water"
                maxLength={120}
                required
              />
            </label>

            <label className="field-grid">
              <span className="label">Notes</span>
              <textarea
                className="textarea"
                value={taskNotes}
                onChange={(event) => setTaskNotes(event.target.value)}
                placeholder="Optional detail or reminder"
                maxLength={400}
              />
            </label>

            <button className="primary-button" type="submit" disabled={refreshing || !taskTitle.trim()}>
              Add task
            </button>
          </div>
        </form>

        <form className="panel field-grid" onSubmit={saveReminderSettings}>
          <div className="section-copy">
            <h2>Reminder settings</h2>
            <p>Store one daily reminder time and optionally ping the device while the PWA is open.</p>
        </div>

        <label className="switch-row">
          <div>
            <div className="task-title" style={{ fontSize: "0.98rem" }}>
                Daily reminder
              </div>
              <div className="muted small">Saved to your private profile.</div>
            </div>

            <label className="switch" aria-label="Enable reminder">
              <input
                type="checkbox"
                checked={reminderEnabled}
                onChange={(event) => setReminderEnabled(event.target.checked)}
              />
              <span />
            </label>
          </label>

          <label className="field-grid">
            <span className="label">Reminder time</span>
            <input
              className="input"
              type="time"
              value={reminderTime}
              onChange={(event) => setReminderTime(event.target.value)}
            />
          </label>

          <button className="secondary-button" type="submit" disabled={refreshing}>
            Save reminder
          </button>

          <div className="inline-row">
            <button className="ghost-button" type="button" onClick={enablePushNotifications}>
              Enable push on this device
            </button>
            <button className="ghost-button" type="button" onClick={sendTestPush}>
              Send test push
            </button>
          </div>

          <p className="muted small">
            Current reminder: {formatReminderLabel(profile.reminder_enabled, profile.reminder_time)}
          </p>
          <p className="muted small">
            Push notifications deliver through the service worker so the iPhone app can alert you
            even when it is not open.
          </p>
        </form>
      </section>

      <section className="panel">
        <div className="section-copy" style={{ marginBottom: 14 }}>
          <h2>Recent days</h2>
          <p>Here is how the checklist has been landing over the last week.</p>
        </div>

        <ul className="history-list">
          {streakStats.recentDays.map((day) => (
            <li className="history-item" key={day.date}>
              <div className="section-copy">
                <div className="task-title">{formatDateLabel(day.date)}</div>
                <div className="muted small">
                  {day.completedTaskCount}/{day.totalTaskCount} tasks completed
                </div>
              </div>

              <div className="task-actions">
                <button className="ghost-button" type="button" disabled>
                  {day.completed ? "Complete" : "Open"}
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {archivedTasks.length > 0 ? (
        <section className="panel">
          <div className="section-copy" style={{ marginBottom: 14 }}>
            <h2>Archived tasks</h2>
            <p>Bring something back into your daily checklist if you want it active again.</p>
          </div>

          <ul className="task-list">
            {archivedTasks.map((task) => (
              <li className="task-card" key={task.id}>
                <div className="section-copy">
                  <div className="task-title">{task.title}</div>
                  {task.notes ? <div className="task-note">{task.notes}</div> : null}
                </div>

                <div className="task-actions">
                  <button
                    className="secondary-button"
                    type="button"
                    onClick={() => void restoreTask(task)}
                  >
                    Restore
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {status ? (
        <section className="panel notice" style={{ marginTop: 2 }}>
          {status}
        </section>
      ) : null}
    </main>
  );
}
