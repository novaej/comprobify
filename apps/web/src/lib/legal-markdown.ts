import MarkdownIt from 'markdown-it';

// Raw HTML off: the texts are Markdown only, so nothing in them can inject markup.
const markdown = new MarkdownIt({ html: false, linkify: true });

// A legal text as HTML, without its own first heading, which the page shows as its title. Only
// the display drops it; a stored copy stays exactly as accepted.
export const legalHtml = (text: string): string => markdown.render(text.replace(/^# .*\n+/, ''));

// The URL's name for each text, here and in the app's /legal.
export const LEGAL_SLUGS = { terms: 'TERMS', privacy: 'PRIVACY', dpa: 'DPA' } as const;
export const legalSlug = (type: string) =>
  Object.entries(LEGAL_SLUGS).find(([, value]) => value === type)?.[0] ?? type.toLowerCase();
