import { useState } from "react";
import { CalendarDays, Check, ChevronLeft, ChevronRight, Circle, Clock3, ListTodo } from "lucide-react";
import type { AppState } from "../types";
import { defaultRows, getBoardCards, moveBoardCard, type BoardCard, type Column } from "../kanban";
import { hasMarchTransitionPlan } from "../marchTransitionPlan";
import { formatDisplayDate } from "../utils";

const columns = [
  { id: "today", label: "Today List", icon: ListTodo, style: "bg-indigo-50/80 text-indigo-800" },
  { id: "wait", label: "Wait List", icon: Clock3, style: "bg-amber-50/80 text-amber-900" },
  { id: "done", label: "Đã xong", icon: Check, style: "bg-emerald-50/80 text-emerald-800" }
] as const;

const vietnamDate = () => new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit"
}).format(new Date());

function shiftDay(value: string, shift: number) {
  const date = new Date(value);
  date.setUTCDate(date.getUTCDate() + shift);
  return date.toISOString().slice(0, 10);
}

export default function KanbanView({ state, onChangeState, onOpenPlan }: {
  state: AppState;
  onChangeState: (value: AppState) => void;
  onOpenPlan: () => void;
}) {
  const [date, setDate] = useState(vietnamDate);
  const [rowFilter, setRowFilter] = useState("");
  const [dragKey, setDragKey] = useState<string | null>(null);
  const cards = getBoardCards(state, date);
  const standardIds = new Set(defaultRows.map(row => row.id));
  const cardRows = new Set(cards.map(card => card.row));
  const rows = [
    ...defaultRows,
    ...state.goals.filter(goal => cardRows.has(goal.id) && !standardIds.has(goal.id)).map(goal => ({ id: goal.id, name: goal.name })),
    ...(cardRows.has("other") ? [{ id: "other", name: "Việc khác" }] : [])
  ];
  const currentFilter = rows.some(row => row.id === rowFilter) ? rowFilter : "";
  const move = (card: BoardCard, column: Column) => {
    if (column !== card.column) onChangeState(moveBoardCard(state, card, column, date));
  };
  const ordinalDate = new Intl.DateTimeFormat("vi-VN", {
    timeZone: "UTC", weekday: "long", day: "2-digit", month: "2-digit", year: "numeric"
  }).format(new Date(date));

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-black capitalize text-slate-950"><CalendarDays className="h-5 w-5 text-indigo-600" />{ordinalDate}</h2>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <button type="button" aria-label="Ngày trước" onClick={() => setDate(shiftDay(date, -1))} className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"><ChevronLeft className="h-4 w-4" /></button>
            <input type="date" aria-label="Ngày hiển thị" value={date} onChange={event => { if (event.target.value && event.target.value.length === 10) setDate(event.target.value); }} className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs font-semibold text-slate-800" />
            <button type="button" aria-label="Ngày sau" onClick={() => setDate(shiftDay(date, 1))} className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"><ChevronRight className="h-4 w-4" /></button>
            <button type="button" onClick={() => setDate(vietnamDate())} className="rounded-lg bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700">Hôm nay</button>
          </div>
        </div>
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
          Hạng mục
          <select value={currentFilter} onChange={event => setRowFilter(event.target.value)} className="max-w-56 rounded-lg border border-slate-200 bg-white px-2 py-2">
            <option value="">Tất cả</option>
            {rows.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
          </select>
        </label>
      </div>

      {!hasMarchTransitionPlan(state) && (
        <button type="button" onClick={onOpenPlan} className="rounded-lg bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-800">Mở kế hoạch đến 31/03/2027 trong Plan Hub</button>
      )}

      {rows.filter(row => !currentFilter || row.id === currentFilter).map(row => (
        <section key={row.id} className="rounded-2xl border border-slate-200 bg-white p-3 sm:p-4">
          <h3 className="mb-3 text-sm font-black text-slate-900">{row.name}</h3>
          <div className="overflow-x-auto pb-1">
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
              {columns.map(column => {
                const visible = cards.filter(card => card.row === row.id && card.column === column.id);
                return (
                  <div key={column.id}
                    onDragOver={event => {
                      if (cards.some(card => card.key === dragKey && card.row === row.id && card.column !== column.id)) event.preventDefault();
                    }}
                    onDrop={event => {
                      event.preventDefault();
                      const card = cards.find(item => item.key === dragKey && item.row === row.id);
                      if (card) move(card, column.id);
                      setDragKey(null);
                    }}
                    className={`min-h-28 rounded-xl border border-transparent p-2.5 ${column.style} ${dragKey && cards.some(card => card.key === dragKey && card.row === row.id && card.column !== column.id) ? "!border-indigo-300" : ""}`}>
                    <h4 className="mb-2 flex items-center gap-1.5 px-1 text-xs font-bold">
                      <column.icon className="h-4 w-4" />{column.label}<span className="ml-auto rounded-md bg-white/80 px-1.5 py-0.5 tabular-nums">{visible.length}</span>
                    </h4>
                    <div className="max-h-[26rem] space-y-2 overflow-y-auto">
                      {visible.map(card => (
                        <article key={card.key} draggable={!card.locked}
                          onDragStart={event => { event.dataTransfer.setData("text/plain", card.key); event.dataTransfer.effectAllowed = "move"; setDragKey(card.key); }}
                          onDragEnd={() => setDragKey(null)}
                          className={`rounded-lg border border-slate-200 bg-white p-2.5 text-slate-800 shadow-sm ${card.locked ? "" : "cursor-grab"}`}>
                          <p className="flex items-start gap-1.5 text-sm font-bold">
                            {card.column === "done" ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" /> : <Circle className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />}
                            <span>{card.title}</span>
                          </p>
                          {card.detail && <p className="mt-1 text-xs leading-relaxed text-slate-600">{card.detail}</p>}
                          <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
                            <span className="text-[11px] font-medium text-slate-500">{[card.date && formatDisplayDate(card.date), card.time].filter(Boolean).join(" · ") || "Chưa có ngày"}</span>
                            {card.locked ? <span className="text-[11px] text-slate-500">Lịch cố định</span> : (
                              <select aria-label={`Chuyển ${card.title}`} value={card.column} onChange={event => move(card, event.target.value as Column)}
                                className="max-w-full rounded-md border border-slate-200 bg-white px-1.5 py-1 text-[11px] font-medium text-slate-700">
                                {columns.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
                              </select>
                            )}
                          </div>
                        </article>
                      ))}
                      {!visible.length && <p className="p-2 text-xs text-slate-500">Chưa có việc</p>}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      ))}
    </section>
  );
}
