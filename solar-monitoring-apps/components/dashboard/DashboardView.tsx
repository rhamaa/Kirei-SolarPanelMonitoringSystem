"use client";

import { useState } from "react";

import type { KpiRangePreset } from "@/lib/influx/queries";
import type { LatestKpiResponse } from "@/lib/kpi/types";
import { describeFreshness, energyKwh } from "@/lib/kpi/view";

import { TrendChart } from "./charts";
import type { Series } from "./DashboardClient";

const RANGES: KpiRangePreset[] = ["1h", "6h", "24h", "7d"];
const CARD = "rounded-lg border border-line bg-surface";

function format(value: number | null | undefined, digits: number) {
  return value == null || !Number.isFinite(value) ? "—" : value.toFixed(digits);
}

function Stat(props: { label: string; value: number | null | undefined; unit: string; digits: number; note?: string }) {
  return (
    <div className={`${CARD} px-4 py-3`}>
      <p className="text-xs text-muted">{props.label}</p>
      <p className="mt-1 text-3xl font-semibold">
        {format(props.value, props.digits)}
        <span className="ml-1 text-base font-normal text-muted">{props.unit}</span>
      </p>
      <p className="mt-1 text-xs text-muted">{props.note}</p>
    </div>
  );
}

export function DashboardView(props: {
  deviceId: string;
  /** Returns false when the ID is not acceptable. */
  onDeviceChange: (id: string) => boolean;
  range: KpiRangePreset;
  onRangeChange: (range: KpiRangePreset) => void;
  loading: boolean;
  error: string | null;
  latest: LatestKpiResponse | null;
  series: Series;
}) {
  const { deviceId, onDeviceChange, range, onRangeChange, loading, error, latest, series } = props;
  const [draft, setDraft] = useState(deviceId);
  const [invalid, setInvalid] = useState(false);

  const s = latest?.snapshot;
  const freshness = describeFreshness(latest?.asOf, latest?.values.pv_voltage?.time);
  const fault = s?.mppt_fault_code ?? 0;

  const problem = invalid
    ? "Device ID may only use letters, numbers, “:”, “_” and “-”."
    : error
      ? `${error} Retrying every few seconds.`
      : fault !== 0
        ? `MPPT fault code 0x${fault.toString(16).padStart(4, "0")}. Check the controller manual.`
        : null;

  const readings: Array<[string, number | null | undefined, number, string]> = [
    ["Charging current", s?.mppt_charging_current, 2, "A"],
    ["Load current", s?.mppt_load_current, 2, "A"],
    ["Load power", s?.mppt_load_power, 1, "W"],
    ["AC voltage", s?.inverter_ac_voltage, 1, "V"],
    ["AC current", s?.inverter_ac_current, 3, "A"],
    ["Apparent power", s?.inverter_ac_apparent_power, 1, "VA"],
    ["Power factor", s?.inverter_ac_power_factor, 2, ""],
    ["Frequency", s?.inverter_ac_frequency, 2, "Hz"],
  ];

  return (
    <main className="mx-auto flex max-w-[1440px] flex-col gap-3 p-3 lg:h-dvh lg:min-h-[620px]">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-3">
          <h1 className="text-lg font-semibold">PV Monitor</h1>
          <p role="status" className={`text-sm ${freshness.state === "stale" ? "text-bad" : "text-muted"}`}>
            {loading ? "Loading…" : freshness.label}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setInvalid(!onDeviceChange(draft.trim()));
            }}
          >
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              aria-label="Device ID (press Enter to apply)"
              aria-invalid={invalid}
              autoComplete="off"
              className={`${CARD} h-11 w-52 px-3 text-sm lg:h-9`}
            />
          </form>
          <div role="group" aria-label="Time range" className={`${CARD} flex p-0.5`}>
            {RANGES.map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={r === range}
                onClick={() => onRangeChange(r)}
                className={`h-10 rounded-md px-3 text-sm lg:h-8 ${r === range ? "bg-foreground text-surface" : "text-muted hover:text-foreground"}`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>
      </header>

      {problem ? (
        <p role="alert" className="rounded-lg border border-bad px-3 py-2 text-sm text-bad">
          {problem}
        </p>
      ) : null}

      <section aria-label="Latest readings" className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
        <Stat label="Charging power" value={s?.mppt_charging_power} unit="W" digits={1} />
        <Stat label="AC output" value={s?.inverter_ac_power} unit="W" digits={1} />
        <Stat label="PV voltage" value={s?.mppt_pv_voltage} unit="V" digits={1} />
        <Stat label="Battery voltage" value={s?.mppt_battery_voltage} unit="V" digits={2} />
        <Stat
          label="Inverter energy"
          value={s?.inverter_ac_energy}
          unit="kWh"
          digits={3}
          note={`Charged in ${range}: ${format(energyKwh(series.mppt_charging_power), 2)} kWh (est.)`}
        />
      </section>

      <div className="grid gap-3 lg:min-h-0 lg:flex-[3] lg:grid-cols-[1fr_280px]">
        <TrendChart
          title="Power"
          unit="W"
          range={range}
          fromZero
          lines={[
            { field: "mppt_charging_power", name: "Charging", color: "var(--series-1)", series: series.mppt_charging_power },
            { field: "inverter_ac_power", name: "AC output", color: "var(--series-2)", series: series.inverter_ac_power },
          ]}
        />
        <dl className={`${CARD} flex flex-col justify-between overflow-auto px-4 py-1 text-sm`}>
          {readings.map(([label, value, digits, unit]) => (
            <div key={label} className="flex justify-between gap-3 border-b border-line py-1.5 last:border-b-0">
              <dt className="text-muted">{label}</dt>
              <dd className="tabular-nums">
                {format(value, digits)} <span className="text-muted">{unit}</span>
              </dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="grid gap-3 md:grid-cols-3 lg:min-h-0 lg:flex-[2]">
        <TrendChart
          title="PV voltage"
          unit="V"
          range={range}
          lines={[{ field: "mppt_pv_voltage", name: "PV voltage", color: "var(--series-1)", series: series.mppt_pv_voltage }]}
        />
        <TrendChart
          title="Battery voltage"
          unit="V"
          range={range}
          lines={[{ field: "mppt_battery_voltage", name: "Battery", color: "var(--series-1)", series: series.mppt_battery_voltage }]}
        />
        <TrendChart
          title="AC frequency"
          unit="Hz"
          range={range}
          lines={[{ field: "inverter_ac_frequency", name: "Frequency", color: "var(--series-1)", series: series.inverter_ac_frequency }]}
        />
      </div>
    </main>
  );
}
