import { readDaily } from "@/lib/influx/telemetry";
import { handleKpiRequest } from "@/lib/kpi/request";

export function GET(request: Request) {
  return handleKpiRequest(request, ({ deviceId }) => readDaily(deviceId));
}
