/**
 * Theme collection for Punal Flex Billing.
 *
 * Every theme is a complete, self-contained CSS variable set that covers all
 * variables used by `src/theme.css`, so switching a theme restyles the whole
 * interface consistently (sidebar, cards, tables, inputs, modals, toasts).
 *
 * Invoice rendering is deliberately independent: `.invoice-paper` pins its own
 * neutral variables in theme.css, so PDF/JPG/print output never changes with
 * the UI theme.
 */

export interface ThemeDef {
  id: string;
  label: string;
  /** True for dark palettes (used for the document colour-scheme hint). */
  dark?: boolean;
  /** CSS variable rules applied to :root when this theme is active. */
  vars: string;
}

export const THEMES: ThemeDef[] = [
  {
    id: 'classic-blue',
    label: 'Classic Blue',
    vars: `
      --navy-950:#0b1f3a;--navy-900:#12325c;--navy-800:#1b467c;--navy-700:#27598f;
      --brand-700:#1b4f9c;--brand-600:#2166c4;--brand-100:#d7e6fb;
      --bg:#eef3fa;--card:#ffffff;--text:#0f2136;--text-2:#41566e;--text-3:#7b8ea3;
      --border:#d5e1ef;--green:#1f7a46;--green-bg:#d7f0e1;--amber:#a3650b;--amber-bg:#fbeed2;
      --red:#b3261e;--red-bg:#fbe0dd;--blue:#2166c4;--blue-bg:#dbe8fb;
      --input-bg:#ffffff;--hover:#f3f7fd;
      --sidebar-text:#cbd5e1;--sidebar-heading:#ffffff;--sidebar-muted:#6b8aad;
      --sidebar-nav:#94aec8;--sidebar-nav-hover:#e2eaf6;
      --shadow-sm:0 1px 2px rgba(15,33,54,.06);--shadow:0 4px 14px rgba(15,33,54,.08);--shadow-lg:0 12px 32px rgba(15,33,54,.16);
    `,
  },
  {
    id: 'modern-light',
    label: 'Modern Light',
    vars: `
      --navy-950:#052628;--navy-900:#0d2f31;--navy-800:#17494b;--navy-700:#226164;
      --brand-700:#0b7f81;--brand-600:#0d9193;--brand-100:#cdeeee;
      --bg:#f1f5f9;--card:#ffffff;--text:#0f172a;--text-2:#475569;--text-3:#94a3b8;
      --border:#e2e8f0;--green:#059669;--green-bg:#d1fae5;--amber:#d97706;--amber-bg:#fef3c7;
      --red:#dc2626;--red-bg:#fee2e2;--blue:#2563eb;--blue-bg:#dbeafe;
      --input-bg:#ffffff;--hover:#f8fafc;
      --sidebar-text:#cbd5e1;--sidebar-heading:#ffffff;--sidebar-muted:#64748b;
      --sidebar-nav:#94a3b8;--sidebar-nav-hover:#e2e8f0;
      --shadow-sm:0 1px 2px rgba(15,23,42,.06);--shadow:0 4px 14px rgba(15,23,42,.08);--shadow-lg:0 12px 32px rgba(15,23,42,.16);
    `,
  },
  {
    id: 'midnight-dark',
    label: 'Midnight Dark',
    dark: true,
    vars: `
      --navy-950:#070c14;--navy-900:#0e1726;--navy-800:#16233a;--navy-700:#22334e;
      --brand-700:#4a8fe0;--brand-600:#5aa3f5;--brand-100:#1d3554;
      --bg:#0b1220;--card:#111b2c;--text:#e7eef9;--text-2:#a9bad2;--text-3:#7086a3;
      --border:#24344d;--green:#4fbd7a;--green-bg:#143626;--amber:#e0a447;--amber-bg:#3a2a10;
      --red:#f06a62;--red-bg:#3d1a1a;--blue:#5aa3f5;--blue-bg:#152c48;
      --input-bg:#0d1626;--hover:#16233a;
      --sidebar-text:#94aed2;--sidebar-heading:#d4e6f9;--sidebar-muted:#516a84;
      --sidebar-nav:#7086a3;--sidebar-nav-hover:#a9bad2;
      --shadow-sm:0 1px 2px rgba(0,0,0,.4);--shadow:0 4px 14px rgba(0,0,0,.45);--shadow-lg:0 12px 32px rgba(0,0,0,.6);
    `,
  },
  {
    id: 'ocean-blue',
    label: 'Ocean Blue',
    vars: `
      --navy-950:#03202e;--navy-900:#06364b;--navy-800:#0a4b63;--navy-700:#0f607c;
      --brand-700:#036c86;--brand-600:#0489a6;--brand-100:#cbeef5;
      --bg:#eef8fa;--card:#ffffff;--text:#082b38;--text-2:#35606e;--text-3:#7596a1;
      --border:#cfe6ec;--green:#0f7a4d;--green-bg:#d3f1e2;--amber:#a06a08;--amber-bg:#fbeecd;
      --red:#b02f26;--red-bg:#fbe1de;--blue:#0489a6;--blue-bg:#d4f0f6;
      --input-bg:#ffffff;--hover:#f1fafc;
      --sidebar-text:#b4d6e0;--sidebar-heading:#ffffff;--sidebar-muted:#5a8898;
      --sidebar-nav:#7596a1;--sidebar-nav-hover:#cce8ef;
      --shadow-sm:0 1px 2px rgba(8,43,56,.06);--shadow:0 4px 14px rgba(8,43,56,.08);--shadow-lg:0 12px 32px rgba(8,43,56,.16);
    `,
  },
  {
    id: 'royal-purple',
    label: 'Royal Purple',
    vars: `
      --navy-950:#1d1036;--navy-900:#2c1854;--navy-800:#402470;--navy-700:#53308c;
      --brand-700:#6a30c9;--brand-600:#7c3ee0;--brand-100:#e5daf9;
      --bg:#f5f1fc;--card:#ffffff;--text:#241542;--text-2:#54407a;--text-3:#8a7aa8;
      --border:#e0d6f2;--green:#237a4b;--green-bg:#d9f1e3;--amber:#a06a08;--amber-bg:#fbeecd;
      --red:#b02a45;--red-bg:#fbe0e5;--blue:#6a30c9;--blue-bg:#ece2fb;
      --input-bg:#ffffff;--hover:#f8f5fd;
      --sidebar-text:#c4b8de;--sidebar-heading:#ffffff;--sidebar-muted:#7a6898;
      --sidebar-nav:#9d8cc0;--sidebar-nav-hover:#ddd4f5;
      --shadow-sm:0 1px 2px rgba(36,21,66,.06);--shadow:0 4px 14px rgba(36,21,66,.08);--shadow-lg:0 12px 32px rgba(36,21,66,.16);
    `,
  },
  {
    id: 'emerald-green',
    label: 'Emerald Green',
    vars: `
      --navy-950:#04241a;--navy-900:#0a3a2a;--navy-800:#10523c;--navy-700:#176a4e;
      --brand-700:#087a51;--brand-600:#0b9763;--brand-100:#ccefe0;
      --bg:#eef9f3;--card:#ffffff;--text:#0b2a1f;--text-2:#35604f;--text-3:#75988a;
      --border:#cfe8dc;--green:#0b9763;--green-bg:#d1f2e3;--amber:#9c6a08;--amber-bg:#fbeecd;
      --red:#b02a26;--red-bg:#fbe0de;--blue:#1f6fb2;--blue-bg:#d9eaf9;
      --input-bg:#ffffff;--hover:#f2fbf6;
      --sidebar-text:#b2d5c4;--sidebar-heading:#ffffff;--sidebar-muted:#5a876e;
      --sidebar-nav:#75988a;--sidebar-nav-hover:#cce8d8;
      --shadow-sm:0 1px 2px rgba(11,42,31,.06);--shadow:0 4px 14px rgba(11,42,31,.08);--shadow-lg:0 12px 32px rgba(11,42,31,.16);
    `,
  },
  {
    id: 'sunset-orange',
    label: 'Sunset Orange',
    vars: `
      --navy-950:#3a1808;--navy-900:#55250c;--navy-800:#743412;--navy-700:#91451a;
      --brand-700:#b85410;--brand-600:#d96a16;--brand-100:#fbe1c8;
      --bg:#fdf5ec;--card:#fffdfa;--text:#3a1e0c;--text-2:#6b472a;--text-3:#a07f62;
      --border:#efdcc6;--green:#1f7a46;--green-bg:#d9f1e3;--amber:#b06a00;--amber-bg:#fbe7c4;
      --red:#b02a1e;--red-bg:#fbe0dc;--blue:#2f6fb0;--blue-bg:#dbe9f8;
      --input-bg:#fffdfa;--hover:#fdf7f0;
      --sidebar-text:#e8c4a0;--sidebar-heading:#ffffff;--sidebar-muted:#9a7050;
      --sidebar-nav:#c09070;--sidebar-nav-hover:#fbe0c0;
      --shadow-sm:0 1px 2px rgba(58,30,12,.06);--shadow:0 4px 14px rgba(58,30,12,.08);--shadow-lg:0 12px 32px rgba(58,30,12,.16);
    `,
  },
  {
    id: 'ruby-red',
    label: 'Ruby Red',
    vars: `
      --navy-950:#33070c;--navy-900:#4d0d14;--navy-800:#6b141d;--navy-700:#861c27;
      --brand-700:#a3122b;--brand-600:#c01a36;--brand-100:#f9d3d9;
      --bg:#fdf2f4;--card:#ffffff;--text:#3a0d15;--text-2:#6d303c;--text-3:#a1707b;
      --border:#f0d3d8;--green:#1f7a46;--green-bg:#d9f1e3;--amber:#a3650b;--amber-bg:#fbeed2;
      --red:#c01a36;--red-bg:#fbdde3;--blue:#2f6fb0;--blue-bg:#dbe9f8;
      --input-bg:#ffffff;--hover:#fdf5f7;
      --sidebar-text:#e8b0ba;--sidebar-heading:#ffffff;--sidebar-muted:#a06070;
      --sidebar-nav:#c08090;--sidebar-nav-hover:#f8d0d8;
      --shadow-sm:0 1px 2px rgba(58,13,21,.06);--shadow:0 4px 14px rgba(58,13,21,.08);--shadow-lg:0 12px 32px rgba(58,13,21,.16);
    `,
  },
  {
    id: 'teal',
    label: 'Teal',
    vars: `
      --navy-950:#042827;--navy-900:#073d3b;--navy-800:#0c5652;--navy-700:#126f6a;
      --brand-700:#087b76;--brand-600:#0b9992;--brand-100:#c9efec;
      --bg:#eef9f8;--card:#ffffff;--text:#08302e;--text-2:#33625f;--text-3:#729a96;
      --border:#cde7e4;--green:#0b8f6a;--green-bg:#cff1e5;--amber:#9c6a08;--amber-bg:#fbeecd;
      --red:#b02a26;--red-bg:#fbe0de;--blue:#1f6fb2;--blue-bg:#d9eaf9;
      --input-bg:#ffffff;--hover:#f1fbfa;
      --sidebar-text:#a8d4d0;--sidebar-heading:#ffffff;--sidebar-muted:#568a86;
      --sidebar-nav:#729a96;--sidebar-nav-hover:#c8e8e5;
      --shadow-sm:0 1px 2px rgba(8,48,46,.06);--shadow:0 4px 14px rgba(8,48,46,.08);--shadow-lg:0 12px 32px rgba(8,48,46,.16);
    `,
  },
  {
    id: 'rose-pink',
    label: 'Rose Pink',
    vars: `
      --navy-950:#3a0f22;--navy-900:#571832;--navy-800:#782344;--navy-700:#952e56;
      --brand-700:#b02f5d;--brand-600:#cd3d70;--brand-100:#fbd6e3;
      --bg:#fdf2f6;--card:#ffffff;--text:#3a1020;--text-2:#6d3448;--text-3:#a27487;
      --border:#f0d3de;--green:#1f7a46;--green-bg:#d9f1e3;--amber:#a3650b;--amber-bg:#fbeed2;
      --red:#b3263b;--red-bg:#fbdde3;--blue:#2f6fb0;--blue-bg:#dbe9f8;
      --input-bg:#ffffff;--hover:#fdf5f8;
      --sidebar-text:#e8b4c8;--sidebar-heading:#ffffff;--sidebar-muted:#a06880;
      --sidebar-nav:#c090a8;--sidebar-nav-hover:#f8d0e0;
      --shadow-sm:0 1px 2px rgba(58,16,32,.06);--shadow:0 4px 14px rgba(58,16,32,.08);--shadow-lg:0 12px 32px rgba(58,16,32,.16);
    `,
  },
  {
    id: 'gold',
    label: 'Gold',
    vars: `
      --navy-950:#2e2308;--navy-900:#463611;--navy-800:#5f4a19;--navy-700:#786020;
      --brand-700:#8a6412;--brand-600:#a87b18;--brand-100:#f6e8c6;
      --bg:#fbf7ea;--card:#fffdf6;--text:#33280d;--text-2:#66532c;--text-3:#9c875b;
      --border:#ecdfbe;--green:#1f7a46;--green-bg:#d9f1e3;--amber:#a3650b;--amber-bg:#fbe7c4;
      --red:#b02a1e;--red-bg:#fbe0dc;--blue:#2f6fb0;--blue-bg:#dbe9f8;
      --input-bg:#fffdf6;--hover:#fdfaf0;
      --sidebar-text:#ecd19c;--sidebar-heading:#ffffff;--sidebar-muted:#a08a5a;
      --sidebar-nav:#c8ac74;--sidebar-nav-hover:#f8e8c4;
      --shadow-sm:0 1px 2px rgba(51,40,13,.06);--shadow:0 4px 14px rgba(51,40,13,.08);--shadow-lg:0 12px 32px rgba(51,40,13,.16);
    `,
  },
  {
    id: 'indigo',
    label: 'Indigo',
    vars: `
      --navy-950:#121138;--navy-900:#1d1b57;--navy-800:#2c2979;--navy-700:#3b379b;
      --brand-700:#3d3dbe;--brand-600:#4b4bd8;--brand-100:#dcdcf9;
      --bg:#f2f2fc;--card:#ffffff;--text:#1b1a45;--text-2:#4a4880;--text-3:#8583ad;
      --border:#dbdaf0;--green:#227047;--green-bg:#d9f1e3;--amber:#a06a08;--amber-bg:#fbeecd;
      --red:#b0334a;--red-bg:#fbe0e5;--blue:#4b4bd8;--blue-bg:#e3e3fb;
      --input-bg:#ffffff;--hover:#f6f6fd;
      --sidebar-text:#c3c1e6;--sidebar-heading:#ffffff;--sidebar-muted:#7674a8;
      --sidebar-nav:#9c9ad0;--sidebar-nav-hover:#dedcf7;
      --shadow-sm:0 1px 2px rgba(27,26,69,.06);--shadow:0 4px 14px rgba(27,26,69,.08);--shadow-lg:0 12px 32px rgba(27,26,69,.16);
    `,
  },
  {
    id: 'slate-grey',
    label: 'Slate Grey',
    vars: `
      --navy-950:#161d24;--navy-900:#232d37;--navy-800:#33404d;--navy-700:#445463;
      --brand-700:#3d5567;--brand-600:#4d6a80;--brand-100:#dbe3ea;
      --bg:#f1f3f5;--card:#ffffff;--text:#1b232b;--text-2:#48555f;--text-3:#7f8b95;
      --border:#d9dfe5;--green:#2a7349;--green-bg:#d9f1e3;--amber:#946608;--amber-bg:#fbeecd;
      --red:#b0332c;--red-bg:#fbe0dd;--blue:#3d6b96;--blue-bg:#dce8f3;
      --input-bg:#ffffff;--hover:#f6f8fa;
      --sidebar-text:#c3ccd4;--sidebar-heading:#ffffff;--sidebar-muted:#6d7c88;
      --sidebar-nav:#96a4b0;--sidebar-nav-hover:#e4e9ee;
      --shadow-sm:0 1px 2px rgba(27,35,43,.05);--shadow:0 4px 14px rgba(27,35,43,.07);--shadow-lg:0 12px 32px rgba(27,35,43,.14);
    `,
  },
  {
    id: 'amoled-black',
    label: 'AMOLED Black',
    dark: true,
    vars: `
      --navy-950:#000000;--navy-900:#070707;--navy-800:#121212;--navy-700:#1e1e1e;
      --brand-700:#5f8dff;--brand-600:#7aa2ff;--brand-100:#1b2740;
      --bg:#000000;--card:#0a0a0a;--text:#f2f2f2;--text-2:#b3b3b3;--text-3:#7a7a7a;
      --border:#222222;--green:#4fd47f;--green-bg:#0e2a18;--amber:#ffbf47;--amber-bg:#33250a;
      --red:#ff6b63;--red-bg:#3a1210;--blue:#7aa2ff;--blue-bg:#121e33;
      --input-bg:#0f0f0f;--hover:#141414;
      --sidebar-text:#c0c0c0;--sidebar-heading:#ffffff;--sidebar-muted:#606060;
      --sidebar-nav:#909090;--sidebar-nav-hover:#e0e0e0;
      --shadow-sm:0 1px 2px rgba(0,0,0,.8);--shadow:0 4px 14px rgba(0,0,0,.85);--shadow-lg:0 12px 32px rgba(0,0,0,.95);
    `,
  },
  {
    id: 'mint-green',
    label: 'Mint Green',
    vars: `
      --navy-950:#0b3327;--navy-900:#124a39;--navy-800:#1a634d;--navy-700:#237c62;
      --brand-700:#128a6a;--brand-600:#17a882;--brand-100:#cff3e7;
      --bg:#eefaf5;--card:#ffffff;--text:#0d3328;--text-2:#3a6558;--text-3:#7ba295;
      --border:#cfe9df;--green:#17a882;--green-bg:#d2f4e8;--amber:#9c6a08;--amber-bg:#fbeecd;
      --red:#b02a26;--red-bg:#fbe0de;--blue:#2f7fb5;--blue-bg:#dbecf9;
      --input-bg:#ffffff;--hover:#f3fcf8;
      --sidebar-text:#b0ddcd;--sidebar-heading:#ffffff;--sidebar-muted:#588a79;
      --sidebar-nav:#78a294;--sidebar-nav-hover:#ccefe1;
      --shadow-sm:0 1px 2px rgba(13,51,40,.06);--shadow:0 4px 14px rgba(13,51,40,.08);--shadow-lg:0 12px 32px rgba(13,51,40,.16);
    `,
  },
];

