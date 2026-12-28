import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/shared/utils";
import { Card, CardContent } from "@/components/ui/card";

export function StatCard({
  label, value, icon: Icon, hint, tone = "default",
}: {
  label: string;
  value: string;
  icon: LucideIcon;
  hint?: string;
  tone?: "default" | "success" | "warning" | "danger";
}) {
  // Glossy iOS-style icon tiles (UI only).
  const toneClasses: Record<string, string> = {
    default: "glass-icon-blue",
    success: "glass-icon-green",
    warning: "glass-icon-orange",
    danger: "glass-icon-red",
  };
  return (
    <Card>
      <CardContent className="flex flex-col gap-3 p-4 sm:p-5">
        <div className={cn("glass-icon h-10 w-10 sm:h-11 sm:w-11", toneClasses[tone])}>
          <Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-xl font-bold leading-tight tracking-tight text-slate-900 sm:text-[26px]" title={value}>{value}</p>
          <p className="mt-0.5 text-sm font-medium text-slate-600">{label}</p>
          {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
        </div>
      </CardContent>
    </Card>
  );
}
