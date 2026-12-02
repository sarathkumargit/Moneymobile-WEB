import "server-only";
import { reconcileRows } from "@/lib/billing/schedule";

type Admin = ReturnType<typeof import("@/lib/supabase/admin").createAdminClient>;
export type SyncedRow = { id: string; seq: number; due_date: string; due_at?: string | null; amount: number; paid: number; status: string };

/** Makes every installment row's paid amount and status match the agreement balance (see
 *  reconcileRows) and saves any row that was wrong. Returns the corrected rows (by seq), or null when
 *  the agreement or the needed columns are missing — callers then keep their old behaviour. */
export async function syncScheduleRows(admin: Admin, agreementId: string): Promise<SyncedRow[] | null> {
  const { data: a } = await admin.from("installment_agreements").select("total_repayment,outstanding_balance").eq("id", agreementId).maybeSingle();
  if (!a) return null;
  let res = await admin.from("installment_schedules").select("id,seq,due_date,due_at,amount,paid,status").eq("agreement_id", agreementId).order("seq", { ascending: true });
  if (res.error) res = await admin.from("installment_schedules").select("id,seq,due_date,amount,paid,status").eq("agreement_id", agreementId).order("seq", { ascending: true }) as typeof res;
  if (res.error || !res.data) return null;
  const stored = res.data as SyncedRow[];
  const fixed = reconcileRows(stored, (a as { total_repayment?: number | null }).total_repayment, (a as { outstanding_balance?: number | null }).outstanding_balance);
  for (let i = 0; i < fixed.length; i++) {
    const was = stored[i], now = fixed[i];
    if (Math.abs(Number(was.paid || 0) - Number(now.paid)) > 0.005 || was.status !== now.status) {
      const { error } = await admin.from("installment_schedules").update({ paid: now.paid, status: now.status }).eq("id", now.id);
      if (error) console.warn("[schedule-sync] could not correct row", now.id, error.message);
    }
  }
  return fixed;
}
