import { tr, setLanguage, languages, localize } from './i18n.js';
import { themes, applyShellTheme } from './appearance.js';

/** First-run screen: language, theme and data folder. Resolves once the choice is saved. */
export function setupScreen({ api, esc, icon, refreshIcons, language, settings, dataFolder }) {
  return new Promise(resolve => {
    const draft = { language, theme: settings.theme, useDefault: !dataFolder?.custom, plan: null };
    let error = '', busy = false;
    const screen = document.createElement('div');
    screen.className = 'setup-screen';
    screen.setAttribute('role', 'dialog');
    screen.setAttribute('aria-modal', 'true');
    screen.setAttribute('aria-labelledby', 'setup-title');
    const app = document.querySelector('#app');
    app.inert = true;
    document.body.append(screen);

    const planNote = () => !draft.plan ? '' : draft.plan.mode === 'open'
      ? tr('This folder already has Seruli data: {sites} sites, {devices} devices. It will be opened as it is.', draft.plan)
      : draft.plan.mode === 'copy' ? tr('A new Seruli data folder will be created here.') : '';

    function paint(focus) {
      const scroll = screen.scrollTop;
      screen.innerHTML = `<form class="setup-card">
        <header><span class="brand-mark">${icon('audio-lines')}</span><div><h1 id="setup-title">${tr('Welcome to Seruli')}</h1><p>${tr('Set up this computer before you start. You can change the language and theme later.')}</p></div></header>
        <fieldset><legend>${tr('Language')} / ${draft.language === 'th' ? 'Language' : 'ภาษา'}</legend><div class="setup-languages">${languages.map(l => `<label class="setup-option"><input type="radio" name="language" value="${l.id}" ${draft.language === l.id ? 'checked' : ''}/><span lang="${l.id}">${l.label}</span></label>`).join('')}</div></fieldset>
        <fieldset><legend>${tr('Theme')}</legend><div class="theme-picker">${themes.map(t => `<label class="theme-choice"><input type="radio" name="theme" value="${t.id}" ${t.id === draft.theme ? 'checked' : ''}/><span class="theme-swatch" style="--swatch-bg:${t.bg};--swatch-fg:${t.fg};--swatch-accent:${t.accent};--swatch-ip:${t.ip}"><i></i><i></i><i></i></span><span>${t.name}<small>${tr(t.light ? 'Light' : 'Dark')}</small></span></label>`).join('')}</div></fieldset>
        <fieldset><legend>${tr('Where to keep your work data')}</legend>
          <label class="setup-option"><input type="radio" name="folder" value="default" ${draft.useDefault ? 'checked' : ''}/><span>${tr('On this computer (recommended)')}<code>${esc(dataFolder?.defaultPath)}</code></span></label>
          <label class="setup-option"><input type="radio" name="folder" value="custom" ${draft.useDefault ? '' : 'checked'}/><span>${tr('A folder I choose')}<code>${esc(draft.plan?.path || (dataFolder?.custom ? dataFolder.path : ''))}</code></span></label>
          <div class="setup-folder" ${draft.useDefault ? 'hidden' : ''}><button type="button" class="button secondary" id="setup-choose">${icon('folder')} ${tr('Choose folder…')}</button><p class="form-hint">${planNote()}</p><p class="form-hint">${tr('A cloud-synced folder also uploads your logs and configurations. Do not use it on two computers at the same time.')}</p></div>
          <p class="form-hint">${tr('Sites, logs, config backups and topology are stored here. Saved passwords always stay on this computer.')}</p></fieldset>
        <div class="form-error" role="alert">${error ? esc(tr(error)) : ''}</div>
        <button type="submit" class="button primary" ${busy ? 'disabled' : ''}>${tr('Start using Seruli')} ${icon('arrow-right')}</button>
      </form>`;
      refreshIcons();
      screen.scrollTop = scroll;
      if (focus) screen.querySelector(focus)?.focus({ preventScroll: true });
      if (error) screen.querySelector('.form-error').scrollIntoView({ block: 'nearest' });
    }

    screen.addEventListener('change', event => {
      const { name, value } = event.target;
      error = '';
      if (name === 'language') { draft.language = value; setLanguage(value); localize(); }
      if (name === 'theme') { draft.theme = value; applyShellTheme({ ...settings, theme: value }); }
      if (name === 'folder') draft.useDefault = value === 'default';
      paint(`input[name="${name}"][value="${value}"]`);
    });
    screen.addEventListener('click', async event => {
      if (!event.target.closest('#setup-choose')) return;
      error = '';
      try { draft.plan = await api.chooseDataFolder() || draft.plan; } catch (e) { error = e.message; }
      paint('#setup-choose');
    });
    screen.addEventListener('submit', async event => {
      event.preventDefault();
      if (busy) return;
      if (!draft.useDefault && !draft.plan && !dataFolder?.custom) { error = 'Choose a folder first.'; paint(); return; }
      busy = true; error = ''; paint();
      try {
        await api.completeSetup({ language: draft.language, theme: draft.theme, useDefault: draft.useDefault });
        screen.remove(); app.inert = false; resolve();
      } catch (e) { busy = false; error = e.message; paint(); }
    });
    paint('input[name="language"]:checked');
  });
}
