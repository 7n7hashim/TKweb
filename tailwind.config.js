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
        gold: '#C3A456',      // accent gold — rules, icons, on-dark accent
        goldtext: '#6F5A1C',  // AA-safe gold text on light grounds (5.56:1 on paper)
        goldsoft: '#F6F1E2',  // gold wash
        forest: '#16161A',    // primary navy — surfaces, nav, buttons
        deep: '#0F0F12',      // darkest ground, footer
        ink: '#1A1813',       // body ink (16.73:1 on paper)
        sage: '#595245',      // muted slate text (6.63:1 on paper)
        limestone: '#F0EDE5', // "sea mist" — pale ground, tinted from the navy
        paper: '#FBF9F5',     // base
        line: '#E3DDD0',      // hairlines
        clay: '#B2C3A6',      // sea blue (dark grounds only)
        claydeep: '#4A5B41',  // sea blue for text on light
        claysoft: '#EEF1E9',  // pale sea-blue ground
      },
      fontFamily: {
        // Montserrat display, used light (300) with heavy (800) emphasis; Inter for body.
        display: ['Montserrat', '"Helvetica Neue"', 'Arial', 'sans-serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
};
