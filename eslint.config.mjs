import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    ".next/**",
    "coverage/**",
    "public/warehouse-scene/{app,three.min}.js",
    "dist/**",
    "terraform/.terraform/**",
    "next-env.d.ts",
  ]),
]);
