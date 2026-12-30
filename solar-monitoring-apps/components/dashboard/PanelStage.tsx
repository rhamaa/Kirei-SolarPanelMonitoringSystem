"use client";

import dynamic from "next/dynamic";
import { Component, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";

import { wibHour } from "@/lib/kpi/chart-timezone";
import type { HistoryPoint, LatestKpiResponse } from "@/lib/kpi/types";
import { PANEL_STATE_LABEL, panelState, peak, type PanelState } from "@/lib/kpi/view";

import { formatNumber, Reading } from "./Card";

const SolarScene = dynamic(() => import("./SolarScene"), { ssr: false });

/** WebGL can be missing or blocked; the readings around the scene must survive that. */
class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return <p className="grid h-full place-items-center px-6 pt-24 text-center text-sm">3D view needs WebGL, which this browser has turned off.</p>;
  }
}

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function useReducedMotion() {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(REDUCED_MOTION);
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => true,
  );
}

const SKY = {
  day: "bg-[linear-gradient(#b9d6f5,#e4eff9_58%,#dfe5ea_78%,#cfd7dd)] text-[#131a24]",
  dusk: "bg-[linear-gradient(#c3bfe0,#f3cfae_58%,#e3d2c4_78%,#cfc3bb)] text-[#131a24]",
  night: "bg-[linear-gradient(#0d1730,#24355c_58%,#2a3850_78%,#1e293c)] text-white",
};

function skyAt(hour: number): keyof typeof SKY {
  if (hour >= 7 && hour < 17) return "day";
  if (hour >= 5.5 && hour < 18.5) return "dusk";
  return "night";
}

const STATE_DOT: Record<PanelState, string> = {
  producing: "bg-[#17803f]",
  idle: "bg-[#c98500]",
  fault: "bg-[#bb2a20]",
  offline: "bg-[#5c6777]",
};

export function PanelStage(props: {
  deviceId: string;
  latest: LatestKpiResponse | null;
  connected: boolean;
  points: HistoryPoint[];
  className?: string;
}) {
  const { deviceId, latest, connected, points, className } = props;
  const stage = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    if (stage.current) observer.observe(stage.current);
    return () => observer.disconnect();
  }, []);

  const s = latest?.snapshot;
  const state = connected ? panelState(latest) : "offline";
  const watts = s?.mppt_charging_power ?? 0;
  const acWatts = s?.inverter_ac_power ?? 0;
  // The panel's rated power is not in the data, so brightness is relative to the best window shown.
  const reference = Math.max(peak(points, "pvPower") ?? 0, watts, acWatts, 1);
  const hour = latest ? wibHour(Date.parse(latest.asOf)) : 12;

  const readings: Array<[string, number | null | undefined, string]> = [
    ["Panel voltage", s?.mppt_pv_voltage, "V"],
    ["Charging current", s?.mppt_charging_current, "A"],
    ["Battery", s?.mppt_battery_voltage, "V"],
  ];

  return (
    <section
      aria-labelledby="stage-title"
      className={`flex min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-surface ${className ?? ""}`}
    >
      <div
        ref={stage}
        className={`relative min-h-[400px] flex-1 transition-[filter] duration-700 ${SKY[skyAt(hour)]} ${state === "offline" ? "saturate-[0.25]" : ""}`}
      >
        <div
          role="img"
          aria-label={`Solar panel, ${PANEL_STATE_LABEL[state].toLowerCase()}, ${formatNumber(s?.mppt_charging_power, 1)} watts`}
          className="absolute inset-0 cursor-grab active:cursor-grabbing"
        >
          <SceneBoundary>
            <SolarScene
              state={state}
              output={state === "producing" || state === "fault" ? watts / reference : 0}
              load={acWatts / reference}
              hour={hour}
              animate={!reducedMotion}
              paused={!visible}
            />
          </SceneBoundary>
        </div>

        <div className="pointer-events-none absolute inset-x-5 top-5 flex items-start justify-between gap-3">
          <div>
            <h2 id="stage-title" className="text-lg font-semibold">
              {deviceId}
            </h2>
            <p className="mt-1 text-5xl font-semibold tracking-[-0.035em]">
              {formatNumber(s?.mppt_charging_power, 1)}
              <span className="ml-1.5 text-xl font-medium tracking-normal">W</span>
            </p>
            <p className="mt-0.5 text-sm">{state === "offline" && latest?.time ? "last solar reading" : "from the panel now"}</p>
          </div>
          <p className="flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-sm font-semibold text-[#131a24]">
            <span aria-hidden className={`size-2 rounded-full ${STATE_DOT[state]}`} />
            {PANEL_STATE_LABEL[state]}
          </p>
        </div>
      </div>

      <dl className="grid grid-cols-3 divide-x divide-line py-4 text-center">
        {readings.map(([label, value, unit]) => (
          <div key={label} className="px-2">
            <dt className="text-xs text-muted sm:text-sm">{label}</dt>
            <dd className="mt-0.5 text-xl font-semibold">
              <Reading value={value} digits={1} unit={unit} />
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
