// HTML and plain-text email layout (PM0.2-S10): inline styles, 600 px max width, `lang` set.
// Every string passed in is already escaped for its part by render.ts.

export type LayoutParts = {
  lang: string;
  paragraphs: readonly string[];
  action?: { label: string; url: string };
  signature: string;
  ignoreNotice: string;
  footer: string;
};

export function htmlLayout(parts: LayoutParts): string {
  const paragraphs = parts.paragraphs
    .map((p) => `<p style="margin:0 0 16px;line-height:1.5">${p}</p>`)
    .join('');
  const action = parts.action
    ? `<p style="margin:24px 0"><a href="${parts.action.url}" style="background:#1f5f4a;color:#ffffff;padding:12px 20px;border-radius:6px;text-decoration:none;display:inline-block">${parts.action.label}</a></p>`
    : '';
  return `<!doctype html><html lang="${parts.lang}"><head><meta charset="utf-8"></head><body style="margin:0;background:#f5f5f2"><div style="max-width:600px;margin:0 auto;padding:24px;font-family:Arial,Helvetica,sans-serif;color:#1d1d1b;background:#ffffff">${paragraphs}${action}<p style="margin:24px 0 0">${parts.signature}</p><p style="margin:16px 0 0;font-size:13px;color:#5c5c58">${parts.ignoreNotice}</p><p style="margin:16px 0 0;font-size:12px;color:#5c5c58">${parts.footer}</p></div></body></html>`;
}

export function textLayout(parts: LayoutParts): string {
  const action = parts.action ? [`${parts.action.label}: ${parts.action.url}`] : [];
  return [...parts.paragraphs, ...action, parts.signature, '', parts.ignoreNotice, '', parts.footer]
    .join('\n\n')
    .replace(/\n{3,}/g, '\n\n');
}
