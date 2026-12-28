import { Sidebar } from "@/components/layout/sidebar";
import { MobileNav } from "@/components/layout/mobile-nav";
import { FlashToaster } from "@/components/layout/flash-toaster";
import { readFlash } from "@/lib/shared/flash";
import type { Role } from "@/lib/shared/nav";
import { roleMeta } from "@/lib/shared/nav";
import { LicenseBadge } from "@/components/layout/license-badge";

export function DashboardShell({
  role, userName, shopId, children,
}: {
  role: Role;
  userName: string;
  /** Shows the shop's license pill in the header (shop admin and employee dashboards). */
  shopId?: string | null;
  title?: string;
  children: React.ReactNode;
}) {
  const flash = readFlash();
  return (
    <div className="relative flex min-h-screen">
      <div aria-hidden className="liquid-backdrop" />
      <FlashToaster flash={flash} />
      <Sidebar role={role} userName={userName} />
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 px-3 pt-3 sm:px-4">
          <div className="liquid-glass liquid-glass-strong flex h-16 items-center justify-between gap-3 rounded-[22px] px-4 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <MobileNav role={role} userName={userName} />
            <div className="min-w-0">
              <h1 className="truncate text-lg font-bold tracking-tight text-slate-900 sm:text-xl">{roleMeta[role].title}</h1>
              <p className="truncate text-xs text-slate-600">MoneyMobile workspace</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
          {shopId && <LicenseBadge shopId={shopId} />}
          <div className="flex shrink-0 items-center gap-2.5 rounded-full border border-white/60 bg-white/40 py-1 pl-1 pr-1 text-sm text-slate-700 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] sm:pl-4">
            <span className="hidden font-medium lg:inline">{userName}</span>
            <div className="glass-icon glass-icon-blue h-8 w-8 text-sm font-semibold">
              {userName.charAt(0).toUpperCase()}
            </div>
          </div>
          </div>
          </div>
        </header>
        <main className="flex-1 space-y-6 overflow-y-auto p-3 pt-5 sm:p-4 sm:pt-6 lg:px-6">{children}</main>
      </div>
    </div>
  );
}
