import { forwardRef } from "react";
import { cn } from "@/lib/utils";

export const Input = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        "flex h-9 w-full rounded-md border border-ops-line bg-ops-850 px-3 text-sm text-slate-200 placeholder:text-slate-500 focus:border-status-info focus:outline-none",
        className
      )}
      {...props}
    />
  )
);
Input.displayName = "Input";
