import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import svelte from "eslint-plugin-svelte";
import ts from "typescript-eslint";
import svelteConfig from "./svelte.config.js";

export default [
  { ignores: ["dist/**", "coverage/**", "src/lib/solver/pkg/**"] },
  js.configs.recommended,
  ...ts.configs.recommended,
  ...svelte.configs.recommended,
  {
    files: ["**/*.svelte", "**/*.svelte.ts"],
    rules: { "no-undef": "off" },
    languageOptions: {
      parserOptions: { parser: ts.parser, svelteConfig },
    },
  },
  ...svelte.configs.prettier,
  prettier,
];
