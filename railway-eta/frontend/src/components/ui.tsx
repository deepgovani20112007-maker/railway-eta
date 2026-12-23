import type { ReactNode } from "react";
import { STATUS_CLASS, STATUS_LABEL } from "../lib/format";
import { useUi } from "../store/ui";
import type { Status } from "../types";

export const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(" ");

export function StatusBadge({ status }: { status: Status }) {
  return (
    <span className={cx("inline-flex items-center rounded border px-2 py-0.5 text-xs font-medium", STATUS_CLASS[status])}>
      {STATUS_LABEL[status]}
    </span>
  );
}

export const Skeleton = ({ className = "h-4 w-full" }: { className?: string }) => (
  <div className={cx("animate-pulse rounded bg-line/60", className)} aria-hidden="true" />
);

export function EmptyState({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center gap-2 px-6 py-12 text-center">
      <p className="font-display text-xl font-semibold">{title}</p>
      {hint && <p className="max-w-md text-sm text-muted">{hint}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="card flex flex-col items-center gap-2 border-bad/50 px-6 py-10 text-center">
      <p className="font-display text-xl font-semibold text-bad">Could not load data</p>
      <p className="text-sm text-muted">{message}. Check that the gateway is running on port 8080.</p>
      {onRetry && <button className="btn" onClick={onRetry}>Try again</button>}
    </div>
  );
}

export function Banner({ tone, children }: { tone: "warn" | "bad" | "info"; children: ReactNode }) {
  const cls = tone === "bad" ? "border-bad/60 bg-bad/10 text-bad" : tone === "warn" ? "border-warn/60 bg-warn/10 text-warn"
    : "border-accent/60 bg-accent/10 text-accent";
  return <div role="status" className={cx("rounded border px-3 py-2 text-sm font-medium", cls)}>{children}</div>;
}

export function Spinner() {
  return <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-line border-t-accent" aria-label="Loading" />;
}

export function usePalette() {
  const theme = useUi((s) => s.theme);
  return theme === "dark"
    ? { ink: "#e2e8ee", muted: "#8796a5", line: "#293540", panel: "#141b22", accent: "#5cb8e8", ok: "#3fbf7f", warn: "#f5a524", bad: "#ef5350" }
    : { ink: "#161e26", muted: "#606f7e", line: "#d4dbe2", panel: "#ffffff", accent: "#0a78b4", ok: "#158c55", warn: "#b06900", bad: "#c82d2d" };
}
