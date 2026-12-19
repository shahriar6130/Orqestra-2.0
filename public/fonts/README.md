# Fonts

The app now bundles its typefaces through Fontsource, so they are installed with
`npm install`, built into the app, and served locally. The desktop shell keeps
working offline and looks the same on macOS, Windows and Linux.

| Family | Package | Used for |
|---|---|---|
| Outfit (variable, 100–900) | `@fontsource-variable/outfit` | Interface, headings, labels and body text |
| Noto Sans Bengali (400/600/700) | `@fontsource/noto-sans-bengali` | Bangla text, headings included |

The families are wired up in `src/app/globals.css` (`--font-sans`,
`--font-display`) and imported in `src/app/layout.tsx`.

## Earlier choice: Haffer and Perfectly Nineties

`design.md` section 4 originally named Haffer and Perfectly Nineties (as used by
Micro) for these roles. Those files were never added to this folder because they
are commercial licences, so the app only ever rendered system fallbacks. If the
licences arrive, copy the licensed files here, restore the `@font-face` blocks in
`globals.css`, and put those family names at the front of the two tokens. The
fallback chain in the tokens means nothing breaks in the meantime.

Do not load fonts from a font service at runtime: the desktop app must work
offline.
