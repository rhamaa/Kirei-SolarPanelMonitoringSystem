#include "SendDataTask.h"

#include "../WifiTask/WifiTask.h"
#include "../dataTask/dataTask.h"

#include <InfluxDbClient.h>
#include <InfluxDbCloud.h>
#include <WiFi.h>
#include <cstdlib>
#include <time.h>

namespace SendDataTask {

namespace {

Config gConfig;
TaskHandle_t gTaskHandle = nullptr;
InfluxDBClient* gInfluxClient = nullptr;

bool hasText(const char* value) {
  return value != nullptr && value[0] != '\0';
}

Point buildInfluxPoint(const PVSense::MpptData& pvData,
                       const InverterSense::InverterSnapshot& inverterData,
                       bool hasInverterData) {
  // Brace-init: `Point p(String(...))` adalah *most vexing parse* (deklarasi fungsi), bukan objek.
  Point point{String(gConfig.influx.measurement)};
  point.addTag("device_id", String(gConfig.deviceId));
  point.addTag("charging_status", String(static_cast<unsigned>(pvData.chargingStatus)));

  point.addField("mppt_pv_voltage", static_cast<double>(pvData.pvVoltage));
  point.addField("mppt_charging_power", static_cast<double>(pvData.chargingPower));
  point.addField("mppt_charging_current", static_cast<double>(pvData.chargingCurrent));
  point.addField("mppt_battery_voltage", static_cast<double>(pvData.batteryVoltage));
  point.addField("mppt_load_current", static_cast<double>(pvData.loadCurrent));
  point.addField("mppt_load_power", static_cast<double>(pvData.loadPower));
  point.addField("mppt_fault_code", static_cast<long>(pvData.faultCode));

  point.addField("inverter_valid", hasInverterData);
  point.addField("inverter_ac_voltage", static_cast<double>(hasInverterData ? inverterData.voltage : 0.0f));
  point.addField("inverter_ac_current", static_cast<double>(hasInverterData ? inverterData.current : 0.0f));
  point.addField("inverter_ac_power", static_cast<double>(hasInverterData ? inverterData.power : 0.0f));
  point.addField("inverter_ac_energy", static_cast<double>(hasInverterData ? inverterData.energy : 0.0f));
  point.addField("inverter_ac_frequency", static_cast<double>(hasInverterData ? inverterData.frequency : 0.0f));
  point.addField("inverter_ac_power_factor", static_cast<double>(hasInverterData ? inverterData.powerFactor : 0.0f));
  point.addField("inverter_ac_apparent_power",
                 static_cast<double>(hasInverterData ? inverterData.apparentPower : 0.0f));

  point.addField("wifi_rssi", static_cast<long>(WiFi.RSSI()));
  point.setTime(WritePrecision::MS);
  return point;
}

/// Jam yang benar wajib ada: verifikasi sertifikat TLS dan timestamp data bergantung padanya.
bool syncTimeWithNtp(const char* tzInfo) {
  setenv("TZ", hasText(tzInfo) ? tzInfo : "UTC7", 1);
  tzset();
  configTime(0, 0, "pool.ntp.org", "time.nis.gov");
  for (int i = 0; i < 100; ++i) {
    if (time(nullptr) > 1577836800) {  // > 2020-01-01 UTC
      return true;
    }
    vTaskDelay(pdMS_TO_TICKS(100));
  }
  return false;
}

void writeLatestSample() {
  PVSense::MpptData pvData{};
  if (!DataTask::getLatestPVData(pvData)) {
    return;
  }

  InverterSense::InverterSnapshot inverterData{};
  const bool hasInverterData = DataTask::getLatestInverterData(inverterData);

  Point point = buildInfluxPoint(pvData, inverterData, hasInverterData);
  const bool ok = gInfluxClient->writePoint(point);

  if (!gConfig.printEventsToSerial) {
    return;
  }
  if (ok) {
    Serial.printf("[INFLUX] OK | MPPT[pv=%.1fV batt=%.1fV] | INV[%s]\n",
                  pvData.pvVoltage,
                  pvData.batteryVoltage,
                  hasInverterData ? "data" : "no data");
  } else {
    Serial.print("[INFLUX] writePoint failed: ");
    Serial.println(gInfluxClient->getLastErrorMessage());
  }
}

void sendTaskLoop(void* parameter) {
  (void)parameter;

  bool timeSynced = false;
  uint32_t lastWriteMs = 0;

  for (;;) {
    vTaskDelay(pdMS_TO_TICKS(gConfig.taskIntervalMs > 0U ? gConfig.taskIntervalMs : 1U));

    if (!WifiTask::isConnected()) {
      timeSynced = false;
      continue;
    }

    if (!timeSynced) {
      timeSynced = syncTimeWithNtp(gConfig.influx.tzInfo);
      if (!timeSynced) {
        continue;
      }
      if (gConfig.printEventsToSerial) {
        if (gInfluxClient->validateConnection()) {
          Serial.print("[INFLUX] Connected to InfluxDB: ");
          Serial.println(gInfluxClient->getServerUrl());
        } else {
          Serial.print("[INFLUX] Connection check failed: ");
          Serial.println(gInfluxClient->getLastErrorMessage());
        }
      }
    }

    const uint32_t now = millis();
    if (lastWriteMs == 0U || (now - lastWriteMs) >= gConfig.publishIntervalMs) {
      lastWriteMs = now;
      writeLatestSample();
    }
  }
}

}  // namespace

bool begin(const Config& config) {
  if (gTaskHandle != nullptr) {
    return true;
  }

  gConfig = config;

  const InfluxSettings& influx = gConfig.influx;
  if (!hasText(influx.url) || !hasText(influx.org) || !hasText(influx.bucket) ||
      !hasText(influx.token) || !hasText(influx.measurement)) {
    return false;
  }

  // Sertifikat CA hanya dipakai untuk URL https.
  gInfluxClient = new InfluxDBClient(influx.url, influx.org, influx.bucket, influx.token,
                                     InfluxDbCloud2CACert);
  gInfluxClient->setWriteOptions(WriteOptions().writePrecision(WritePrecision::MS));

  return xTaskCreatePinnedToCore(sendTaskLoop,
                                 "SendDataTask",
                                 gConfig.stackSize,
                                 nullptr,
                                 gConfig.priority,
                                 &gTaskHandle,
                                 gConfig.coreId) == pdPASS;
}

}  // namespace SendDataTask
