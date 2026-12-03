---
"@dschz/solid-uplot": patch
---

The `solid-js` peer dependency is now `^1.6.0` (was `>=1.6.0`). The 0.6.x line imports `solid-js/web` and `solid-js/store`, which Solid 2.0 no longer exports, so a Solid 2 app installing 0.6.x got no peer warning and then a build error. Solid 2 users should use `@dschz/solid-uplot` 1.x.
