// ESLint (regras recomendadas) de todo o JavaScript do projeto: `npm run lint` na raiz, e no workflow Testes.
import js from "@eslint/js";
import globals from "globals";

export default [
  { ignores: ["viewer/vendor/**", "**/node_modules/**", "desktop/app/**", "desktop/dist/**", "_site/**"] },
  js.configs.recommended,
  {
    files: ["**/*.js", "**/*.mjs"],
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: "module",
      globals: { ...globals.browser, ...globals.worker, NDEFReader: "readonly" },
    },
  },
  // aplicativo desktop (Electron, CommonJS) e scripts Node
  {
    files: ["desktop/*.js", "desktop/scripts/**/*.js", "desktop/test-electron/**/*.js"],
    languageOptions: { sourceType: "commonjs", globals: { ...globals.node } },
  },
  { files: ["desktop/test/**/*.js", "tools/**/*.mjs", "tests/**/*.mjs", "*.mjs"], languageOptions: { globals: { ...globals.node } } },
];
