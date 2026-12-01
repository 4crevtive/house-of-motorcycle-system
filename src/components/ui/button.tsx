import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium cursor-pointer transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 disabled:cursor-not-allowed [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-[linear-gradient(135deg,#ff9a3d_0%,#eb6408_48%,#c94d00_100%)] text-primary-foreground shadow-[0_14px_30px_-16px_rgba(235,100,8,0.95),inset_0_1px_0_rgba(255,247,240,0.28)] hover:brightness-110 hover:shadow-[0_18px_36px_-16px_rgba(235,100,8,1),inset_0_1px_0_rgba(255,247,240,0.28)] active:brightness-95",
        destructive:
          "bg-[linear-gradient(135deg,#e35d5d_0%,#c0392b_100%)] text-destructive-foreground shadow-[0_14px_30px_-16px_rgba(192,57,43,0.85)] hover:brightness-110 active:brightness-95",
        outline:
          "border border-white/[0.12] bg-white/[0.04] text-foreground shadow-none hover:border-brand/35 hover:bg-white/[0.08]",
        secondary: "bg-white/[0.06] text-foreground shadow-none hover:bg-white/[0.1]",
        ghost: "text-foreground/85 hover:bg-white/[0.06] hover:text-foreground",
        link: "text-brand-light underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 px-4 py-2",
        sm: "h-8 rounded-md px-3 text-xs",
        lg: "h-10 rounded-lg px-8",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
