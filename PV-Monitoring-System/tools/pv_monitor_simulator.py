#!/usr/bin/env python3
"""
Simulator perangkat dummy: menulis data ke InfluxDB v2 dengan skema yang sama persis
seperti firmware ESP32. Hanya memakai pustaka bawaan Python (tanpa pip install).

  python pv_monitor_simulator.py                  # 1 device, kirim tiap 5 detik
  python pv_monitor_simulator.py --devices 3      # Kirei-PV, Kirei-PV-02, -03
  python pv_monitor_simulator.py --backfill 24    # isi dulu riwayat 24 jam, lalu lanjut live
  python pv_monitor_simulator.py --dry-run        # hanya cetak, tidak mengirim apa pun

Konfigurasi INFLUX_URL, INFLUX_ORG, INFLUX_BUCKET, INFLUX_TOKEN diambil dari environment,
atau dari solar-monitoring-apps/.env.local bila tidak di-set.
"""

from __future__ import annotations

import argparse
import math
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

MEASUREMENT = "pv_monitoring"
DEVICE_ID = "Kirei-PV"
ENV_FILE = Path(__file__).resolve().parents[2] / "solar-monitoring-apps" / ".env.local"
CONFIG_KEYS = ("INFLUX_URL", "INFLUX_ORG", "INFLUX_BUCKET", "INFLUX_TOKEN")


def device_ids(count: int) -> list[str]:
    """Device pertama = device ID firmware dan default dashboard."""
    return [DEVICE_ID] + [f"{DEVICE_ID}-{n:02d}" for n in range(2, count + 1)]


def line_protocol(device_id: str, now: float) -> str:
    """Satu titik data (InfluxDB line protocol) dengan presisi milidetik."""
    # Geser fase per device supaya grafiknya tidak identik.
    t = now + sum(map(ord, device_id)) * 7.0

    pv_v = 18.0 + 2.0 * math.sin(t / 400.0)
    batt_v = 13.2 + 0.4 * math.sin(t / 550.0)
    charge_a = 4.0 + 1.5 * math.sin(t / 300.0)
    load_a = 0.8 + 0.3 * math.sin(t / 220.0)
    ac_v = 219.0 + 3.0 * math.sin(t / 180.0)
    ac_a = 0.35 + 0.1 * math.sin(t / 250.0)
    ac_w = ac_v * ac_a * 0.95

    floats = {
        "mppt_pv_voltage": pv_v,
        "mppt_charging_power": pv_v * charge_a * 0.85,
        "mppt_charging_current": charge_a,
        "mppt_battery_voltage": batt_v,
        "mppt_load_current": load_a,
        "mppt_load_power": load_a * batt_v,
        "inverter_ac_voltage": ac_v,
        "inverter_ac_current": ac_a,
        "inverter_ac_power": ac_w,
        "inverter_ac_energy": (now % 86_400) / 3600.0 * 0.08,  # kWh, reset tiap hari
        "inverter_ac_frequency": 50.0 + 0.05 * math.sin(t / 90.0),
        "inverter_ac_power_factor": 0.95,
        "inverter_ac_apparent_power": ac_w / 0.95,
    }
    fields = [f"{name}={value:.3f}" for name, value in floats.items()]
    fields += [
        "mppt_fault_code=0i",
        "inverter_valid=true",
        f"wifi_rssi={-55 + round(3 * math.sin(t / 120.0))}i",
    ]

    charging_status = int(t // 600) % 4
    tags = f"device_id={device_id},charging_status={charging_status}"
    return f"{MEASUREMENT},{tags} {','.join(fields)} {int(now * 1000)}"


def backfill_lines(ids: list[str], hours: float, now: float) -> list[str]:
    """Riwayat satu titik per menit, berakhir satu menit sebelum `now`."""
    minutes = int(hours * 60)
    return [line_protocol(d, now - m * 60) for m in range(minutes, 0, -1) for d in ids]


def load_config() -> dict[str, str]:
    values: dict[str, str] = {}
    if ENV_FILE.is_file():
        for line in ENV_FILE.read_text(encoding="utf-8").splitlines():
            key, sep, value = line.partition("=")
            if sep and key.strip() in CONFIG_KEYS:
                values[key.strip()] = value.strip().strip("\"'")
    values.update({k: os.environ[k] for k in CONFIG_KEYS if os.environ.get(k)})

    missing = [k for k in CONFIG_KEYS if not values.get(k)]
    if missing:
        sys.exit(f"Konfigurasi belum lengkap: {', '.join(missing)} (environment atau {ENV_FILE})")
    return values


def write(config: dict[str, str], lines: list[str]) -> bool:
    query = urllib.parse.urlencode(
        {"org": config["INFLUX_ORG"], "bucket": config["INFLUX_BUCKET"], "precision": "ms"}
    )
    request = urllib.request.Request(
        f"{config['INFLUX_URL'].rstrip('/')}/api/v2/write?{query}",
        data="\n".join(lines).encode(),
        headers={
            "Authorization": f"Token {config['INFLUX_TOKEN']}",
            "Content-Type": "text/plain; charset=utf-8",
        },
    )
    try:
        with urllib.request.urlopen(request, timeout=30):
            return True
    except urllib.error.HTTPError as exc:
        print(f"[INFLUX] FAIL HTTP {exc.code}: {exc.read().decode(errors='replace')[:300]}")
    except OSError as exc:
        print(f"[INFLUX] FAIL {exc}")
    return False


def main() -> None:
    parser = argparse.ArgumentParser(description="Simulator perangkat PV monitoring")
    parser.add_argument("--devices", type=int, default=1, help="jumlah device dummy (default 1)")
    parser.add_argument("--interval", type=float, default=5.0, help="detik antar kiriman (default 5)")
    parser.add_argument("--backfill", type=float, default=0.0, help="isi riwayat N jam sebelum live")
    parser.add_argument("--dry-run", action="store_true", help="cetak line protocol lalu keluar")
    args = parser.parse_args()
    if args.devices < 1 or args.interval <= 0 or args.backfill < 0:
        parser.error("--devices >= 1, --interval > 0, --backfill >= 0")

    ids = device_ids(args.devices)
    if args.dry_run:
        print("\n".join(line_protocol(d, time.time()) for d in ids))
        return

    config = load_config()
    print(f"Simulator -> {config['INFLUX_URL']} bucket={config['INFLUX_BUCKET']} device={', '.join(ids)}")

    if args.backfill:
        history = backfill_lines(ids, args.backfill, time.time())
        for start in range(0, len(history), 5000):
            if not write(config, history[start : start + 5000]):
                sys.exit(1)
        print(f"[INFLUX] backfill {len(history)} titik OK")

    try:
        while True:
            now = time.time()
            if write(config, [line_protocol(d, now) for d in ids]):
                print(f"[INFLUX] {time.strftime('%H:%M:%S')} {len(ids)} titik OK")
            time.sleep(args.interval)
    except KeyboardInterrupt:
        print("\nStopped.")


if __name__ == "__main__":
    main()
