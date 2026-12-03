---
"@dschz/solid-uplot": patch
---

JSR now publishes the compiled build, typed through `@ts-self-types`, instead of TypeScript source. JSR does not compile Solid's JSX, so earlier JSR versions installed into Node, Bun and Vite projects as raw `.tsx` with unresolvable `npm:` imports. The npm package is unchanged.
