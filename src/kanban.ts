import type { AppState, Goal } from "./types";
import { setMilestoneDone } from "./milestones";
import { isScheduleValidForDate } from "./utils";

export type Column = "today" | "wait" | "done";
type Source = "schedule" | "task" | "milestone";
export interface BoardCard {
  key: string;
  id: string;
  source: Source;
  row: string;
  title: string;
  detail?: string;
  date?: string | null;
  time?: string;
  goalId?: string | null;
  taskId?: string | null;
  column: Column;
  locked?: boolean;
}

export const defaultRows = [
  { id: "fund", name: "Fund Forex" },
  { id: "affiliate", name: "Affiliate" },
  { id: "health", name: "Vận động & sức khỏe" },
  { id: "work", name: "Công việc hiện tại" }
];

function goalRow(goal?: Goal, title = ""): string {
  if (goal?.category === "fund_backtest" || /\bfund\b|\bforex\b/i.test(title)) return "fund";
  if (goal?.id === "transition_2027_affiliate" || /\baffiliate\b/i.test(goal?.name || title)) return "affiliate";
  if (goal?.category === "health" || /vận động|đi bộ|tập thể dục|yoga/i.test(title)) return "health";
  if (goal?.category === "career" || /làm tại công ty|làm việc tại nhà/i.test(title)) return "work";
  return goal?.id || "other";
}

export function getBoardCards(state: AppState, date: string): BoardCard[] {
  const goals = new Map(state.goals.map(goal => [goal.id, goal]));
  const placements = state.kanbanPlacements || {};
  const result: BoardCard[] = [];
  const scheduledTasks = new Set<string>();
  const tasksById = new Map((state.priorityTasks || []).map(task => [task.id, task]));
  for (const item of state.scheduleItems || []) {
    const key = `schedule:${item.id}`;
    const placement = placements[key];
    if (!isScheduleValidForDate(item)) continue;
    const relatedTask = item.taskId ? tasksById.get(item.taskId) : undefined;
    const done = item.completed || relatedTask?.completed || relatedTask?.status === "completed";
    const selected = placement?.column === "today" ? placement.date === date : item.date === date;
    if (!selected && !(placement?.column === "wait" && !done)) continue;
    if (item.taskId) scheduledTasks.add(item.taskId);
    const id = item.goalId || item.journeyId || relatedTask?.goalId || relatedTask?.journeyId;
    result.push({
      key, id: item.id, source: "schedule", row: item.locked ? "work" : goalRow(goals.get(id || ""), item.title),
      title: item.title, detail: item.notes, date: item.date, time: `${item.startTime}–${item.endTime}`, taskId: item.taskId,
      locked: item.locked, column: done ? "done" : placement?.column === "wait" ? "wait" : "today"
    });
  }
  for (const task of state.priorityTasks || []) {
    if (scheduledTasks.has(task.id) || task.status === "dropped") continue;
    const key = `task:${task.id}`;
    const placement = placements[key];
    const done = task.completed || task.status === "completed";
    if (done && (placement?.date || task.dueDate || task.completedAt?.slice(0, 10)) !== date) continue;
    const id = task.goalId || task.journeyId;
    if (!placement && task.dueDate && task.dueDate < state.startDate && !done) continue;
    const dueToday = placement?.column === "today" ? placement.date === date : task.dueDate === date && task.status !== "waiting" && task.status !== "blocked";
    result.push({
      key, id: task.id, source: "task", row: goalRow(goals.get(id || ""), task.title),
      title: task.title, detail: task.description, date: task.dueDate, column: done ? "done" : placement?.column === "wait" || !dueToday ? "wait" : "today"
    });
  }
  for (const goal of state.goals) {
    if (goal.status === "archived" || (goal.deadline < state.startDate && goal.deadline < date)) continue;
    for (const step of goal.milestones) {
      if (step.status === "skipped") continue;
      const key = `milestone:${goal.id}:${step.id}`;
      const placement = placements[key];
      if (step.achieved && (placement?.date || step.completedAt?.slice(0, 10) || step.dueDate) !== date) continue;
      const dueToday = placement?.column === "today" ? placement.date === date : step.dueDate === date && step.status !== "locked";
      result.push({
        key, id: step.id, source: "milestone", row: goalRow(goal), goalId: goal.id,
        title: step.title, detail: step.targetValue, date: step.dueDate,
        column: step.achieved ? "done" : placement?.column === "wait" || !dueToday ? "wait" : "today"
      });
    }
  }
  return result.sort((a, b) => (a.time || "").localeCompare(b.time || "") || (a.date || "").localeCompare(b.date || ""));
}

export function moveBoardCard(state: AppState, card: BoardCard, column: Column, date: string): AppState {
  if (card.locked || card.column === column) return state;
  const done = column === "done";
  const next: AppState = {
    ...state,
    kanbanPlacements: {
      ...state.kanbanPlacements,
      [card.key]: { column: column === "wait" ? "wait" : "today", date }
    }
  };
  if (!done && card.column !== "done") return next;
  if (card.source === "milestone") {
    next.goals = state.goals.map(goal => goal.id === card.goalId ? setMilestoneDone(goal, card.id, done) : goal);
  } else {
    const taskId = card.source === "task" ? card.id : card.taskId;
    if (taskId) next.priorityTasks = state.priorityTasks?.map(task => task.id === taskId ? {
      ...task, completed: done, completedAt: done ? new Date().toISOString() : null, status: done ? "completed" : "ready"
    } : task);
    next.scheduleItems = state.scheduleItems?.map(item => (
      (card.source === "schedule" && item.id === card.id) || (taskId && item.taskId === taskId)
    ) ? { ...item, completed: done } : item);
  }
  return next;
}
