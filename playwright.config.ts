import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 45000,
  use: { baseURL: "http://127.0.0.1:5174", trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: "PYTHONPATH=.:agent .venv/bin/python scripts/test_stack.py",
      url: "http://127.0.0.1:8001/health",
      reuseExistingServer: false,
    },
    {
      command:
        "CLOUD_DEV_TARGET=http://127.0.0.1:8001 node node_modules/vite/bin/vite.js --config apps/phone/vite.config.ts apps/phone --host 127.0.0.1 --port 5174",
      url: "http://127.0.0.1:5174",
      reuseExistingServer: false,
    },
  ],
});
