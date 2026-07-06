import { compareDateKeys, getTodayKey, shiftDateKey } from "@/lib/date";
import type { CompletionRow, DaySummary, StreakStats, TaskRow } from "@/lib/types";
import { formatReminderTime } from "@/lib/date";

function isTaskActiveOnDate(task: TaskRow, dateKey: string) {
  if (task.activated_on > dateKey) {
    return false;
  }

  if (!task.is_archived) {
    return true;
  }

  if (!task.archived_on) {
    return false;
  }

  return task.archived_on > dateKey;
}

function buildCompletionLookup(completions: CompletionRow[]) {
  const lookup = new Map<string, Set<string>>();

  for (const completion of completions) {
    const taskSet = lookup.get(completion.completed_date) ?? new Set<string>();
    taskSet.add(completion.task_id);
    lookup.set(completion.completed_date, taskSet);
  }

  return lookup;
}

function summarizeDate(
  dateKey: string,
  tasks: TaskRow[],
  completionLookup: Map<string, Set<string>>,
): DaySummary {
  const activeTasks = tasks.filter((task) => isTaskActiveOnDate(task, dateKey));
  const taskIds = completionLookup.get(dateKey) ?? new Set<string>();
  let completedTaskCount = 0;

  for (const task of activeTasks) {
    if (taskIds.has(task.id)) {
      completedTaskCount += 1;
    }
  }

  return {
    date: dateKey,
    totalTaskCount: activeTasks.length,
    completedTaskCount,
    completed: activeTasks.length > 0 && completedTaskCount === activeTasks.length,
  };
}

export function calculateStreakStats(tasks: TaskRow[], completions: CompletionRow[]): StreakStats {
  const completionLookup = buildCompletionLookup(completions);
  const today = getTodayKey();

  const earliestTaskDate = tasks.reduce((earliest, task) => {
    if (!earliest || compareDateKeys(task.activated_on, earliest) < 0) {
      return task.activated_on;
    }

    return earliest;
  }, today);

  const earliestCompletionDate = completions.reduce((earliest, completion) => {
    if (!earliest || compareDateKeys(completion.completed_date, earliest) < 0) {
      return completion.completed_date;
    }

    return earliest;
  }, today);

  const startDate =
    compareDateKeys(earliestTaskDate, earliestCompletionDate) < 0
      ? earliestTaskDate
      : earliestCompletionDate;

  let currentRun = 0;
  let longestRun = 0;
  let currentStreak = 0;

  for (let cursor = startDate; compareDateKeys(cursor, today) <= 0; cursor = shiftDateKey(cursor, 1)) {
    const summary = summarizeDate(cursor, tasks, completionLookup);
    currentRun = summary.completed ? currentRun + 1 : 0;
    longestRun = Math.max(longestRun, currentRun);

    if (cursor === today) {
      currentStreak = currentRun;
    }
  }

  const recentDays: DaySummary[] = [];
  for (let offset = 0; offset < 7; offset += 1) {
    const date = shiftDateKey(today, -offset);
    recentDays.push(summarizeDate(date, tasks, completionLookup));
  }

  return {
    currentStreak,
    longestStreak: longestRun,
    todaySummary: summarizeDate(today, tasks, completionLookup),
    recentDays,
  };
}

export function formatReminderLabel(enabled: boolean, reminderTime: string | null) {
  if (!enabled) {
    return "Off";
  }

  return formatReminderTime(reminderTime);
}
