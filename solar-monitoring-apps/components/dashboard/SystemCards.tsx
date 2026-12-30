import { BATTERY_OVER_VOLTAGE_V, CHARGING_STATUS, INVERTER_LIMITS } from "@/lib/influx/influx-schema";
import { formatTooltipTime } from "@/lib/kpi/chart-timezone";
import type { DeviceSnapshot, LatestKpiResponse } from "@/lib/kpi/types";
import { activeFaults, inverterAlerts, powerBalance } from "@/lib/kpi/view";

import { Card, Reading, Swatch } from "./Card";

function chargingMode(s: DeviceSnapshot | undefined) {
  if (s?.charging_status == null) return "–";
  return CHARGING_STATUS[s.charging_status] ?? `Unknown (${s.charging_status})`;
}

export function BalanceCard({ snapshot, className }: { snapshot: DeviceSnapshot | undefined; className?: string }) {
  const balance = snapshot ? powerBalance(snapshot) : null;
  const discharging = balance != null && balance.battery < 0;

  const parts = !balance
    ? []
    : discharging
      ? [
          { name: "Solar", watts: balance.solar, color: "var(--solar)" },
          { name: "From battery", watts: -balance.battery, color: "var(--battery)" },
        ]
      : [
          { name: "Into battery", watts: balance.battery, color: "var(--battery)" },
          { name: "AC output", watts: balance.ac, color: "var(--ac)" },
          { name: "DC load", watts: balance.dc, color: "var(--muted)" },
        ];
  const total = parts.reduce((sum, p) => sum + p.watts, 0);

  return (
    <Card title={discharging ? "What powers the loads" : "Where solar power goes"} className={className}>
      <div aria-hidden className="mt-4 flex h-5 gap-0.5 overflow-hidden rounded-md bg-track">
        {total > 0
          ? parts
              .filter((p) => p.watts > 0)
              .map((p) => (
                <div
                  key={p.name}
                  className="hatched min-w-1 rounded-[5px] transition-[flex-grow] duration-700 motion-reduce:transition-none"
                  style={{ flex: `${p.watts} 1 0`, backgroundColor: p.color }}
                />
              ))
          : null}
      </div>
      {parts.length ? (
        <dl className="mt-2 text-sm">
          {parts.map((p) => (
            <div key={p.name} className="flex items-center gap-2.5 border-b border-line py-2.5">
              <Swatch color={p.color} />
              <dt className="flex-1">
                {p.name}
                <span className="ml-2 text-muted">{total > 0 ? Math.round((p.watts / total) * 100) : 0}%</span>
              </dt>
              <dd className="font-semibold">
                <Reading value={p.watts} digits={1} unit="W" />
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="mt-4 text-sm text-muted">Needs both a controller and an inverter reading.</p>
      )}
      <p className="mt-2 text-xs text-muted">Battery share is calculated and includes inverter losses.</p>

      <h3 className="mt-5 text-[15px] font-semibold lg:mt-auto lg:pt-5">Battery</h3>
      <dl className="mt-3 grid grid-cols-[1fr_1fr_1.4fr] divide-x divide-line rounded-xl border border-line py-3 text-center">
        <div className="px-2">
          <dt className="text-xs text-muted">Voltage</dt>
          <dd className="mt-1 text-lg font-semibold">
            <Reading value={snapshot?.mppt_battery_voltage} digits={1} unit="V" />
          </dd>
        </div>
        <div className="px-2">
          <dt className="text-xs text-muted">Charging</dt>
          <dd className="mt-1 text-lg font-semibold">
            <Reading value={snapshot?.mppt_charging_current} digits={1} unit="A" />
          </dd>
        </div>
        <div className="px-2">
          <dt className="text-xs text-muted">Mode</dt>
          <dd className="mt-1.5 text-sm font-semibold">{chargingMode(snapshot)}</dd>
        </div>
      </dl>
    </Card>
  );
}

const ARC = "M 16 100 A 84 84 0 0 1 184 100";

function PowerGauge({ watts }: { watts: number | null | undefined }) {
  const share = Math.min(1, Math.max(0, (watts ?? 0) / INVERTER_LIMITS.maxPower));
  return (
    <div
      className="relative mx-auto w-full max-w-[260px]"
      role="meter"
      aria-label="AC output power"
      aria-valuemin={0}
      aria-valuemax={INVERTER_LIMITS.maxPower}
      aria-valuenow={watts ?? 0}
      aria-valuetext={watts == null ? "No reading" : `${watts.toFixed(1)} watts`}
    >
      <svg viewBox="0 0 200 116" className="w-full" aria-hidden>
        <path d={ARC} pathLength={100} fill="none" stroke="var(--track)" strokeWidth={14} strokeLinecap="round" />
        {watts ? (
          <path
            d={ARC}
            pathLength={100}
            fill="none"
            stroke="var(--ac)"
            strokeWidth={14}
            strokeLinecap="round"
            strokeDasharray={`${Math.max(0.1, share * 100)} 200`}
            className="transition-[stroke-dasharray] duration-700 motion-reduce:transition-none"
          />
        ) : null}
      </svg>
      <p className="absolute inset-x-0 bottom-5 text-center text-3xl font-semibold tracking-tight">
        <Reading value={watts} digits={1} unit="W" />
      </p>
      <p className="flex justify-between px-1 text-xs text-muted">
        <span>0 W</span>
        <span>limit {INVERTER_LIMITS.maxPower} W</span>
      </p>
    </div>
  );
}

export function InverterCard({ snapshot: s, className }: { snapshot: DeviceSnapshot | undefined; className?: string }) {
  const readings: Array<[string, number | null | undefined, number, string]> = [
    ["Voltage", s?.inverter_ac_voltage, 1, "V"],
    ["Current", s?.inverter_ac_current, 2, "A"],
    ["Frequency", s?.inverter_ac_frequency, 1, "Hz"],
    ["Power factor", s?.inverter_ac_power_factor, 2, ""],
    ["Apparent power", s?.inverter_ac_apparent_power, 1, "VA"],
    ["Energy meter", s?.inverter_ac_energy, 2, "kWh"],
  ];

  return (
    <Card title="Inverter output" className={className}>
      <div className="mt-4 grid flex-1 items-center gap-6 sm:grid-cols-[minmax(200px,260px)_1fr]">
        <PowerGauge watts={s?.inverter_ac_power} />
        <dl className="grid grid-cols-2 gap-x-6 gap-y-5 md:grid-cols-3">
          {readings.map(([label, value, digits, unit]) => (
            <div key={label}>
              <dt className="text-sm text-muted">{label}</dt>
              <dd className="mt-0.5 text-xl font-semibold">
                <Reading value={value} digits={digits} unit={unit} />
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </Card>
  );
}

function wifiQuality(rssi: number) {
  if (rssi >= -60) return "strong";
  if (rssi >= -70) return "good";
  if (rssi >= -80) return "weak";
  return "very weak";
}

export function HealthCard({ latest, className }: { latest: LatestKpiResponse | null; className?: string }) {
  const s = latest?.snapshot;
  const faults = activeFaults(s?.mppt_fault_code);
  const alerts = s ? inverterAlerts(s) : [];

  const rows: Array<{ label: string; value: string; bad?: boolean }> = [
    {
      label: "Charge controller",
      value: s?.mppt_fault_code == null ? "–" : faults.length ? faults.join(", ") : "No faults",
      bad: faults.length > 0,
    },
    {
      label: "Inverter meter",
      value: !s
        ? "–"
        : s.inverter_ac_voltage == null
          ? s.inverter_valid
            ? "Last reading was corrupt"
            : "No reading"
          : alerts.join(", ") || "Within limits",
      bad: s != null && (s.inverter_ac_voltage == null || alerts.length > 0),
    },
    { label: "Battery limit", value: `Over voltage at ${BATTERY_OVER_VOLTAGE_V} V` },
    { label: "WiFi signal", value: s?.wifi_rssi == null ? "–" : `${s.wifi_rssi} dBm, ${wifiQuality(s.wifi_rssi)}` },
    { label: "Last data", value: latest?.time ? formatTooltipTime(Date.parse(latest.time)) : "–" },
  ];

  return (
    <Card title="System health" className={className}>
      <dl className="mt-2 flex flex-1 flex-col justify-between text-sm">
        {rows.map((row) => (
          <div key={row.label} className="flex justify-between gap-6 border-b border-line py-2.5 last:border-b-0">
            <dt className="shrink-0 text-muted">{row.label}</dt>
            <dd className={`text-right font-medium ${row.bad ? "text-bad" : ""}`}>{row.value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
