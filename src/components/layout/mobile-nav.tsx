"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut, Menu, X, Smartphone } from "lucide-react";
import { cn } from "@/lib/shared/utils";
import { navByRole, roleMeta, type Role } from "@/lib/shared/nav";
import { signOut } from "@/lib/auth/auth-actions";

/**
 * Mobile navigation drawer. The desktop <Sidebar> is hidden below md, so on a phone this
 * hamburger (shown only below md) opens the same nav as a slide-in overlay. Without it there
 * was no way to move between pages on a phone.
 */
export function MobileNav({ role, userName }: { role: Role; userName: string }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const items = navByRole[role];
  const meta = roleMeta[role];

  // Close when the route changes (a link was tapped).
  useEffect(() => { setOpen(false); }, [pathname]);

  // Lock background scroll while the drawer is open.
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [open]);

  return (
    <div className="md:hidden">
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open menu"
        className="btn-glass flex h-10 w-10 items-center justify-center rounded-full border border-white/70 bg-white/50 text-slate-800"
      >
        <Menu className="h-5 w-5" />
      </button>

      {open && (
        <div className="fixed inset-0 z-50">
          <div className="absolute inset-0 bg-slate-900/20 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <aside className="liquid-glass liquid-glass-strong absolute inset-y-2 left-2 flex w-72 max-w-[82%] flex-col overflow-hidden rounded-[26px]">
            <div className="flex h-20 items-center justify-between gap-2 px-4">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="glass-icon glass-icon-blue h-10 w-10">
                  <Smartphone className="h-5 w-5" />
                </div>
                <div className="min-w-0 leading-tight">
                  <p className="truncate font-bold tracking-tight text-[#0A5BC4]">MoneyMobile</p>
                  <p className="truncate text-xs text-muted-foreground">{meta.title}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close menu"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/50 text-slate-600 hover:bg-white/80"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
              {items.map((item) => {
                const active = pathname === item.href;
                const Icon = item.icon;
                const content = (
                  <span
                    className={cn(
                      "flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-medium transition-all duration-200",
                      active
                        ? "nav-pill-active"
                        : "text-slate-700 hover:bg-white/60 hover:text-slate-900",
                      item.soon && "cursor-default opacity-60"
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="flex-1">{item.label}</span>
                    {item.soon && (
                      <span className="rounded-full bg-white/60 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">Soon</span>
                    )}
                  </span>
                );
                return item.soon ? (
                  <div key={item.href}>{content}</div>
                ) : (
                  <Link key={item.href} href={item.href} onClick={() => setOpen(false)}>{content}</Link>
                );
              })}
            </nav>

            <div className="p-3">
              <div className="flex items-center gap-3 rounded-2xl border border-white/60 bg-white/45 px-3 py-2.5">
                <div className="glass-icon glass-icon-purple h-9 w-9 text-sm font-semibold">
                  {userName.charAt(0).toUpperCase()}
                </div>
                <div className="flex-1 overflow-hidden leading-tight">
                  <p className="truncate text-sm font-medium">{userName}</p>
                  <p className="truncate text-xs text-muted-foreground">{meta.title}</p>
                </div>
              </div>
              <form action={signOut}>
                <button
                  type="submit"
                  className="mt-1.5 flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-medium text-slate-600 hover:bg-white/60 hover:text-slate-900"
                >
                  <LogOut className="h-4 w-4" />
                  Sign out
                </button>
              </form>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
