import type { AppState, Goal, ScheduleItem } from "./types";
import { getPersonalFixedSchedule } from "./utils";

export const transitionStartDate = "2026-12-06";
export const transitionEndDate = "2027-03-31";

function createGoal(
  details: Pick<Goal, "id" | "name" | "description" | "desiredOutcome" | "mainMetric" | "nextAction" | "category" | "icon" | "accentColor" | "priority">,
  steps: ReadonlyArray<readonly [id: string, title: string, target: string, date: string]>
): Goal {
  const milestones = steps.map(([id, title, targetValue, dueDate], order) => ({
    id,
    goalId: details.id,
    title,
    targetValue,
    dueDate,
    order,
    currentValue: "0",
    achieved: false,
    status: order === 0 ? "active" as const : "locked" as const
  }));

  return {
    ...details,
    startDate: transitionStartDate,
    deadline: transitionEndDate,
    currentProgress: 0,
    currentMilestone: milestones[0].title,
    currentMilestoneId: milestones[0].id,
    status: "active",
    notes: "",
    milestones
  };
}

const fundId = "transition_2027_fund";
const affiliateId = "transition_2027_affiliate";

const weeklyRhythm = [
  { days: [1, 3, 5], id: "fund", title: "Phiên luyện giao dịch quỹ", startTime: "06:45", endTime: "08:15", goalId: fundId, type: "task" },
  { days: [2, 4], id: "fund", title: "Phiên luyện giao dịch quỹ", startTime: "06:45", endTime: "09:00", goalId: fundId, type: "task" },
  { days: [2, 4, 6], id: "walk", title: "Tập ở công viên", startTime: "05:45", endTime: "06:15", goalId: null, type: "habit" },
  { days: [1, 3, 5, 0], id: "walk", title: "Tập tại nhà · bụng, tay, chân, cổ, vai, gáy", startTime: "05:45", endTime: "06:15", goalId: null, type: "habit" },
  { days: [6], id: "affiliate", title: "Affiliate · một việc quan trọng", startTime: "09:00", endTime: "10:30", goalId: affiliateId, type: "task" }
] as const;

function buildWeeklyBlocks(existing: ScheduleItem[]): ScheduleItem[] {
  const blocks: ScheduleItem[] = [];
  for (const date = new Date(transitionStartDate); ; date.setUTCDate(date.getUTCDate() + 1)) {
    const day = date.toISOString().slice(0, 10);
    if (day > transitionEndDate) break;
    for (const slot of weeklyRhythm.filter(item => item.days.some(weekday => weekday === date.getUTCDay()))) {
      const id = `transition_2027_${slot.id}_${day}`;
      if (existing.some(item => item.id === id)) continue;
      blocks.push({
        id, title: slot.title, date: day, startTime: slot.startTime, endTime: slot.endTime,
        goalId: slot.goalId, journeyId: slot.goalId, type: slot.type, completed: false
      });
    }
  }
  return blocks;
}

export function hasMarchTransitionPlan(state: AppState) {
  return state.startDate === transitionStartDate && state.endDate === transitionEndDate &&
    [fundId, affiliateId].every(id => state.goals.some(goal => goal.id === id));
}

export function applyMarchTransitionPlan(state: AppState): AppState {
  if (hasMarchTransitionPlan(state)) return state;

  const fund = createGoal({
    id: fundId, name: "Fund Forex", description: "Theo dõi thử thách, kỷ luật giao dịch, chi phí và các khoản thực nhận.",
    desiredOutcome: "Đánh giá khả năng vượt thử thách và tính ổn định của các khoản thực nhận trước khi chuyển việc.",
    mainMetric: "Tuân thủ quy tắc · Trạng thái thử thách · Payout ròng",
    nextAction: "Ghi lại quy tắc, phí, điều kiện payout và cách tự kiểm tra mức độ tuân thủ.",
    category: "fund_backtest", icon: "chart", accentColor: "purple", priority: "highest"
  }, [
    ["fund_2027_rules", "Chốt quy tắc và nhật ký", "Có checklist, phí và điều kiện payout của chương trình đang xem.", "2026-12-31"],
    ["fund_2027_review", "Rà soát kết quả luyện tập", "Có nhật ký để kiểm tra mức độ tuân thủ qua cả những ngày lỗ.", "2027-01-31"],
    ["fund_2027_evaluation", "Đánh giá tiến độ thử thách", "Ghi trạng thái thử thách, tổng phí và mức độ tuân thủ.", "2027-02-28"],
    ["fund_2027_cash", "Tổng kết fund trước khi nghỉ việc", "Ghi kết quả thử thách và số tiền thực nhận sau phí, nếu có.", transitionEndDate]
  ]);
  const affiliate = createGoal({
    id: affiliateId, name: "Dự án Affiliate", description: "Đưa một dự án affiliate lên chạy song song với công việc hiện tại.",
    desiredOutcome: "Có một dự án đang chạy và có dữ liệu để đánh giá sau 31/03.",
    mainMetric: "Nội dung đã đăng · Lượt bấm · Hoa hồng xác nhận",
    nextAction: "Chọn nhóm khách, nhóm sản phẩm và một kênh triển khai.",
    category: "project", icon: "globe", accentColor: "emerald", priority: "secondary"
  }, [
    ["affiliate_2027_scope", "Chọn chủ đề và kênh", "Có một nhóm khách, nhóm sản phẩm và kênh triển khai.", "2026-12-31"],
    ["affiliate_2027_launch", "Ra mắt bản đầu", "Đã đăng nội dung đầu tiên và kiểm tra theo dõi lượt bấm.", "2027-01-31"],
    ["affiliate_2027_measure", "Xem dữ liệu thực tế", "Ghi lượt bấm theo nội dung và xác định nội dung cần cải thiện.", "2027-02-28"],
    ["affiliate_2027_review", "Tổng kết affiliate trước khi nghỉ việc", "Đối chiếu lượt bấm, chi phí và hoa hồng đã xác nhận, nếu có.", transitionEndDate]
  ]);

  const existingGoalIds = new Set(state.goals.map(goal => goal.id));
  const goals = [...state.goals, ...[fund, affiliate].filter(goal => !existingGoalIds.has(goal.id))];
  const scheduleItems = state.scheduleItems || [];
  const existingScheduleIds = new Set(scheduleItems.map(item => item.id));
  const existingWorkDates = new Set(scheduleItems.filter(item => item.locked).map(item => item.date));
  const fixedWork = getPersonalFixedSchedule(transitionStartDate, transitionEndDate)
    .filter(item => item.locked && !existingScheduleIds.has(item.id) && !existingWorkDates.has(item.date));

  const calendar = [...scheduleItems, ...fixedWork];

  return {
    ...state,
    startDate: transitionStartDate,
    endDate: transitionEndDate,
    goals,
    scheduleItems: [...calendar, ...buildWeeklyBlocks(calendar)].sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime)),
    weeklyFocusGoalId: fundId,
    weeklySupportGoalIds: [affiliateId],
    dailyFocusGoalId: fundId,
    dailyFocusDate: null
  };
}
