/**
 * Plain text to safe HTML, for the pages edited on Admin → Pages.
 *
 *   A blank line            starts a new paragraph
 *   ## Heading              a heading (### for a smaller one)
 *   - item                  a bullet (consecutive lines make one list)
 *   **words**               bold
 *   [words](https://…)      a link; also [words](/terms) or [words](mailto:…)
 *   https://… and a@b.com   become links by themselves
 *
 * Everything is escaped first, so nothing typed can become HTML: no
 * scripts, no styles, no surprise markup. Links are limited to https,
 * mailto and paths on this site.
 */

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const SAFE_HREF = /^(https:\/\/[^\s]+|mailto:[^\s@]+@[^\s]+|\/[^\s]*)$/i;

function link(href: string, label: string): string {
  const external = /^https:/i.test(href);
  return `<a href="${href}"${external ? ' rel="noopener noreferrer"' : ''}>${label}</a>`;
}

/** One line of already-escaped text, with links and bold applied. */
function inline(escaped: string): string {
  // [words](target) first, then bare web and email addresses, in one pass so
  // an address inside a written link is never linked twice.
  const pattern = /\[([^\]]+)\]\(([^)\s]+)\)|(https:\/\/[^\s<]+[^\s<.,;:!?)\]'"])|([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/g;
  const linked = escaped.replace(pattern, (whole, label, target, url, email) => {
    if (label !== undefined) return SAFE_HREF.test(target) ? link(target, label) : whole;
    if (url !== undefined) return link(url, url);
    return link(`mailto:${email}`, email);
  });
  return linked.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
}

export function renderSimpleText(source: string | null | undefined): string {
  const text = String(source ?? '').replace(/\r\n?/g, '\n').trim();
  if (!text) return '';
  const out: string[] = [];

  for (const block of text.split(/\n\s*\n/)) {
    const lines = block.split('\n').map((l) => l.trimEnd()).filter((l) => l.trim() !== '');
    let paragraph: string[] = [];
    let list: string[] = [];
    const flush = () => {
      if (paragraph.length) out.push(`<p>${paragraph.map((l) => inline(escapeHtml(l.trim()))).join('<br>')}</p>`);
      if (list.length) out.push(`<ul>${list.map((l) => `<li>${inline(escapeHtml(l))}</li>`).join('')}</ul>`);
      paragraph = [];
      list = [];
    };
    for (const line of lines) {
      const t = line.trim();
      const heading = /^(#{2,3})\s+(.+)$/.exec(t);
      if (heading) {
        flush();
        const level = heading[1].length === 2 ? 'h2' : 'h3';
        out.push(`<${level}>${inline(escapeHtml(heading[2]))}</${level}>`);
      } else if (/^[-*]\s+/.test(t)) {
        if (paragraph.length) { const p = paragraph; paragraph = []; out.push(`<p>${p.map((l) => inline(escapeHtml(l.trim()))).join('<br>')}</p>`); }
        list.push(t.replace(/^[-*]\s+/, ''));
      } else {
        if (list.length) { const l = list; list = []; out.push(`<ul>${l.map((x) => `<li>${inline(escapeHtml(x))}</li>`).join('')}</ul>`); }
        paragraph.push(t);
      }
    }
    flush();
  }
  return out.join('\n');
}

/** The keys of the pages edited on Admin → Pages. */
export const EDITABLE_PAGES = [
  { key: 'page.privacy', path: '/privacy', title: 'Privacy' },
  { key: 'page.terms', path: '/terms', title: 'Terms of use' },
  { key: 'page.accessibility', path: '/accessibility', title: 'Accessibility' },
] as const;

/**
 * An edited page's body and "last updated" month, or null to keep the
 * built-in text (block missing, switched off, or left empty).
 */
export function editedPage(
  block: { payload?: Record<string, unknown> } | undefined
): { html: string; updated: string | null } | null {
  const body = typeof block?.payload?.body === 'string' ? block.payload.body : '';
  const html = renderSimpleText(body);
  if (!html) return null;
  const raw = typeof block?.payload?.updated === 'string' ? block.payload.updated : '';
  const date = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? new Date(`${raw}T12:00:00Z`) : null;
  return {
    html,
    updated: date ? date.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }) : null,
  };
}
