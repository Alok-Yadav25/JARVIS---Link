import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL(".", import.meta.url));
export default {
  content: [`${root}index.html`, `${root}src/**/*.{ts,tsx}`],
  theme: { extend: {} },
  plugins: [],
};
