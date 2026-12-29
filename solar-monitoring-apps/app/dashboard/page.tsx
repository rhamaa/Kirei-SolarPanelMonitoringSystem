import type { Metadata } from "next";

import { DashboardClient } from "@/components/dashboard/DashboardClient";

export const metadata: Metadata = {
  title: "Dashboard",
};

export default async function DashboardPage() {
  let config: { deviceId: string; range: "1h" | "6h" | "24h" | "7d" } | null = null;

  try {
    const { env } = await import("@/lib/env");
    config = { deviceId: env.DEFAULT_DEVICE_ID, range: env.KPI_RANGE_DEFAULT };
  } catch {
    config = null;
  }

  if (config) {
    return <DashboardClient defaultDeviceId={config.deviceId} defaultRange={config.range} />;
  }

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
