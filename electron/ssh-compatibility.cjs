const { getCiphers, getHashes } = require('node:crypto');

const ciphers = getCiphers();
const hashes = getHashes();
const compatibility = {
  kex: {
    category: 'kex', label: 'key exchange',
    algorithms: ['diffie-hellman-group14-sha1', 'diffie-hellman-group-exchange-sha1', 'diffie-hellman-group1-sha1'],
  },
  serverHostKey: { category: 'serverHostKey', label: 'host key', algorithms: ['ssh-dss'] },
  cipher: {
    category: 'cipher', label: 'cipher',
    algorithms: [
      ['aes256-gcm', 'aes-256-gcm'],
      ['aes128-gcm', 'aes-128-gcm'],
      ['aes256-cbc', 'aes-256-cbc'],
      ['aes192-cbc', 'aes-192-cbc'],
      ['aes128-cbc', 'aes-128-cbc'],
      ['3des-cbc', 'des-ede3-cbc'],
    ].filter(([, name]) => ciphers.includes(name)).map(([algorithm]) => algorithm),
  },
  hmac: {
    category: 'hmac', label: 'message authentication',
    algorithms: [
      ['hmac-sha2-512-96', 'sha512'],
      ['hmac-sha2-256-96', 'sha256'],
      ['hmac-sha1-96', 'sha1'],
    ].filter(([, name]) => hashes.includes(name)).map(([algorithm]) => algorithm),
  },
};

function sshCompatibilityFailure(error) {
  if (error.level !== 'handshake') return null;
  if (error.message === 'Handshake failed: no matching key exchange algorithm') return compatibility.kex;
  if (error.message === 'Handshake failed: no matching host key format') return compatibility.serverHostKey;
  if (/^Handshake failed: no matching (?:C->S|S->C) cipher$/.test(error.message)) return compatibility.cipher;
  if (/^Handshake failed: no matching (?:C->S|S->C) MAC$/.test(error.message)) return compatibility.hmac;
  return null;
}

// Persist only the specific algorithms actually negotiated, not whole fallback lists.
function selectedLegacyAlgorithms(handshake, categories) {
  const used = {
    kex: [handshake.kex],
    serverHostKey: [handshake.serverHostKey ?? handshake.srvHostKey],
    cipher: [handshake.cs.cipher, handshake.sc.cipher],
    hmac: [handshake.cs.mac, handshake.sc.mac],
  };
  const selected = {};
  for (const category of categories) {
    const values = compatibility[category].algorithms.filter(name => used[category].includes(name));
    if (values.length) selected[category] = values;
  }
  return selected;
}

module.exports = { sshCompatibilityFailure, selectedLegacyAlgorithms };
