#pragma once

#include <Arduino.h>
#include <freertos/FreeRTOS.h>

namespace SendDataTask {

/// Konfigurasi InfluxDB v2 (library tobiasschuerg/ESP8266 Influxdb).
/// `org` boleh nama organisasi atau **org ID** hex dari UI Influx.
struct InfluxSettings {
  const char* url = nullptr;
  const char* org = nullptr;
  const char* bucket = nullptr;
  const char* token = nullptr;
  const char* measurement = "pv_monitoring";
  /// POSIX TZ untuk NTP (contoh resmi Influx: "UTC7").
  const char* tzInfo = "UTC7";
};

struct Config {
  /// TLS ke InfluxDB Cloud butuh stack lebih besar daripada HTTP biasa.
  uint16_t stackSize = 12288;
  UBaseType_t priority = 1;
  BaseType_t coreId = tskNO_AFFINITY;
  uint32_t taskIntervalMs = 1000;
  uint32_t publishIntervalMs = 5000;
  const char* deviceId = "Kirei-PV";
  bool printEventsToSerial = true;
  InfluxSettings influx{};
};

/// Menulis data sensor terbaru ke InfluxDB tiap `publishIntervalMs`.
bool begin(const Config& config);

}  // namespace SendDataTask
