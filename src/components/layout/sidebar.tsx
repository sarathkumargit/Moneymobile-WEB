"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut, Smartphone } from "lucide-react";
import { cn } from "@/lib/shared/utils";
import { navByRole, roleMeta, type Role } from "@/lib/shared/nav";
import { signOut } from "@/lib/auth/auth-actions";

export function Sidebar({ role, userName }: { role: Role; userName: string }) {
  const pathname = usePathname();
  const items = navByRole[role];
  const meta = roleMeta[role];

  return (
    <aside className="sticky top-0 hidden h-screen w-[17rem] shrink-0 p-3 pr-0 md:flex">
      <div className="liquid-glass liquid-glass-strong flex w-full flex-col overflow-hidden rounded-[28px]">
      <div className="flex h-20 items-center gap-3 px-5">
        <div className="glass-icon glass-icon-blue h-11 w-11">
          <Smartphone className="h-5 w-5" />
        </div>
        <div className="leading-tight">
          <p className="text-[17px] font-bold tracking-tight text-[#0A5BC4]">MoneyMobile</p>
          <p className="text-xs text-muted-foreground">{meta.title}</p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2">
        {items.map((item) => {
          const active = pathname === item.href;
          const Icon = item.icon;
          const content = (
            <span
              className={cn(
                "flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-medium transition-all duration-200",
                active
                  ? "nav-pill-active"
                  : "text-slate-700 hover:bg-white/55 hover:text-slate-900 hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]",
                item.soon && "cursor-default opacity-60 hover:bg-transparent hover:text-muted-foreground"
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="flex-1">{item.label}</span>
              {item.soon && (
                <span className="rounded-full bg-white/60 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                  Soon
                </span>
              )}
            </span>
          );
          return item.soon ? (
            <div key={item.href} title="Module coming soon">{content}</div>
          ) : (
            <Link key={item.href} href={item.href}>{content}</Link>
          );
        })}
      </nav>

      <div className="p-3">
        <div className="flex items-center gap-3 rounded-2xl border border-white/60 bg-white/40 px-3 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
          <div className="glass-icon glass-icon-purple h-9 w-9 text-sm font-semibold">
            {userName.charAt(0).toUpperCase()}
          </div>
          <div className="flex-1 leading-tight overflow-hidden">
            <p className="truncate text-sm font-medium">{userName}</p>
            <p className="truncate text-xs text-muted-foreground">{meta.title}</p>
          </div>
        </div>
        <form action={signOut}>
          <button
            type="submit"
            className="mt-1.5 flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-medium text-slate-600 transition-colors hover:bg-white/55 hover:text-slate-900"
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </button>
        </form>
      </div>
      </div>
    </aside>
  );
}