export const DEFAULT_THEME_ID = 'modern-light';
export const THEME_STORAGE_KEY = 'punal:theme:v1';

/** Old ids (from earlier builds) map onto the current catalogue. */
const THEME_ALIASES: Record<string, string> = {
  light: 'modern-light',
  dark: 'midnight-dark',
  blue: 'classic-blue',
  purple: 'royal-purple',
  green: 'emerald-green',
  orange: 'sunset-orange',
  slate: 'slate-grey',
  crimson: 'ruby-red',
  gold: 'gold',
  teal: 'teal',
  mono: 'slate-grey',
  midnight: 'midnight-dark',
  rose: 'rose-pink',
  forest: 'emerald-green',
  indigo: 'indigo'
};

export function normalizeThemeId(themeId: string | null | undefined): string {
  const raw = (themeId || '').trim();
  if (!raw) return DEFAULT_THEME_ID;
  const mapped = THEME_ALIASES[raw] || raw;
  return THEMES.some((t) => t.id === mapped) ? mapped : DEFAULT_THEME_ID;
}

export function getTheme(themeId: string | null | undefined): ThemeDef {
  const id = normalizeThemeId(themeId);
  return THEMES.find((t) => t.id === id) || THEMES[1];
}

/**
 * The Punal Flex default theme is Modern Light and must stay exactly that on a
 * fresh install. An earlier build followed the OS dark-mode preference, which
 * changed the default look of the app; the theme is now always opt-in.
 */
