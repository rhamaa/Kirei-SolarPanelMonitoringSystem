import type { ReactNode } from "react";

export function Card(props: { title: string; aside?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={`flex min-w-0 flex-col rounded-2xl border border-line bg-surface p-5 ${props.className ?? ""}`}>
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-[15px] font-semibold">{props.title}</h2>
        {props.aside ? <div className="text-sm text-muted">{props.aside}</div> : null}
      </header>
      {props.children}
    </section>
  );
}

export function formatNumber(value: number | null | undefined, digits: number) {
  return value == null || !Number.isFinite(value) ? "–" : value.toFixed(digits);
}

export function Reading(props: { value: number | null | undefined; digits: number; unit: string }) {
  return (
    <span className="whitespace-nowrap">
      {formatNumber(props.value, props.digits)}
      {props.unit ? <span className="ml-1 text-[0.7em] font-medium text-muted">{props.unit}</span> : null}
    </span>
  );
}

export function Swatch({ color }: { color: string }) {
  return <span aria-hidden className="inline-block h-3 w-1 shrink-0 rounded-full" style={{ background: color }} />;
}
