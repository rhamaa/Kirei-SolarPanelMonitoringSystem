"use client";

import { useState } from "react";

import { KPI_RANGES, type KpiRangePreset } from "@/lib/influx/queries";
import type { DailyResponse, HistoryResponse, LatestKpiResponse } from "@/lib/kpi/types";
import { activeFaults, describeFreshness, DEVICE_ID_PATTERN, energyKwh, inverterAlerts } from "@/lib/kpi/view";

import { Card, Reading, Swatch } from "./Card";
import { DailyChart, PowerChart, VoltageChart } from "./charts";
import { PanelStage } from "./PanelStage";
import { BalanceCard, HealthCard, InverterCard } from "./SystemCards";
import { ThemeToggle } from "./ThemeToggle";
import { usePolled } from "./use-polled";

/** The firmware writes every 5 s; averages and days move far slower. */
const LATEST_MS = 5_000;
const HISTORY_MS = 60_000;
const DAILY_MS = 300_000;

const RANGE_LABEL: Record<KpiRangePreset, string> = {
  "1h": "last hour",
  "6h": "last 6 hours",
  "24h": "last 24 hours",
  "7d": "last 7 days",
};

function urls(deviceId: string, range: KpiRangePreset) {
  const device = `device_id=${encodeURIComponent(deviceId)}`;
  return {
    latest: `/api/kpi/latest?${device}`,
    history: `/api/kpi/history?${device}&range=${range}`,
    daily: `/api/kpi/daily?${device}`,
  };
}

function RangePicker({ value, onChange }: { value: KpiRangePreset; onChange: (range: KpiRangePreset) => void }) {
  return (
    <div role="group" aria-label="Time range" className="flex rounded-full bg-track p-1">
      {KPI_RANGES.map((range) => (
        <button
          key={range}
          type="button"
          aria-pressed={range === value}
          onClick={() => onChange(range)}
          className={`h-10 min-w-14 cursor-pointer rounded-full px-4 text-sm font-medium transition-colors ${
            range === value ? "bg-[#2f62f0] text-white" : "text-muted hover:text-foreground"
          }`}
        >
          {range}
        </button>
      ))}
    </div>
  );
}

function DeviceForm({ deviceId, onApply }: { deviceId: string; onApply: (id: string) => void }) {
  const [draft, setDraft] = useState(deviceId);
  const [invalid, setInvalid] = useState(false);

  return (
    <form
      className="relative"
      onSubmit={(e) => {
        e.preventDefault();
        const id = draft.trim();
        const ok = DEVICE_ID_PATTERN.test(id);
        setInvalid(!ok);
        if (ok) onApply(id);
      }}
    >
      <input
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        aria-label="Device ID"
        aria-invalid={invalid}
        aria-describedby={invalid ? "device-error" : undefined}
        autoComplete="off"
        spellCheck={false}
        className={`h-11 w-52 rounded-full md:w-44 lg:w-52 border bg-surface pl-4 pr-16 text-sm ${invalid ? "border-bad" : "border-line"}`}
      />
      <button
        type="submit"
        className="absolute inset-y-1 right-1 cursor-pointer rounded-full px-3 text-sm font-semibold text-solar hover:bg-track"
      >
        Show
      </button>
      {invalid ? (
        <p id="device-error" role="alert" className="absolute right-0 top-full z-10 mt-1 w-64 rounded-lg bg-bad-soft px-3 py-2 text-xs text-bad">
          Use only letters, numbers, colons, underscores and hyphens.
        </p>
      ) : null}
    </form>
  );
}

