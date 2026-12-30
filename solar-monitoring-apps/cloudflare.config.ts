import { bindings, defineConfig, defineWorker } from "cf/config";

export default defineConfig({
  worker: defineWorker({
    name: "solar-monitoring",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-12-30",
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ASSETS: bindings.assets(),
      INFLUX_URL: bindings.secret(),
      INFLUX_ORG: bindings.secret(),
      INFLUX_BUCKET: bindings.secret(),
      INFLUX_TOKEN: bindings.secret(),
      DEFAULT_DEVICE_ID: bindings.secret(),
    },
  }),
});
