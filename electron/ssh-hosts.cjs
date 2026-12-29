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

// Plain data for the in-app dialog, which words and translates it.
function hostPrompt(review, context, legacyWarning = '') {
  const { target: { endpoint }, action, keyType, fingerprint, pins } = review;
  return {
    action, endpoint, keyType, presented: fingerprint,
    site: context.siteName || '', device: context.deviceName || '',
    saved: Object.entries(pins)
      .filter(([type]) => action !== 'replace' || type === keyType || type === 'unknown')
      .map(([type, pin]) => ({ type, fingerprint: pin })),
    warning: legacyWarning,
  };
}

function listKnownHosts({ knownHosts, sites, sshLegacy }) {
  const names = new Map(sites.map(site => ['site:' + site.id, site.name]));
  const rows = [];
  for (const [endpoint, entry] of Object.entries(knownHosts)) {
    if (typeof entry === 'string') {
      rows.push({ endpoint, scope: '', siteName: 'Earlier workspace', keyType: 'Unknown type', fingerprint: entry });
      continue;
    }
    for (const [scope, pins] of Object.entries(entry)) {
      const siteName = scope === 'quick' ? 'Quick connections' : names.get(scope) || 'Former site';
      const id = legacyId({ endpoint, scope });
      const legacy = sshLegacy?.[id];
      for (const [keyType, fingerprint] of Object.entries(pins)) {
        const row = { endpoint, scope, siteName, keyType, fingerprint };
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

// Removes one saved key only if it is still the one the user saw. The next connection asks again.
function forgetHostKey(store, { endpoint, scope, keyType, fingerprint } = {}) {
  const stale = () => new Error('Reopen Known hosts to refresh this entry.');
  if (!Object.hasOwn(store.knownHosts, endpoint)) throw stale();
  const entry = store.knownHosts[endpoint];
  const knownHosts = { ...store.knownHosts };
  const sshLegacy = { ...store.sshLegacy };
  if (typeof entry === 'string') {
    if (scope || entry !== fingerprint) throw stale();
    delete knownHosts[endpoint];
  } else {
    if (!Object.hasOwn(entry, scope) || entry[scope][keyType] !== fingerprint) throw stale();
    const pins = { ...entry[scope] };
    delete pins[keyType];
    const scopes = { ...entry, [scope]: pins };
    if (!Object.keys(pins).length) delete scopes[scope];
    if (Object.keys(scopes).length) knownHosts[endpoint] = scopes;
    else delete knownHosts[endpoint];
    const id = legacyId({ endpoint, scope });
    if (sshLegacy[id]?.fingerprint === fingerprint) delete sshLegacy[id];
  }
  return { ...store, knownHosts, sshLegacy };
}

module.exports = { forgetHostKey, hostTarget, preferredHostKeys, inspectHostKey, checkCurrent, saveHostKey, saveVerifiedHost, savedLegacy, hostPrompt, listKnownHosts };
