const { createHash } = require('node:crypto');
const { utils } = require('ssh2');
const { DEFAULT_SERVER_HOST_KEY } = require('ssh2/lib/protocol/constants.js');

// Older workspaces stored a single, untyped SHA-256 value per endpoint.
// Only bind it to a site and key type after a successful, verified login.
function keysFor(knownHosts, { endpoint, scope }) {
  const entry = knownHosts[endpoint];
  return typeof entry === 'string' ? { unknown: entry } : entry?.[scope] || {};
}

function hostTarget(endpoint, context) {
  return { endpoint, scope: context.siteId ? `site:${context.siteId}` : 'quick' };
}

function preferredHostKeys(knownHosts, target) {
  const pins = keysFor(knownHosts, target);
  const known = name => Object.hasOwn(pins, name.startsWith('rsa-sha2-') ? 'ssh-rsa' : name);
  // Preserve ssh2's defaults and RSA SHA-2 ordering. Never enable legacy algorithms here.
  return DEFAULT_SERVER_HOST_KEY.slice().sort((a, b) => Number(known(b)) - Number(known(a)));
}

function inspectHostKey(knownHosts, target, rawKey) {
  const keyType = utils.parseKey(rawKey).type;
  if (!keyType) throw new Error('Unrecognized SSH host key.');
  const fingerprint = 'SHA256:' + createHash('sha256').update(rawKey).digest('base64').replace(/=+$/, '');
  const pins = keysFor(knownHosts, target);
  const previous = pins[keyType] ?? pins.unknown;
  const action = previous === fingerprint ? 'match'
    : previous ? 'replace' : Object.keys(pins).length ? 'add' : 'trust';
  return { target, pins, keyType, fingerprint, action };
}

function checkCurrent(knownHosts, review) {
  const current = keysFor(knownHosts, review.target);
  if (current[review.keyType] === review.fingerprint) return;
  if (Object.keys(current).length !== Object.keys(review.pins).length
    || Object.entries(current).some(([type, value]) => review.pins[type] !== value)) {
    throw new Error('The saved SSH host keys changed during review. Reconnect to check again.');
  }
}

function saveHostKey(knownHosts, review) {
  checkCurrent(knownHosts, review);
  const { target: { endpoint, scope }, keyType, fingerprint } = review;
  const entry = knownHosts[endpoint];
  const sites = typeof entry === 'string' ? {} : entry;
  return {
    ...knownHosts,
    [endpoint]: { ...sites, [scope]: { ...sites?.[scope], [keyType]: fingerprint } },
  };
}

function legacyId({endpoint, scope}) {
  return JSON.stringify([endpoint, scope]);
}

function savedLegacy(store, target) {
  const saved = store.sshLegacy?.[legacyId(target)];
  if (saved?.fingerprint && keysFor(store.knownHosts, target)[saved.keyType] === saved.fingerprint) return saved;
}

function saveVerifiedHost(store, review, algorithms) {
  const { target, keyType, fingerprint } = review;
  const next = { ...store, knownHosts: saveHostKey(store.knownHosts, review) };
  const prior = savedLegacy(store, target);
  if (Object.keys(algorithms).length || (prior?.keyType === keyType && prior.fingerprint !== fingerprint)) {
    const sshLegacy = { ...store.sshLegacy };
    const id = legacyId(target);
    if (Object.keys(algorithms).length) {
      sshLegacy[id] = { keyType, fingerprint, algorithms };
    } else {
      delete sshLegacy[id];
    }
    next.sshLegacy = sshLegacy;
  }
  return next;
}

// The caller passes the app's translator; without one the English text is used.
const english = (text, values = {}) => text.replace(/\{(\w+)\}/g, (match, name) => name in values ? values[name] : match);

function hostPrompt(review, context, legacyWarning = '', tr = english) {
  const { target: { endpoint }, action, keyType, fingerprint, pins } = review;
  const values = { endpoint };
  const [message, confirm] = action === 'trust' ? [tr('Trust SSH host {endpoint}?', values), tr('Trust and connect')]
    : action === 'add' ? [tr('New SSH key type for {endpoint}', values), tr('Add and connect')]
      : action === 'replace' ? [tr('SSH host key changed for {endpoint}', values), tr('Replace and connect')]
        : [tr('Use legacy SSH for {endpoint}?', values), tr('Allow once and connect')];
  const saved = Object.entries(pins)
    .filter(([type]) => action !== 'replace' || type === keyType || type === 'unknown')
    .map(([type, pin]) => `${tr('Saved fingerprint')}${type === 'unknown' ? '' : ' · ' + type}\n${pin}`);
  const detail = [
    [context.siteName, context.deviceName].join(' · ').replace(/[\r\n]/g, ' '),
    action === 'replace' && tr('This may be a different device or an intercepted connection.'),
    legacyWarning,
    ...saved,
    `${tr('Presented fingerprint')} · ${keyType}\n${fingerprint}`,
    tr('Verify the presented fingerprint with the device administrator or console before continuing. Cancel if unsure.'),
  ].filter(Boolean).join('\n\n');
  return { type: 'warning', message, detail, buttons: [tr('Cancel'), confirm], defaultId: 0, cancelId: 0 };
}

function listKnownHosts({ knownHosts, sites, sshLegacy }) {
  const names = new Map(sites.map(site => ['site:' + site.id, site.name]));
  const rows = [];
  for (const [endpoint, entry] of Object.entries(knownHosts)) {
    if (typeof entry === 'string') {
      rows.push({ endpoint, siteName: 'Earlier workspace', keyType: 'Unknown type', fingerprint: entry });
      continue;
    }
    for (const [scope, pins] of Object.entries(entry)) {
      const siteName = scope === 'quick' ? 'Quick connections' : names.get(scope) || 'Former site';
      const id = legacyId({ endpoint, scope });
      const legacy = sshLegacy?.[id];
      for (const [keyType, fingerprint] of Object.entries(pins)) {
        const row = { endpoint, siteName, keyType, fingerprint };
        if (legacy?.fingerprint === fingerprint && legacy.keyType === keyType) {
          row.legacyId = id;
          row.legacy = Object.values(legacy.algorithms).flat();
        }
        rows.push(row);
      }
    }
  }
  return rows.sort((a, b) => a.siteName.localeCompare(b.siteName) || a.endpoint.localeCompare(b.endpoint, 'en', { numeric: true }));
}

module.exports = { hostTarget, preferredHostKeys, inspectHostKey, checkCurrent, saveHostKey, saveVerifiedHost, savedLegacy, hostPrompt, listKnownHosts };
