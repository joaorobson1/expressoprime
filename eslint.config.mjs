import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Service worker gerado pelo Serwist no build — não é código nosso.
    "public/sw.js",
    "public/swe-worker-*.js",
  ]),
  {
    // Componentes do shadcn: mantidos o mais próximo possível do upstream,
    // para que `shadcn add --overwrite` continue sendo uma atualização trivial.
    files: ["src/components/ui/**"],
    rules: {
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-unused-vars": "off",
    },
  },
]);

export default eslintConfig;
