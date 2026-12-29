import th from '../shared/locales/th.json';
import { translate } from '../shared/i18n.mjs';
export const languages = [{ id: 'en', label: 'English (US)', locale: 'en-US' }, { id: 'th', label: 'ไทย', locale: 'th-TH' }];
let current = 'en';
export const language = () => current;
export const locale = () => languages.find(l => l.id === current).locale;
// Errors from the main process arrive wrapped by Electron; strip that so they can be matched.
const ipcPrefix = /^Error invoking remote method '[^']+': (?:\w*Error: )?/;
export const tr = (key, values) => translate(current === 'th' ? th : null, typeof key === 'string' ? key.replace(ipcPrefix, '') : key, values);
export function setLanguage(id) { current = id === 'th' ? 'th' : 'en'; document.documentElement.lang = current; }
/** Updates markup that is rendered once, such as the sidebar and open terminal toolbars. */
export function localize(root = document) {
  for (const [data, apply] of [['i18n', (el, v) => { el.textContent = v; }], ['i18nTitle', (el, v) => { el.title = v; }], ['i18nLabel', (el, v) => el.setAttribute('aria-label', v)], ['i18nPlaceholder', (el, v) => { el.placeholder = v; }]]) {
    const attr = 'data-' + data.replace(/[A-Z]/g, c => '-' + c.toLowerCase());
    root.querySelectorAll('[' + attr + ']').forEach(el => apply(el, tr(el.dataset[data])));
  }
}
