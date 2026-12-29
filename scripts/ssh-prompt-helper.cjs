// Answers the in-app SSH questions by clicking their real buttons, and counts any OS dialog about SSH (there should be none).
function install() {
  if (window.__ssh) return;
  window.__ssh = { log: [], answer: 'yes', legacy: 'yes', remember: false };
  new MutationObserver(() => {
    const form = document.querySelector('#ssh-prompt[open] form');
    if (!form || form.dataset.seen) return;
    form.dataset.seen = '1';
    const state = window.__ssh, title = form.querySelector('h2').textContent;
    const buttons = [...form.querySelectorAll('[data-answer]')];
    state.log.push({ title, text: form.innerText, buttons: buttons.map(b => b.textContent), focus: document.activeElement?.dataset.answer });
    const answer = title.startsWith('Use legacy SSH') ? state.legacy : state.answer;
    if (answer === 'hold') return;
    const remember = form.querySelector('[name="remember"]');
    if (remember) remember.checked = state.remember;
    form.querySelector(`[data-answer="${answer}"]`).click();
  }).observe(document, { subtree: true, childList: true });
}
module.exports = async function sshPromptHelper(app, page) {
  await app.evaluate(({ dialog }) => { global.osDialogs = 0; dialog.showMessageBox = async (...args) => {
    // Other confirmations, such as replacing Sites on import, are still the system's and are accepted here.
    if (/SSH|host key/i.test(args.at(-1).message || '')) { global.osDialogs++; return { response: 0 }; }
    return { response: 1 };
  }; });
  await page.addInitScript(install);
  await page.evaluate(install);
  return {
    set: values => page.evaluate(v => Object.assign(window.__ssh, v), values),
    log: () => page.evaluate(() => window.__ssh.log),
    clear: () => page.evaluate(() => { window.__ssh.log = []; }),
    osDialogs: () => app.evaluate(() => global.osDialogs),
  };
};
