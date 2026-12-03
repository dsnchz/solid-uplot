import { defineConfig } from "tsup";
import * as preset from "tsup-preset-solid";

import pkg from "./package.json";

const generateSolidPresetOptions = (watching: boolean): preset.PresetOptions => ({
  entries: [
    {
      // entries with '.tsx' extension will have `solid` export condition generated
      entry: "src/index.ts",
      dev_entry: false,
      server_entry: false,
    },
    {
      name: "plugins",
      entry: "src/plugins/index.ts",
      dev_entry: false,
      server_entry: false,
    },
    {
      name: "utils",
      entry: "src/utils/index.ts",
      dev_entry: false,
      server_entry: false,
    },
  ],
  drop_console: !watching, // remove all `console.*` calls and `debugger` statements in prod builds
  cjs: false,
});

export default defineConfig((config) => {
  const watching = !!config.watch;
  const solidPresetOptions = generateSolidPresetOptions(watching);
  const parsedOptions = preset.parsePresetOptions(solidPresetOptions, watching);

  // The package.json exports are committed, not written here: the preset's
  // writePackageJson is async and truncates package.json while tsup reads it,
  // which intermittently built `.mjs` files with the dependencies bundled in.

  const tsupOptions = preset.generateTsupOptions(parsedOptions).map((tsupOption) => ({
    name: pkg.name,
    ...tsupOption,
    // tsup's dts build always injects `baseUrl`, which TypeScript 6 deprecates (TS5101).
    dts: tsupOption.dts && { compilerOptions: { ignoreDeprecations: "6.0" } },
  }));

  return tsupOptions;
});