export function Dashboard(props: {
  defaultDeviceId: string;
  defaultRange: KpiRangePreset;
  initial: { latest: LatestKpiResponse | null; history: HistoryResponse | null; daily: DailyResponse | null };
}) {
  const { defaultDeviceId, defaultRange, initial } = props;
  const [deviceId, setDeviceId] = useState(defaultDeviceId);
  const [range, setRange] = useState(defaultRange);

  const first = urls(defaultDeviceId, defaultRange);
  const url = urls(deviceId, range);
  const latest = usePolled<LatestKpiResponse>(url.latest, LATEST_MS, { url: first.latest, data: initial.latest });
  const history = usePolled<HistoryResponse>(url.history, HISTORY_MS, { url: first.history, data: initial.history });
  const daily = usePolled<DailyResponse>(url.daily, DAILY_MS, { url: first.daily, data: initial.daily });

  const snapshot = latest.data?.snapshot;
  const points = history.data?.points ?? [];
  const freshness = describeFreshness(latest.data?.asOf, latest.data?.time);
  const live = freshness.state === "live" && !latest.failed;

  const problems = [
    ...(latest.failed ? ["InfluxDB could not be read. Values shown are the last ones received; trying again every 5 seconds."] : []),
    ...activeFaults(snapshot?.mppt_fault_code).map((name) => `Charge controller fault: ${name}.`),
    ...(snapshot ? inverterAlerts(snapshot).map((alert) => `${alert}.`) : []),
  ];

  const chartState = (loading: boolean) => `mt-3 min-h-0 flex-1 transition-opacity ${loading ? "opacity-40" : ""}`;

  return (
    <main className="mx-auto max-w-[1480px] p-3 sm:p-5">
      <div className="rounded-3xl bg-shell p-4 sm:p-6">
        <header className="grid items-center gap-3 md:grid-cols-[1fr_auto_1fr]">
          <div className="flex items-center gap-3">
            <svg viewBox="0 0 40 40" className="size-10 shrink-0" aria-hidden>
              <circle cx="20" cy="20" r="20" fill="#2f62f0" />
              <path d="M13 12h17l-4.5 16H8.5z" fill="#fff" />
              <path d="M10.8 20h17M18.7 12l-4.5 16M24.6 12l-4.5 16" stroke="#2f62f0" strokeWidth="1.6" />
            </svg>
            <div>
              <h1 className="text-xl font-semibold leading-tight tracking-tight">PV Monitor</h1>
              <p role="status" className={`text-sm ${live || latest.loading ? "text-muted" : "text-bad"}`}>
                {latest.loading ? "Loading…" : latest.failed ? "Connection lost" : freshness.label}
              </p>
            </div>
          </div>
          <RangePicker value={range} onChange={setRange} />
          <div className="flex items-center gap-2 md:justify-self-end">
            <DeviceForm deviceId={deviceId} onApply={setDeviceId} />
            <ThemeToggle />
          </div>
        </header>

        {problems.length ? (
          <ul role="alert" className="mt-4 space-y-1 rounded-xl bg-bad-soft px-4 py-3 text-sm font-medium text-bad">
            {problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        ) : null}

        <div className="mt-5 grid gap-4 lg:grid-cols-12">
          <PanelStage
            deviceId={deviceId}
            latest={latest.data}
            connected={!latest.failed}
            points={points}
            className="lg:col-span-6 xl:col-span-5"
          />

          <Card title="Power" aside={RANGE_LABEL[range]} className="h-[420px] lg:col-span-6 lg:h-auto xl:col-span-7">
            <dl className="mt-3 flex flex-wrap gap-x-10 gap-y-3">
              {(
                [
                  ["Solar energy", "pvPower", "var(--solar)"],
                  ["AC output energy", "acPower", "var(--ac)"],
                ] as const
              ).map(([label, key, color]) => (
                <div key={key}>
                  <dt className="flex items-center gap-2 text-sm text-muted">
                    <Swatch color={color} />
                    {label}
                  </dt>
                  <dd className="mt-0.5 text-2xl font-semibold tracking-tight">
                    <Reading value={energyKwh(points, key)} digits={2} unit="kWh" />
                  </dd>
                </div>
              ))}
            </dl>
            <div className={chartState(history.loading)}>
              <PowerChart points={points} range={range} />
            </div>
          </Card>

          <BalanceCard snapshot={snapshot} className="lg:col-span-6 xl:col-span-4" />

          <Card title="Energy per day" aside="kWh" className="h-[380px] lg:col-span-6 lg:h-auto lg:min-h-[380px] xl:col-span-4">
            <div className="mt-3 flex gap-5 text-sm text-muted">
              <span className="flex items-center gap-2">
                <Swatch color="var(--solar)" /> Solar
              </span>
              <span className="flex items-center gap-2">
                <Swatch color="var(--ac)" /> AC output
              </span>
            </div>
            <div className={chartState(daily.loading)}>
              <DailyChart days={daily.data?.days ?? []} />
            </div>
          </Card>

          <Card title="Voltage" aside={RANGE_LABEL[range]} className="h-[420px] lg:col-span-12 xl:col-span-4 xl:h-auto">
            {(
              [
                ["Panel", "pvVoltage", "var(--solar)"],
                ["Battery", "batteryVoltage", "var(--battery)"],
              ] as const
            ).map(([name, field, color]) => (
              <div key={field} className="mt-4 flex min-h-0 flex-1 flex-col">
                <h3 className="flex items-center gap-2 text-sm text-muted">
                  <Swatch color={color} /> {name}
                </h3>
                <div className={chartState(history.loading)}>
                  <VoltageChart points={points} range={range} field={field} name={name} color={color} />
                </div>
              </div>
            ))}
          </Card>

          <InverterCard snapshot={snapshot} className="lg:col-span-7" />
          <HealthCard latest={latest.data} className="lg:col-span-5" />
        </div>
      </div>
    </main>
  );
}
