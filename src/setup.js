import { tr, setLanguage, languages, localize } from './i18n.js';
import { themes, applyShellTheme } from './appearance.js';

/**
 * Welcome: a short tour, then language, theme and data folder. Resolves once the choice is saved.
 * With `replay` it only shows the tour and changes nothing.
 */
export function setupScreen({ api, esc, icon, refreshIcons, language, settings, dataFolder, replay = false }) {
  return new Promise(resolve => {
    const draft = { language, theme: settings?.theme, useDefault: !dataFolder?.custom, plan: null };
    const steps = replay ? ['hello', 'features'] : ['hello', 'language', 'features', 'theme', 'folder', 'ready'];
    let step = 0, shown = -1, error = '', busy = false;
    const screen = document.createElement('div');
    screen.className = 'setup-screen';
    screen.setAttribute('role', 'dialog');
    screen.setAttribute('aria-modal', 'true');
    screen.setAttribute('aria-labelledby', 'setup-title');
    const app = document.querySelector('#app');
    const opener = document.activeElement;
    screen.innerHTML = '<div class="welcome-glow" aria-hidden="true"><i></i><i></i><i></i></div><div class="welcome-body"></div>';
    const body = screen.lastElementChild;
    app.inert = true;
    document.body.append(screen);

    const planNote = () => !draft.plan ? '' : draft.plan.mode === 'open'
      ? tr('This folder already has Seruli data: {sites} sites, {devices} devices. It will be opened as it is.', draft.plan)
      : draft.plan.mode === 'copy' ? tr('A new Seruli data folder will be created here.') : '';
    const folderPath = () => draft.useDefault ? dataFolder?.defaultPath : draft.plan?.path || (dataFolder?.custom ? dataFolder.path : '');
    const heading = (title, text) => `<h1 id="setup-title">${title}</h1><p class="welcome-lead">${text}</p>`;
    const feature = (symbol, title, text) => `<li><span class="connection-icon purple">${icon(symbol)}</span><div><strong>${title}</strong><small>${text}</small></div></li>`;

    const pages = {
      hello: () => `<div class="welcome-logo" aria-hidden="true">${'<i></i>'.repeat(5)}</div>${heading(tr('Welcome to Seruli'), tr('Your network toolbox: console, SSH and site notes in one place.'))}`,
      language: () => `${heading(tr('Choose your language'), 'เลือกภาษา / Choose a language')}<div class="setup-languages">${languages.map(l => `<label class="setup-option"><input type="radio" name="language" value="${l.id}" ${draft.language === l.id ? 'checked' : ''}/><span lang="${l.id}">${l.label}</span></label>`).join('')}</div>`,
      features: () => `${heading(tr('What you can do'), tr('Three things to start with.'))}<ul class="welcome-features">${feature('usb', tr('Connect to a device'), tr('Plug in a console cable, or type an IP address for SSH.'))}${feature('folder', tr('Keep every site tidy'), tr('Save devices per site and connect again with one click.'))}${feature('waypoints', tr('See the network'), tr('Draw the topology and check what is on the other end of a cable.'))}</ul>`,
      theme: () => `${heading(tr('Pick a look'), tr('You can change it any time in Settings.'))}<div class="theme-picker">${themes.map(t => `<label class="theme-choice"><input type="radio" name="theme" value="${t.id}" ${t.id === draft.theme ? 'checked' : ''}/><span class="theme-swatch" style="--swatch-bg:${t.bg};--swatch-fg:${t.fg};--swatch-accent:${t.accent};--swatch-ip:${t.ip}"><i></i><i></i><i></i></span><span>${t.name}<small>${tr(t.light ? 'Light' : 'Dark')}</small></span></label>`).join('')}</div>`,
      folder: () => `${heading(tr('Where to keep your work data'), tr('Sites, logs, config backups and topology are stored here. Saved passwords always stay on this computer.'))}
        <label class="setup-option"><input type="radio" name="folder" value="default" ${draft.useDefault ? 'checked' : ''}/><span>${tr('On this computer (recommended)')}<code>${esc(dataFolder?.defaultPath)}</code></span></label>
        <label class="setup-option"><input type="radio" name="folder" value="custom" ${draft.useDefault ? '' : 'checked'}/><span>${tr('A folder I choose')}<code>${esc(draft.useDefault ? '' : folderPath())}</code></span></label>
        <div class="setup-folder" ${draft.useDefault ? 'hidden' : ''}><button type="button" class="button secondary" id="setup-choose">${icon('folder')} ${tr('Choose folder…')}</button><p class="form-hint">${planNote()}</p><p class="form-hint">${tr('A cloud-synced folder also uploads your logs and configurations. Do not use it on two computers at the same time.')}</p></div>`,
      ready: () => `<div class="welcome-done" aria-hidden="true">${icon('check')}</div>${heading(tr('You are all set'), tr('Press the button and add your first site.'))}<dl class="welcome-summary"><div><dt>${tr('Language')}</dt><dd>${languages.find(l => l.id === draft.language)?.label}</dd></div><div><dt>${tr('Theme')}</dt><dd>${themes.find(t => t.id === draft.theme)?.name}</dd></div><div><dt>${tr('Data folder')}</dt><dd><code>${esc(folderPath())}</code></dd></div></dl>`,
    };

    function paint(focus) {
      const name = steps[step], last = step === steps.length - 1;
      const themeScroll = screen.querySelector('.theme-picker')?.scrollTop || 0;
      // Entrance animations play when the step changes, not on every choice.
      const entering = shown !== step;
      shown = step;
      const next = last ? (replay ? tr('Done') : tr('Start using Seruli')) : step === 0 ? tr('Get started') : tr('Continue');
      body.innerHTML = `<form class="setup-card ${entering ? 'entering' : ''}" data-step="${name}">
          <div class="welcome-page">${pages[name]()}</div>
          <div class="form-error" role="alert">${error ? esc(tr(error)) : ''}</div>
          <footer class="welcome-footer">
            <button type="button" class="button secondary" id="setup-back" ${step ? '' : 'hidden'}>${tr('Back')}</button>
            <ol class="welcome-dots" aria-label="${tr('Step {n} of {total}', { n: step + 1, total: steps.length })}">${steps.map((s, i) => `<li ${i === step ? 'class="current"' : ''}></li>`).join('')}</ol>
            <button type="submit" class="button primary" ${busy ? 'disabled' : ''}>${next} ${icon('arrow-right')}</button>
          </footer>
        </form>
        <p class="welcome-credit">Seruli · 9krits</p>`;
      refreshIcons();
      const picker = screen.querySelector('.theme-picker');
      if (picker) picker.scrollTop = themeScroll;
      screen.querySelector(focus || '[type="submit"]')?.focus({ preventScroll: true });
    }
    function close() {
      screen.remove();
      app.inert = false;
      opener?.focus?.();
      resolve();
    }

    screen.addEventListener('change', event => {
      const { name, value } = event.target;
      error = '';
      if (name === 'language') { draft.language = value; setLanguage(value); localize(); }
      if (name === 'theme') { draft.theme = value; applyShellTheme({ ...settings, theme: value }); }
      if (name === 'folder') draft.useDefault = value === 'default';
      paint(`input[name="${name}"][value="${value}"]`);
    });
    screen.addEventListener('keydown', event => { if (replay && event.key === 'Escape') close(); });
    screen.addEventListener('click', async event => {
      if (event.target.closest('#setup-back')) { step--; error = ''; paint(); return; }
      if (!event.target.closest('#setup-choose')) return;
      error = '';
      try { draft.plan = await api.chooseDataFolder() || draft.plan; } catch (e) { error = e.message; }
      paint('#setup-choose');
    });
    screen.addEventListener('submit', async event => {
      event.preventDefault();
      if (busy) return;
      error = '';
      if (steps[step] === 'folder' && !draft.useDefault && !draft.plan && !dataFolder?.custom) { error = 'Choose a folder first.'; paint(); return; }
      if (step < steps.length - 1) { step++; paint(); return; }
      if (replay) { close(); return; }
      busy = true; paint();
      try {
        await api.completeSetup({ language: draft.language, theme: draft.theme, useDefault: draft.useDefault });
        close();
      } catch (e) { busy = false; error = e.message; paint(); }
    });
    paint();
  });
}
