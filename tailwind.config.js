/** Static Tailwind build config — replaces the in-browser cdn.tailwindcss.com JIT.
 *  Scans every page so only utilities actually used are emitted (purged).
 *
 *  Token NAMES are inherited from earlier builds so every page restyles without touching a class;
 *  only the VALUES move. `forest` is the primary (navy), `sage` a slate grey, `clay` a sea blue —
 *  misnomers kept for stability. The values mirror THEME in scripts/site-data.mjs and are
 *  rewritten together with every stylesheet by `node scripts/apply-theme.mjs`.
 *  `gold` fails AA on the light grounds (2.67:1), so `goldtext` carries gold as text on light
 *  (5.56:1 on paper). Every text-bearing pair is measured by scripts/check-contrast.mjs. */
module.exports = {
  content: ['./*.html'],
  theme: {
    extend: {
      colors: {
        gold: '#FFDD00',      // accent gold — rules, icons, on-dark accent
        goldtext: '#0A46B8',  // AA-safe gold text on light grounds (5.56:1 on paper)
        goldsoft: '#FFF9D1',  // gold wash
        forest: '#0B2265',    // primary navy — surfaces, nav, buttons
        deep: '#071746',      // darkest ground, footer
        ink: '#0D1738',       // body ink (16.73:1 on paper)
        sage: '#4D5777',      // muted slate text (6.63:1 on paper)
        limestone: '#EDF2FC', // "sea mist" — pale ground, tinted from the navy
        paper: '#FAFBFF',     // base
        line: '#DAE2F3',      // hairlines
        clay: '#6FD3EA',      // sea blue (dark grounds only)
        claydeep: '#08687F',  // sea blue for text on light
        claysoft: '#E5F5FA',  // pale sea-blue ground
      },
      fontFamily: {
        // Montserrat display, used light (300) with heavy (800) emphasis; Inter for body.
        display: ['Montserrat', '"Helvetica Neue"', 'Arial', 'sans-serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
};
