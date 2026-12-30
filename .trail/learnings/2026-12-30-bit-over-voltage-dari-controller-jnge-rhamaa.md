---
title: "Bit over voltage dari controller JNGE AL40 tidak bisa dipercaya, hitung dari tegangan baterai"
author: Rhamaa
date: 2026-12-30
branch: main
cost: { minutes: 1, tokens: 1310 }
id: l-6135e82a
scope: repo
status: active
src: agent
---

## Decided
Abaikan bit 0 register fault dan tandai over voltage hanya kalau tegangan baterai terukur >= 31 V (default aki timbal 24V di manual JN-MPPT). Bit itu selalu 1 walau baterai 25-28 V dan controller tidak menampilkan error.
In the code: PV_Sense parseResponse, register index 28; konstanta kBatteryOverVoltageV di PVData.h.

## Tried and ruled out
Over voltage sungguhan (aki mobil, arus 40 A): data maksimum 28,8 V dan 9,6 A. Offset frame salah: PV, tegangan, arus, daya terbaca cocok.

## Watch out
Arti register 28 dan tabel nama fault lain belum diverifikasi dengan dokumen protokol. Ambang 31 V hanya untuk 24V lead acid. Di ESP32-S3 ini log serial hanya keluar di port UART, bukan USB native.
