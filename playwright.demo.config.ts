import base from "./playwright.config";
import { defineConfig } from "@playwright/test";
export default defineConfig({
  ...base,
  testDir: "./tests/demo",
  timeout: 90000,
  use: { ...base.use, viewport: { width: 1440, height: 1080 } },
});
