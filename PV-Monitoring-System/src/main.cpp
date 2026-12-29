#include <Arduino.h>
#include <SendDataTask.h>
#include <WifiTask.h>
#include <dataTask.h>

#include "secrets.h"

namespace {

constexpr char kDeviceId[] = "Kirei-PV";
constexpr char kInfluxMeasurement[] = "pv_monitoring";
/// POSIX TZ untuk NTP (contoh Influx Arduino: "UTC7").
constexpr char kInfluxTzInfo[] = "UTC7";

SendDataTask::Config buildSendConfig() {
  SendDataTask::Config config{};

  config.deviceId = kDeviceId;
  config.publishIntervalMs = 5000;

  config.influx.url = INFLUXDB_URL;
  config.influx.org = INFLUXDB_ORG;
  config.influx.bucket = INFLUXDB_BUCKET;
  config.influx.token = INFLUXDB_TOKEN;
  config.influx.measurement = kInfluxMeasurement;
  config.influx.tzInfo = kInfluxTzInfo;

  return config;
}

}  // namespace

void setup() {
  Serial.begin(115200);
  delay(1000);

  if (!WifiTask::begin()) {
    Serial.println("[SYSTEM] Gagal membuat task WiFi.");
  }

  if (!DataTask::begin()) {
    Serial.println("[SYSTEM] Gagal membuat task PV data.");
  }

  if (!SendDataTask::begin(buildSendConfig())) {
    Serial.println("[SYSTEM] Gagal membuat task kirim data (cek include/secrets.h).");
  }
}

void loop() {
  if (Serial.available()) {
    const char command = static_cast<char>(Serial.read());
    if ((command == 'R') || (command == 'r')) {
      if (DataTask::resetInverterEnergy()) {
        Serial.println("[INV] Energy counter direset ke 0 kWh");
      } else {
        Serial.println("[INV] Gagal reset energy counter.");
      }
    }
  }

  delay(100);
}
