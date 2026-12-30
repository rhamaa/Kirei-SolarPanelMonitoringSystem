import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import { Dashboard } from "@/components/dashboard/Dashboard";
import { DashboardSkeleton } from "@/components/dashboard/DashboardSkeleton";
import type { KpiRangePreset } from "@/lib/influx/queries";
import { readDaily, readHistory, readLatest } from "@/lib/influx/telemetry";

export const metadata: Metadata = { title: "Dashboard" };

async function readConfig(): Promise<{ deviceId: string; range: KpiRangePreset } | null> {
  try {
    const { env } = await import("@/lib/env");
    return { deviceId: env.DEFAULT_DEVICE_ID, range: env.KPI_RANGE_DEFAULT };
  } catch {
    return null;
  }
}

function valueOrNull<T>(result: PromiseSettledResult<T>): T | null {
  return result.status === "fulfilled" ? result.value : null;
}

/** First readings come with the page; the browser polls from there. */
async function DashboardWithData({ deviceId, range }: { deviceId: string; range: KpiRangePreset }) {
  const [latest, history, daily] = await Promise.allSettled([
    readLatest(deviceId),
    readHistory(deviceId, range),
    readDaily(deviceId),
  ]);

  return (
    <Dashboard
      defaultDeviceId={deviceId}
      defaultRange={range}
      initial={{ latest: valueOrNull(latest), history: valueOrNull(history), daily: valueOrNull(daily) }}
    />
  );
}

export default async function DashboardPage() {
  await connection();
  const config = await readConfig();

  if (!config) {
    return (
      <main className="mx-auto max-w-xl px-4 py-10">
        <h1 className="text-xl font-semibold">InfluxDB is not configured</h1>
        <p className="mt-2 text-muted">
          Set INFLUX_URL, INFLUX_ORG, INFLUX_BUCKET, INFLUX_TOKEN and DEFAULT_DEVICE_ID in <code>.env.local</code>, then
          restart the server.
        </p>
      </main>
    );
  }

  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardWithData {...config} />
    </Suspense>
  );
}
