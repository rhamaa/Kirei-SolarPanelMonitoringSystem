---
status: complete
---
# Summary 261230-lvw

- `lib/influx/influx-schema.ts` mirrors the firmware: fields, `charging_status` tag, fault bits, alert limits.
- Added `charging_status`, `wifi_rssi`, fault names and inverter limits; removed `mppt_battery_soc`, which the firmware never sends.
- Impossible meter samples are left out of averages; zeros sent with `inverter_valid = false` count as not measured.
- API: `/api/kpi/latest`, `/api/kpi/history` (one query for all charts), `/api/kpi/daily`. `/api/kpi/hourly` is gone.
- First readings are rendered on the server; the browser polls (5 s latest, 60 s history, 5 min daily).
- `components/dashboard/SolarScene.tsx`: 3D scene, loaded client-side only, paused off screen, still with reduced motion.
