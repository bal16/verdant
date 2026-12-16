/**
 * Font configuration for Fontsource-based font loading.
 * Fonts are loaded via CSS @import in globals.css.
 * The SpendSense theme CSS references fonts by their family names.
 *
 * No fontVariables class string is needed since fonts are loaded at the CSS level.
 */

export const fonts = {
  sans: { family: 'Plus Jakarta Sans Variable', variable: '--font-sans' }
} as const;

// Legacy export - no longer needed since fonts are CSS-level
export const fontVariables = '';
