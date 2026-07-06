import { cn } from "@/lib/utils";

export function Badge({
  className,
  color,
  children,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { color?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded border px-2 py-0.5 font-mono text-[11px] font-medium uppercase tracking-wide",
        className
      )}
      style={
        color
          ? { color, borderColor: `${color}55`, backgroundColor: `${color}14` }
          : undefined
      }
      {...props}
    >
      {children}
    </span>
  );
}
