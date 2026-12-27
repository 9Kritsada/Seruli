const test = require('node:test');
const assert = require('node:assert/strict');
const { utils } = require('ssh2');
const { DEFAULT_SERVER_HOST_KEY } = require('ssh2/lib/protocol/constants.js');
const {
  hostTarget, preferredHostKeys, inspectHostKey, saveHostKey, saveVerifiedHost, savedLegacy, hostPrompt, listKnownHosts,
} = require('../electron/ssh-hosts.cjs');

const endpoint = '10.0.0.2:22';
const context = { siteId: 'hq', siteName: 'HQ', deviceName: 'Switch' };
const target = hostTarget(endpoint, context);
const other = hostTarget(endpoint, { siteId: 'lab' });
const quick = hostTarget(endpoint, {});
const key = type => utils.parseKey(utils.generateKeyPairSync(type, { bits: type === 'rsa' ? 2048 : 256 }).private).getPublicSSH();
const rsa = key('rsa'), ec = key('ecdsa'), rotated = key('ecdsa');
const first = inspectHostKey({}, target, rsa);

test('upgrade a legacy pin only on a matching key or explicit replacement', () => {
  const old = { [endpoint]: first.fingerprint };
  const match = inspectHostKey(old, target, rsa);
  assert.equal(match.action, 'match');
  assert.equal(inspectHostKey(old, target, ec).action, 'replace');
  assert.equal(listKnownHosts({knownHosts:old,sites:[]})[0].fingerprint, first.fingerprint);
  const migrated = saveHostKey(old, match);
  assert.equal(migrated[endpoint]['site:hq']['ssh-rsa'], first.fingerprint);
  assert.equal(old[endpoint], first.fingerprint);
  assert.equal(inspectHostKey(migrated, other, rsa).action, 'trust');
});

test('same address on separate sites, Quick SSH and other ports never share approval', () => {
  let saved = saveHostKey({}, first);
  assert.equal(inspectHostKey(saved, quick, rsa).action, 'trust');
  assert.equal(inspectHostKey(saved, hostTarget('10.0.0.2:23', context), rsa).action, 'trust');
  saved = saveHostKey(saved, inspectHostKey(saved, other, ec));
  saved = saveHostKey(saved, inspectHostKey(saved, quick, rotated));
  for (const [scope, raw] of [[target, rsa], [other, ec], [quick, rotated]]) {
    assert.equal(inspectHostKey(saved, scope, raw).action, 'match');
  }
  assert.equal(inspectHostKey(saved, other, rotated).action, 'replace');
  const rows = listKnownHosts({ knownHosts: saved, sites: [{ id:'hq', name:'HQ' },{ id:'lab', name:'Lab' }] });
  assert.deepEqual(rows.map(row=>row.siteName), ['HQ', 'Lab', 'Quick connections']);
});

test('prefer known RSA keys without enabling new algorithms, independently add and replace another type', () => {
  let saved = saveHostKey({}, first);
  const order = preferredHostKeys(saved, target);
  assert.deepEqual(order.slice(0, 3), ['rsa-sha2-512', 'rsa-sha2-256', 'ssh-rsa']);
  assert.deepEqual(order.slice().sort(), DEFAULT_SERVER_HOST_KEY.slice().sort());
  assert.deepEqual(preferredHostKeys(saved, other), DEFAULT_SERVER_HOST_KEY);
  const extra = inspectHostKey(saved, target, ec);
  assert.equal(extra.action, 'add');
  assert.equal(hostPrompt(extra,context).buttons[1], 'Add and connect');
  saved = saveHostKey(saved, extra);
  const replacement = inspectHostKey(saved, target, rotated);
  const prompt = hostPrompt(replacement,context);
  assert.equal(prompt.buttons[1], 'Replace and connect');
  assert.equal(prompt.defaultId, prompt.cancelId);
  assert.ok(prompt.detail.includes(replacement.fingerprint) && prompt.detail.includes(extra.fingerprint));
  saved = saveHostKey(saved, replacement);
  assert.equal(inspectHostKey(saved, target, rotated).action, 'match');
  assert.equal(inspectHostKey(saved, target, ec).action, 'replace');
  assert.equal(inspectHostKey(saved, target, rsa).action, 'match');
});

test('stale reviews cannot overwrite another decision and unknown key formats fail closed', () => {
  const previous = saveHostKey({}, inspectHostKey({}, target, ec));
  const pending = inspectHostKey(previous, target, rotated);
  const updated = saveHostKey(previous, inspectHostKey(previous, target, key('ecdsa')));
  assert.throws(() => saveHostKey(updated, pending), /changed during review/);
  assert.throws(() => inspectHostKey(updated, target, Buffer.from('invalid')), /Unrecognized/);
});

test('legacy approvals are local to the approved site and key, and expire on key replacement', () => {
  const initial = inspectHostKey({}, target, ec);
  const allowed = { kex: ['diffie-hellman-group14-sha1'] };
  const saved = saveVerifiedHost({ knownHosts: {}, sites: [] }, initial, allowed);
  assert.deepEqual(savedLegacy(saved, target).algorithms, allowed);
  assert.equal(savedLegacy(saved, other), undefined);
  const changed = inspectHostKey(saved.knownHosts, target, rotated);
  const next = saveVerifiedHost(saved, changed, {});
  assert.equal(savedLegacy(next, target), undefined);
  assert.equal(listKnownHosts(next)[0].legacy, undefined);
  assert.equal(inspectHostKey(next.knownHosts, target, rotated).action, 'match');
});
