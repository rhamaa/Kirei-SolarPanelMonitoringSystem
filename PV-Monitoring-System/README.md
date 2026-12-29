# PV Monitoring System

Firmware ESP32-S3 yang membaca MPPT dan inverter lalu menulis langsung ke **InfluxDB v2** (tanpa MQTT).

| Task | Tugas |
| --- | --- |
| `WifiTask` | Koneksi WiFi, portal WiFiManager `PVMonitor-XXXXXX` |
| `DataTask` | Poll MPPT (Modbus RTU) dan PZEM-004T |
| `SendDataTask` | Sinkron NTP, tulis ke InfluxDB tiap 5 detik |

## Menyiapkan

1. Di InfluxDB Cloud buat bucket `pv-monitoring`.
2. Buat API token dengan izin **Write** ke bucket itu.
3. Salin `include/example_secrets.h` menjadi `include/secrets.h`, isi token. `secrets.h` tidak di-commit.
4. Build dan flash:

```powershell
pio run -e 4d_systems_esp32s3_gen4_r8n16 -t upload
```

Kirim `R` di serial monitor (115200) untuk reset counter energi inverter.

## Skema data

Dashboard (`solar-monitoring-apps`) membaca skema ini; ubah keduanya bersamaan.

- Measurement: `pv_monitoring`
- Tag: `device_id` (`Kirei-PV`), `charging_status`
- Field: `mppt_pv_voltage`, `mppt_charging_power`, `mppt_charging_current`, `mppt_battery_voltage`,
  `mppt_load_current`, `mppt_load_power`, `mppt_fault_code`, `inverter_valid` (boolean),
  `inverter_ac_voltage`, `inverter_ac_current`, `inverter_ac_power`, `inverter_ac_energy`,
  `inverter_ac_frequency`, `inverter_ac_power_factor`, `inverter_ac_apparent_power`, `wifi_rssi`

## Simulator (perangkat dummy)

Menulis skema yang sama tanpa perangkat. Tidak perlu `pip install`; token dibaca dari
`solar-monitoring-apps/.env.local` (butuh izin Write).

```powershell
python tools/pv_monitor_simulator.py --dry-run               # cek format, tidak mengirim
python tools/pv_monitor_simulator.py --devices 3 --backfill 24
```
