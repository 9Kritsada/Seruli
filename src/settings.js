import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { tr, languages, language } from './i18n.js';
import { defaults, themes, themeById, normalizeSettings, terminalOptions } from './appearance.js';
import { attachHighlights } from './highlight.js';

const sample = 'Core-SW1# show ip interface brief\r\n\r\nInterface       IP-Address       Status\r\nGi1/0/1         10.0.0.1         up\r\nGi1/0/2         192.168.10.1     down\r\nVlan20          172.16.20.254    up\r\n\r\nMAC 00:1A:2B:3C:4D:5E\r\nCore-SW1# ';

/**
 * Theme and terminal text controls with a live preview. Every change is applied and saved at once.
 * Used by the Settings page and by the terminal toolbar; returns a dispose function.
 */
export function mountAppearance(host, { get, change, esc, icon, refreshIcons }) {
  let filter = 'all';
  const settings = get();
  host.innerHTML = `<div class="look">
    <div class="look-controls">
      <section class="set-card"><div class="set-card-head"><h3>${tr('Color theme')}</h3><div class="segmented" role="group" aria-label="${tr('Show themes')}">${[['all', tr('All')], ['dark', tr('Dark')], ['light', tr('Light')]].map(([id, label]) => `<button type="button" data-filter="${id}" aria-pressed="${id === filter}">${label}</button>`).join('')}</div></div>
        <p class="appearance-help">${tr('Click a theme to use it. It changes the whole app.')}</p>
        <div class="theme-picker">${themes.map(t => `<label class="theme-choice" data-tone="${t.light ? 'light' : 'dark'}"><input type="radio" name="theme" value="${t.id}" ${t.id === settings.theme ? 'checked' : ''}/><span class="theme-swatch" style="--swatch-bg:${t.bg};--swatch-fg:${t.fg};--swatch-accent:${t.accent};--swatch-ip:${t.ip}"><i></i><i></i><i></i></span><span>${t.name}<small>${tr(t.light ? 'Light' : 'Dark')}</small></span><span class="theme-check">${icon('check')}</span></label>`).join('')}</div></section>
      <section class="set-card"><h3>${tr('Terminal text')}</h3>
        <div class="look-row"><label class="field">${tr('Font size')}<span class="font-size-control"><button type="button" data-step="-1" aria-label="${tr('Decrease font size')}">−</button><input name="fontSize" aria-label="${tr('Terminal font size')}" type="number" min="10" max="24" step="1" value="${settings.fontSize}"/><span>px</span><button type="button" data-step="1" aria-label="${tr('Increase font size')}">+</button></span></label>
        <label class="field">${tr('Line spacing')}<select name="lineHeight" aria-label="${tr('Line spacing')}">${[1.1, 1.2, 1.35, 1.5].map(n => `<option value="${n}" ${n === settings.lineHeight ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>
        <label class="check-field"><input name="highlight" type="checkbox" ${settings.highlight ? 'checked' : ''}/> ${tr('Highlight network details')}</label>
        <p class="appearance-help">${tr('Color IP addresses, interfaces and connection status.')}</p></section>
      <button type="button" class="button secondary" data-reset>${tr('Reset defaults')}</button>
    </div>
    <div class="appearance-preview"><div class="preview-label"><span>${tr('Preview')}</span><span class="preview-size"></span></div><div id="appearance-preview-terminal" aria-label="${tr('Terminal appearance preview')}"></div><div class="preview-legend"><span class="legend-ip">${tr('IP address')}</span><span class="legend-interface">${tr('Interface')}</span><span class="legend-success">${tr('Up / connected')}</span><span class="legend-error">${tr('Down / error')}</span></div></div>
  </div>`;
  refreshIcons();

  const $ = selector => host.querySelector(selector);
  const preview = new Terminal({ allowProposedApi: true, ...terminalOptions(settings), cols: 52, rows: 12, cursorBlink: false, fontFamily: '"SFMono-Regular", Consolas, "Liberation Mono", monospace', scrollback: 20, disableStdin: true });
  const fit = new FitAddon();
  preview.loadAddon(fit);
  preview.open($('#appearance-preview-terminal'));
  const highlights = attachHighlights(preview, get, () => themeById(get().theme));
  preview.write(sample, () => highlights.refresh());

  function paint() {
    const next = get(), theme = themeById(next.theme), box = $('.appearance-preview');
    preview.options = terminalOptions(next);
    fit.fit();
    highlights.refresh();
    for (const [name, value] of Object.entries({ '--preview-bg': theme.bg, '--preview-fg': theme.fg, '--preview-muted': theme.muted, '--preview-ip': theme.semantic.ip, '--preview-interface': theme.semantic.interface, '--preview-success': theme.semantic.success, '--preview-error': theme.semantic.error })) box.style.setProperty(name, value);
    $('.preview-size').textContent = next.fontSize + ' px';
  }
  async function apply(patch) {
    await change(normalizeSettings({ ...get(), ...patch }));
    paint();
  }
  const size = () => $('input[name="fontSize"]');

  host.firstElementChild.addEventListener('change', event => {
    const { name, value, checked } = event.target;
    if (name === 'theme') apply({ theme: value });
    if (name === 'highlight') apply({ highlight: checked });
    if (name === 'lineHeight') apply({ lineHeight: Number(value) });
    if (name === 'fontSize') { size().value = Math.min(24, Math.max(10, Number(value) || defaults.fontSize)); apply({ fontSize: Number(size().value) }); }
  });
  host.firstElementChild.addEventListener('click', event => {
    const step = event.target.closest('[data-step]')?.dataset.step;
    if (step) { size().value = Math.min(24, Math.max(10, get().fontSize + Number(step))); apply({ fontSize: Number(size().value) }); }
    const tone = event.target.closest('[data-filter]')?.dataset.filter;
    if (tone) {
      filter = tone;
      host.querySelectorAll('[data-filter]').forEach(button => button.setAttribute('aria-pressed', button.dataset.filter === filter));
      host.querySelectorAll('.theme-choice').forEach(choice => { choice.hidden = filter !== 'all' && choice.dataset.tone !== filter; });
    }
    if (event.target.closest('[data-reset]')) {
      size().value = defaults.fontSize;
      $('select[name="lineHeight"]').value = defaults.lineHeight;
      $('input[name="highlight"]').checked = defaults.highlight;
      $(`input[name="theme"][value="${defaults.theme}"]`).checked = true;
      apply(defaults);
    }
  });
  paint();
  const picker = $('.theme-picker'), chosen = picker.querySelector('input:checked')?.closest('label');
  if (chosen) picker.scrollTop += chosen.getBoundingClientRect().top - picker.getBoundingClientRect().top - (picker.clientHeight - chosen.offsetHeight) / 2;
  return () => { highlights.dispose(); preview.dispose(); };
}

export const settingsSections = () => [
  ['general', 'globe', tr('General'), tr('Language of the app.')],
  ['appearance', 'settings-2', tr('Appearance'), tr('Colors and terminal text. Changes are saved as you make them.')],
  ['connections', 'key-round', tr('Connections'), tr('Saved sign-ins and trusted devices.')],
  ['data', 'hard-drive', tr('Data & sync'), tr('Share, back up and find your saved sites.')],
  ['about', 'info', tr('About'), tr('Version and credits.')],
];

const task = (symbol, title, text, buttons, extra = '') => `<article class="set-card set-task"><span class="connection-icon purple"><i data-lucide="${symbol}"></i></span><div><h3>${title}</h3><p>${text}</p>${extra}</div><div class="set-actions">${buttons}</div></article>`;

/** The Settings page. `panel` renders the connections section, which belongs to the caller. */
export function renderSettings({ host, tab, esc, icon, refreshIcons, appearance, connections, dataFolder, desktop, inventory }) {
  const sections = settingsSections();
  const current = sections.find(section => section[0] === tab) || sections[0];
  const [id, , title, text] = current;
  host.innerHTML = `<div class="settings">
    <nav class="settings-nav" aria-label="${tr('Settings sections')}"><h1>${tr('Settings')}</h1>${sections.map(([key, symbol, label]) => `<button type="button" data-settings="${key}" ${key === id ? 'aria-current="page"' : ''}>${icon(symbol)}<span>${label}</span></button>`).join('')}</nav>
    <section class="settings-body"><header><h2>${title}</h2><p>${text}</p></header><div class="settings-panel"></div></section>
  </div>`;
  const panel = host.querySelector('.settings-panel');
  if (id === 'appearance') return mountAppearance(panel, appearance);
  if (id === 'general') {
    panel.innerHTML = `<div class="set-card"><h3>${tr('Language')}</h3><div class="setup-languages">${languages.map(l => `<label class="setup-option"><input type="radio" name="language" value="${l.id}" ${l.id === language() ? 'checked' : ''}/><span lang="${l.id}">${l.label}</span></label>`).join('')}</div></div>`;
  }
  if (id === 'connections') connections(panel);
  if (id === 'data') {
    const linked = inventory?.linked;
    panel.innerHTML = task('folder-cog', tr('Use the same sites on two computers'), linked ? tr('Sites are syncing through a shared file.') : tr('Keep one site list in Google Drive or another synced folder.'), `<button type="button" class="button ${linked ? 'secondary' : 'primary'}" data-action="site-file">${tr('Site data file')}</button>`)
      + task('upload', tr('Back up your sites'), tr('Save all sites and devices to one file. Passwords are not included.'), `<button type="button" class="button secondary" data-action="export">${tr('Export workspace')}</button>`)
      + task('download', tr('Restore or move from another computer'), tr('Load a file made with Export. It replaces the current site list.'), `<button type="button" class="button secondary" data-action="import">${tr('Import workspace')}</button>`)
      + task('hard-drive', tr('Where your work is kept'), desktop ? tr('Sites, logs, config snapshots and topology are saved in this folder.') : tr('This browser preview keeps data in the browser.'), desktop ? `<button type="button" class="button secondary" data-action="open-data-folder">${tr('Open folder')}</button><button type="button" class="button secondary" data-action="change-data-folder">${tr('Change folder')}</button>` : '', dataFolder?.path ? `<code class="storage-path">${esc(dataFolder.path)}</code>` : '');
  }
  if (id === 'about') {
    panel.innerHTML = `<div class="set-card about-hero"><span class="brand-mark about-mark">${icon('audio-lines')}</span><h3>Seruli</h3><p>${tr('Network workspace for Serial console and SSH.')}</p><p class="about-version">${tr('Version {version}', { version: __APP_VERSION__ })}</p></div>`
      + task('globe', tr('Made by {name}', { name: '9krits' }), tr('Design and development of Seruli.'), `<button type="button" class="button primary" data-action="website">9krits.com ${icon('arrow-up-right')}</button>`)
      + task('download', tr('Updates'), tr('Check GitHub for a newer version of Seruli.'), `<button type="button" class="button secondary" data-action="check-update">${tr('Check for updates')}</button>`)
      + task('notebook-pen', tr('What is new'), tr('What changed in each version of Seruli.'), `<button type="button" class="button secondary" data-action="release-notes">${tr('Release notes')}</button>`)
      + task('circle-help', tr('New to Seruli?'), tr('Watch the short welcome tour again.'), `<button type="button" class="button secondary" data-action="tour">${tr('Show tour')}</button>`);
  }
  refreshIcons();
  return () => {};
}
