// ESLint "flat config": an array of config objects, applied in order.
import js from "@eslint/js";
import tseslint from "typescript-eslint";
import prettier from "eslint-config-prettier";

export default tseslint.config(
  // Never lint generated or installed files.
  { ignores: ["dist/", "coverage/", "node_modules/"] },

  // ESLint's recommended rules for plain JavaScript.
  js.configs.recommended,

  // typescript-eslint's TypeChecked rules for TypeScript.
  tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: {
          allowDefaultProject: ["eslint.config.js"],
        },
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  // MUST stay last: turns off every rule that is about formatting,
  // so ESLint never disagrees with Prettier.
  prettier,
);
