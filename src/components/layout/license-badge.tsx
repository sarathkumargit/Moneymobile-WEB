import { getLicense, type License } from "@/lib/admin/license";

// Header pill for shop admins and employees: how many licenses (phones the shop may sell) are left,
// out of how many the super admin gave the shop. Same numbers the New agreement check uses.
export async function LicenseBadge({ shopId }: { shopId: string }) {
  let lic: License;
  try { lic = await getLicense(shopId); } catch { return null; } // never break the header over this
  return <LicensePill lic={lic} />;
}

export function LicensePill({ lic }: { lic: License }) {
  if (lic.limit === null) {
    return (
      <div className="shrink-0 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 sm:text-sm"
        title={`Unlimited licenses · ${lic.used} used`}>
        <span className="lg:hidden">Unlimited</span>
        <span className="hidden lg:inline">Licenses: Unlimited</span>
      </div>
    );
  }
  const out = lic.remaining === 0;
  return (
    <div className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold sm:text-sm ${out ? "border-red-600 bg-red-600 text-white" : "border-red-200 bg-red-50 text-red-700"}`}
      title={out ? "All licenses used. Contact the super admin for more." : `${lic.used} used of ${lic.limit} bought`}>
      <span className="lg:hidden">{lic.remaining}/{lic.limit} left</span>
      <span className="hidden lg:inline">Licenses: {lic.remaining} left of {lic.limit} bought</span>
    </div>
  );
}
