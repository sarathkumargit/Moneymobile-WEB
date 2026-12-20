import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/shared/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold backdrop-blur-md",
  {
    variants: {
      variant: {
        default: "border-[#0A7AFF]/20 bg-[#0A7AFF]/10 text-[#0060DF]",
        success: "border-emerald-500/25 bg-emerald-400/20 text-emerald-800",
        warning: "border-amber-500/25 bg-amber-400/20 text-amber-800",
        danger: "border-red-500/25 bg-red-400/15 text-red-700",
        neutral: "border-white/70 bg-white/55 text-slate-700",
        outline: "text-foreground",
      },
    },
    defaultVariants: { variant: "default" },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  // <span>, not <div>: badges sit inside lines of text (<p>), where a <div> is invalid HTML and
  // breaks React hydration ("<div> cannot be a descendant of <p>").
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
