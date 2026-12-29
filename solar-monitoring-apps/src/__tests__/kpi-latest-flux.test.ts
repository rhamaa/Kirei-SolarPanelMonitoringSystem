import { describe, expect, it } from "vitest";

import { buildLatestFieldsFlux } from "../../lib/influx/queries";

describe("buildLatestFieldsFlux", () => {
  it("scopes firmware measurement and device_id tag, newest row per field", () => {
    const flux = buildLatestFieldsFlux({ bucket: "bucket", deviceId: "pv-monitoring-01", range: "7d" });

    expect(flux).toContain('from(bucket: "bucket")');
    expect(flux).toContain("|> range(start: -7d)");
    expect(flux).toContain('r._measurement == "pv_monitoring"');
    expect(flux).toContain('r["device_id"] == "pv-monitoring-01"');
    // charging_status is a tag: merge its series and order by time before last()
    expect(flux).toMatch(/group\(columns: \["_field"\]\)\s+\|> sort\(columns: \["_time"\]\)\s+\|> last\(\)/);
  });
});
