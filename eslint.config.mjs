import { defineConfig, globalIgnores } from "eslint/config";
import obsidianmd from "eslint-plugin-obsidianmd";

export default defineConfig([
  globalIgnores([".cache/**", ".etc/**", "dist/**", "tests/**", "main.js", "*.mjs", ".obsidian/**", "build/**"]),
  ...obsidianmd.configs.recommended,
  { languageOptions: { parserOptions: { projectService: true } } }
]);