export function defaultTheme(): string {
  return DEFAULT_THEME_ID;
}

export function loadTheme(): string {
  if (typeof window === 'undefined') return DEFAULT_THEME_ID;
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    if (stored) return normalizeThemeId(stored);
  } catch {
    /* storage unavailable */
  }
  return defaultTheme();
}

export function saveTheme(themeId: string): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(THEME_STORAGE_KEY, normalizeThemeId(themeId));
  } catch {
    /* storage unavailable */
  }
}

export function resolveThemeVars(themeId: string): string {
  return getTheme(themeId).vars;
}

const INJECTED_STYLE_ID = 'punal-theme-vars';
const PRINT_STYLE_ID = 'punal-invoice-print';

/** Apply the theme variables to the document root. */
export function applyTheme(themeId: string): void {
  if (typeof document === 'undefined') return;
  const theme = getTheme(themeId);
  let style = document.getElementById(INJECTED_STYLE_ID) as HTMLStyleElement | null;
  if (!style) {
    style = document.createElement('style');
    style.id = INJECTED_STYLE_ID;
    document.head.appendChild(style);
  }
  style.textContent = `:root { ${theme.vars} }`;
  document.documentElement.setAttribute('data-theme', theme.id);
  document.documentElement.style.colorScheme = theme.dark ? 'dark' : 'light';
}

/**
 * Pin the invoice paper to neutral print colours. This stylesheet is separate
 * from the UI theme, so PDF/JPG/print never inherit a dark UI palette.
 */
export function applyInvoicePrintCss(): void {
  if (typeof document === 'undefined') return;
  if (document.getElementById(PRINT_STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = PRINT_STYLE_ID;
  style.textContent = `
    .invoice-paper, .statement-paper {
      --navy-950:#052628; --navy-900:#0d2f31; --navy-800:#17494b; --navy-700:#226164;
      --brand-700:#0b7f81; --brand-600:#0d9193; --brand-100:#cdeeee;
      --text:#111111; --text-2:#334155; --text-3:#64748b;
      --border:#e2e8f0; --green:#059669; --red:#dc2626;
      background:#ffffff; color:#111111;
    }
  `;
  document.head.appendChild(style);
}
