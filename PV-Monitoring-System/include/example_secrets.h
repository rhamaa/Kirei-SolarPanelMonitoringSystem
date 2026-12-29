// Salin file ini menjadi `secrets.h` (di-gitignore) lalu isi token.
// Jangan pernah menulis token asli di file yang di-commit.
#pragma once

#define INFLUXDB_URL "https://us-east-1-1.aws.cloud2.influxdata.com"
#define INFLUXDB_ORG "06e24cfe47d23d33"
#define INFLUXDB_BUCKET "pv-monitoring"
/// API token dengan izin Write ke bucket di atas.
#define INFLUXDB_TOKEN ""
