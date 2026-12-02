import "server-only";

export type ScheduleRow = {
  id: string; seq: number; due_date: string; due_at?: string | null; amount: number; paid: number; status: string;
};

// The exact moment an installment is due: the date+time (due_at) when set, else the date at midnight.
function dueMoment(row: { due_date: string; due_at?: string | null }): Date {
  if (row.due_at) { const d = new Date(row.due_at); if (!isNaN(d.getTime())) return d; }
  return new Date(row.due_date + "T00:00:00");
}

// A row is overdue when its due date (+ grace days) has passed and it isn't fully paid.
export function isOverdue(row: { due_date: string; due_at?: string | null; status: string }, graceDays: number, now = new Date()): boolean {
  if (row.status === "paid") return false;
  const due = dueMoment(row);
  due.setDate(due.getDate() + (graceDays || 0));
  return now.getTime() > due.getTime();
}

// Display status for one installment row (what the customer page shows).
export function rowDisplayStatus(row: { due_date: string; due_at?: string | null; status: string }, graceDays: number, now = new Date()): "paid" | "partial" | "overdue" | "due" | "upcoming" {
  if (row.status === "paid") return "paid";
  if (isOverdue(row, graceDays, now)) return "overdue";
  if (row.status === "partial") return "partial";
  const due = dueMoment(row);
  const soon = new Date(now); soon.setDate(soon.getDate() + 7);
  return due.getTime() <= soon.getTime() ? "due" : "upcoming";
}

// The agreement's outstanding_balance is the source of truth for money received. Each row's paid
// amount and status is worked out from it (money received = total_repayment - outstanding_balance,
// spread oldest installment first), so a row that was wrongly marked "paid" (a payment counted twice,
// a database trigger, a manual edit) can never stop the overdue lock or hide money still owed.
// Rows are allocated in the order given — pass them sorted by seq. Returns new row objects; when the
// agreement totals are missing it returns the rows unchanged.
export function reconcileRows<T extends { amount: number | string | null; paid?: number | string | null; status: string }>(
  rows: T[], totalRepayment: number | string | null | undefined, outstanding: number | string | null | undefined,
): T[] {
  const total = Number(totalRepayment);
  const owed = Number(outstanding);
  if (totalRepayment == null || outstanding == null || !isFinite(total) || !isFinite(owed) || total <= 0) return rows;
  let left = Math.max(0, Math.round((total - Math.max(0, owed)) * 100) / 100);
  if (owed <= 0) left = Number.POSITIVE_INFINITY; // fully paid: every row is paid
  return rows.map((r) => {
    const amt = Math.round(Number(r.amount || 0) * 100) / 100;
    const pay = Math.min(amt, left);
    left = left === Number.POSITIVE_INFINITY ? left : Math.round((left - pay) * 100) / 100;
    const status = pay >= amt - 0.001 ? "paid" : pay > 0 ? "partial" : (r.status === "paid" || r.status === "partial" ? "pending" : r.status);
    return { ...r, paid: Math.round(pay * 100) / 100, status };
  });
}

// Spreads a cash payment across the schedule, oldest installment first. Returns the per-row
// updates to apply. A row becomes 'paid' once its full amount is covered, else 'partial'.
export function allocatePayment(rows: ScheduleRow[], amount: number): { id: string; paid: number; status: string }[] {
  let left = Math.round(amount * 100) / 100;
  const updates: { id: string; paid: number; status: string }[] = [];
  for (const r of [...rows].sort((a, b) => a.seq - b.seq)) {
    if (left <= 0) break;
    const owed = Math.round((Number(r.amount) - Number(r.paid)) * 100) / 100;
    if (owed <= 0) continue;
    const pay = Math.min(owed, left);
    const newPaid = Math.round((Number(r.paid) + pay) * 100) / 100;
    updates.push({ id: r.id, paid: newPaid, status: newPaid >= Number(r.amount) - 0.001 ? "paid" : "partial" });
    left = Math.round((left - pay) * 100) / 100;
  }
  return updates;
}

export function countOverdue(rows: { due_date: string; due_at?: string | null; status: string }[], graceDays: number, now = new Date()): number {
  return rows.filter((r) => isOverdue(r, graceDays, now)).length;
}

// Every unpaid installment's own lock moment (due time + grace days), earliest first. The phone keeps
// these so it locks itself month after month with no internet, not only for the first unpaid month.
export function overdueMoments(rows: { due_date: string; due_at?: string | null; status: string }[], graceDays: number): number[] {
  const out: number[] = [];
  for (const r of rows) {
    if (r.status === "paid") continue;
    const at = dueMoment(r);
    at.setDate(at.getDate() + (graceDays || 0));
    out.push(at.getTime());
  }
  return out.sort((a, b) => a - b);
}

// The earliest moment any unpaid installment becomes overdue (due time + grace days), or null when
// nothing is unpaid. Uses the SAME rule as isOverdue(), so the phone can lock itself at the exact
// moment the server would — even while it has no internet.
export function firstOverdueAt(rows: { due_date: string; due_at?: string | null; status: string }[], graceDays: number): Date | null {
  let first: Date | null = null;
  for (const r of rows) {
    if (r.status === "paid") continue;
    const at = dueMoment(r);
    at.setDate(at.getDate() + (graceDays || 0));
    if (!first || at.getTime() < first.getTime()) first = at;
  }
  return first;
}
