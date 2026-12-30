---
title: "Dashboard membuang pembacaan inverter yang mustahil, karena firmware meneruskan frame PZEM yang rusak apa adanya"
author: Rhamaa
date: 2026-12-30
branch: claude/project-thread-7wcey7
cost: { minutes: 1, tokens: 4992 }
id: l-b66026fb
scope: repo
status: active
src: agent
touches:
  - solar-monitoring-apps/lib/influx/influx-schema.ts
---

## Decided
Dashboard menyaring nilai di luar batas ukur meter sebelum menghitung rata-rata, dan menganggap seluruh pembacaan inverter tidak sah bila satu nilainya mustahil. Firmware tidak diubah atas permintaan pengguna.
In the code: batas ada di solar-monitoring-apps/lib/influx/influx-schema.ts (INVERTER_BOUNDS), dipakai di queries.ts dan normalize.ts.

## Tried and ruled out
Merata-ratakan data mentah: satu sampel 3,68 MW pada 30 Des 2026 14:55 WIB cukup untuk merusak grafik daya dan energi.

## Watch out
Kalau pembacaan MPPT atau PZEM gagal setelah sempat berhasil, firmware terus mengirim nilai terakhir dengan waktu baru, jadi dashboard tetap terlihat live. Ini tidak bisa dideteksi dari data. Persentase baterai (SOC) tidak pernah dikirim firmware.
