import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold backdrop-blur-sm transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
  {
    variants: {
      variant: {
        default:
          "border-white/25 bg-primary/92 text-primary-foreground shadow-sm shadow-primary/20 hover:bg-primary",
        secondary:
          "border-border/70 bg-secondary/75 text-secondary-foreground hover:bg-secondary/90",
        destructive:
          "border-white/20 bg-destructive/92 text-destructive-foreground shadow-sm hover:bg-destructive",
        outline: "border-border/80 bg-card/45 text-foreground hover:bg-card/70",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>, VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
