import type { Goal } from "./types";

export function setMilestoneDone(goal: Goal, id: string, done: boolean): Goal {
  const index = goal.milestones.findIndex(item => item.id === id);
  if (index < 0) return goal;
  const target = goal.milestones[index];
  const following = goal.milestones.findIndex((item, order) => order > index && !item.achieved);
  const milestones = goal.milestones.map((item, order) => {
    if (item === target) return {
      ...item, achieved: done, currentValue: done ? item.targetValue : "Chưa đạt",
      status: done ? "completed" as const : "active" as const,
      completedAt: done ? new Date().toISOString() : null
    };
    return order === following ? { ...item, status: "active" as const } : item;
  });
  const next = milestones.find(item => !item.achieved);
  return {
    ...goal, milestones,
    currentProgress: Math.round(milestones.filter(item => item.achieved).length / milestones.length * 100),
    currentMilestone: next?.title || goal.currentMilestone,
    currentMilestoneId: next?.id || null
  };
}
