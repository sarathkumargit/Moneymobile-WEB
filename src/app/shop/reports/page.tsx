import Link from "next/link";
import { Users, HardDrive, FileText, Wallet, TrendingUp, CheckCircle2, UserX } from "lucide-react";
import { notArchived } from "@/lib/customers/archive";
import { formatSLDate } from "@/lib/shared/srilanka-time";
import { createClient } from "@/lib/supabase/server";
import { StatCard } from "@/components/shared/stat-card";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCurrency } from "@/lib/shared/utils";
import { getDashboardTotals } from "@/lib/billing/dashboard-totals";
export const dynamic = "force-dynamic";
export default async function ReportsPage() {
  const supabase = createClient();
  const [customers, devices, active, completed, totals, topOutstanding] = await Promise.all([
    notArchived((hide) => { const q = supabase.from("customers").select("*", { count: "exact", head: true }); return hide ? q.is("archived_at", null) : q; }),
    supabase.from("devices").select("*", { count: "exact", head: true }),
    supabase.from("installment_agreements").select("*", { count: "exact", head: true }).eq("status", "active"),
    supabase.from("installment_agreements").select("*", { count: "exact", head: true }).eq("status", "completed"),
    getDashboardTotals(supabase),
    supabase.from("installment_agreements").select("id,agreement_code,outstanding_balance, customers(full_name)").eq("status", "active").order("outstanding_balance", { ascending: false }).limit(8),
  ]);
  const { financed, outstanding, collected } = totals;
  const removed = await loadRemovedCustomers(supabase);
  const top = (topOutstanding.data ?? []) as unknown as { id: string; agreement_code: string | null; outstanding_balance: number; customers: { full_name: string } | null }[];
  return (<>
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
      <StatCard label="Customers" value={String(customers.count ?? 0)} icon={Users} />
      <StatCard label="Removed (fully paid)" value={String(removed.length)} icon={UserX} />
      <StatCard label="Devices" value={String(devices.count ?? 0)} icon={HardDrive} />
      <StatCard label="Active agreements" value={String(active.count ?? 0)} icon={FileText} />
      <StatCard label="Completed agreements" value={String(completed.count ?? 0)} icon={CheckCircle2} tone="success" />
      <StatCard label="Total financed" value={formatCurrency(financed)} icon={TrendingUp} />
      <StatCard label="Total collected" value={formatCurrency(collected)} icon={Wallet} tone="success" />
    </div>
    <Card><CardHeader><CardTitle>Highest outstanding balances</CardTitle></CardHeader><CardContent className="p-0">
      {top.length === 0 ? <p className="p-6 text-sm text-muted-foreground">No active agreements.</p> : (
      <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-left text-muted-foreground"><th className="p-4 font-medium">Code</th><th className="p-4 font-medium">Customer</th><th className="p-4 font-medium text-right">Outstanding</th></tr></thead><tbody>
        {top.map((r) => (<tr key={r.id} className="border-b last:border-0"><td className="p-4 font-mono text-xs">{r.agreement_code ?? "—"}</td><td className="p-4 font-medium">{r.customers?.full_name ?? "—"}</td><td className="p-4 text-right font-semibold">{formatCurrency(Number(r.outstanding_balance))}</td></tr>))}
      </tbody></table></div>)}
    </CardContent></Card>
    <p className="text-xs text-muted-foreground">Total outstanding across active agreements: <strong>{formatCurrency(outstanding)}</strong></p>

    <Card><CardHeader><CardTitle>Removed customers (fully paid)</CardTitle></CardHeader><CardContent className="p-0">
      {removed.length === 0 ? <p className="p-6 text-sm text-muted-foreground">No removed customers. Customers deleted after paying in full are kept here with their agreements and payments.</p> : (
      <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-left text-muted-foreground">
        <th className="p-4 font-medium">Customer</th><th className="p-4 font-medium">NIC</th><th className="p-4 font-medium">Phone</th><th className="p-4 font-medium">Agreements</th><th className="p-4 font-medium text-right">Total paid</th><th className="p-4 font-medium">Removed on</th>
      </tr></thead><tbody>
        {removed.map((c) => (<tr key={c.id} className="border-b last:border-0 align-top">
          <td className="p-4 font-medium"><Link href={`/shop/customers/${c.id}`} className="text-primary hover:underline">{c.full_name}</Link></td>
          <td className="p-4 font-mono text-xs text-muted-foreground">{c.national_id ?? "—"}</td>
          <td className="p-4 text-muted-foreground">{c.phone ?? "—"}</td>
          <td className="p-4">{c.agreements.length === 0 ? "—" : c.agreements.map((a) => (
            <div key={a.id} className="text-xs"><Link href={`/shop/evidence/${a.id}`} className="font-mono text-primary hover:underline">{a.agreement_code ?? "agreement"}</Link>{a.phone ? <span className="text-muted-foreground"> · {a.phone}</span> : null}<span className="capitalize text-muted-foreground"> · {a.status}</span></div>
          ))}</td>
          <td className="p-4 text-right font-semibold">{formatCurrency(c.paid)}</td>
          <td className="p-4 text-muted-foreground">{formatSLDate(c.archived_at)}</td>
        </tr>))}
      </tbody></table></div>)}
    </CardContent></Card>
  </>);
}

type Supa = ReturnType<typeof createClient>;
type RemovedCustomer = {
  id: string; full_name: string; national_id: string | null; phone: string | null; archived_at: string;
  paid: number; agreements: { id: string; agreement_code: string | null; status: string; phone: string | null }[];
};
// Customers removed after paying in full (customers.archived_at, migration 0031), with their agreements
// and what they paid (down payments + recorded payments). Empty before the migration has run.
async function loadRemovedCustomers(supabase: Supa): Promise<RemovedCustomer[]> {
  const { data, error } = await supabase.from("customers").select("id,full_name,national_id,phone,archived_at")
    .not("archived_at", "is", null).order("archived_at", { ascending: false }).limit(500);
  if (error || !data || data.length === 0) return [];
  const ids = data.map((c) => c.id as string);
  let agrRes = await supabase.from("installment_agreements").select("id,customer_id,agreement_code,status,deposit,device_model,device_imei").in("customer_id", ids);
  if (agrRes.error) agrRes = await supabase.from("installment_agreements").select("id,customer_id,agreement_code,status,deposit").in("customer_id", ids) as typeof agrRes;
  const { data: pays } = await supabase.from("payment_transactions").select("customer_id,amount").in("customer_id", ids);
  type Agr = { id: string; customer_id: string; agreement_code: string | null; status: string; deposit: number | null; device_model?: string | null; device_imei?: string | null };
  const agrs = (agrRes.data ?? []) as Agr[];
  return data.map((c) => {
    const mine = agrs.filter((a) => a.customer_id === c.id);
    const paid = mine.reduce((t, a) => t + Number(a.deposit || 0), 0)
      + (pays ?? []).filter((p) => p.customer_id === c.id).reduce((t, p) => t + Number(p.amount || 0), 0);
    return {
      id: c.id, full_name: c.full_name, national_id: c.national_id, phone: c.phone, archived_at: c.archived_at, paid,
      agreements: mine.map((a) => ({ id: a.id, agreement_code: a.agreement_code, status: a.status, phone: [a.device_model, a.device_imei].filter(Boolean).join(" ") || null })),
    };
  });
}
