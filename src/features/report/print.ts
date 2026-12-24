const ID = 'lunea-impression';
let clear: (() => void) | undefined;
/** To call once the journal is locked and the person is back: the report must not stay in the page. */
export const clearReport = () => clear?.();

/**
 * Prints a complete HTML document from the main page: a frame would depend on the security policy, and iOS may print
 * the page around it instead. The document stays hidden on screen, and the application is hidden on paper.
 * Returns false where the browser cannot print.
 */
export function printReport(html: string): boolean {
  if (typeof window.print !== 'function') return false;
  clear?.();
  const source = new DOMParser().parseFromString(html, 'text/html');
  const report = document.createElement('div'), style = document.createElement('style'), title = document.title;
  report.id = ID;
  report.setAttribute('aria-hidden', 'true');
  report.append(...Array.from(source.body.childNodes));
  style.textContent = `#${ID}{display:none}
@media print{
  ${Array.from(source.querySelectorAll('style'), item => item.textContent).join('\n')}
  html,body{height:auto!important;min-height:0!important;overflow:visible!important;display:block!important;position:static!important;margin:0!important;background:#fff!important}
  body>*{display:none!important}
  body>#${ID}{display:block!important}
}`;
  // Android draws the pages after print() returns, and again when the paper changes: `afterprint` alone comes too early.
  // The report leaves as soon as the person is back on the page.
  let armed = false, limit: ReturnType<typeof setTimeout>;
  const back = () => { if (armed && document.visibilityState === 'visible') remove(); };
  const arm = () => { armed = true; };
  const events = ['pointerdown', 'keydown', 'visibilitychange'];
  function remove() {
    clearTimeout(limit);
    clearTimeout(fallback);
    events.forEach(name => document.removeEventListener(name, back, true));
    window.removeEventListener('afterprint', arm);
    window.removeEventListener('pagehide', remove);
    report.remove();
    style.remove();
    document.title = title;
    clear = undefined;
  }
  clear = remove;
  events.forEach(name => document.addEventListener(name, back, true));
  window.addEventListener('afterprint', arm);
  window.addEventListener('pagehide', remove);
  const fallback = setTimeout(arm, 3000);
  limit = setTimeout(remove, 5 * 60_000);
  document.head.append(style);
  document.body.append(report);
  // Browsers offer the title as the name of the PDF.
  document.title = source.title;
  try { window.print(); return true; }
  catch { remove(); return false; }
}
