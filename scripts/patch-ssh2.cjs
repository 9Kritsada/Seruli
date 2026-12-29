const fs = require('node:fs');

const file = require.resolve('ssh2/lib/protocol/kex.js');
const source = fs.readFileSync(file, 'utf8');
const original = 'this._dh = createDiffieHellmanGroup(this.groupName);';
// RFC 4253 section 8.1 uses the fixed Oakley Group 2 prime from RFC 2409 section 6.2.
const oakleyGroup2 = [
  'ffffffffffffffffc90fdaa22168c234c4c6628b80dc1cd1',
  '29024e088a67cc74020bbea63b139b22514a08798e3404dd',
  'ef9519b3cd3a431b302b0a6df25f14374fe1356d6d51c245',
  'e485b576625e7ec6f44c42e9a637ed6b0bff5cb6f406b7ed',
  'ee386bfb5a899fa5ae9f24117c4b1fe649286651ece65381',
  'ffffffffffffffff',
].join('');
const replacement = [
  '// Electron omits the named MODP2 group. Use the standard parameters for SSH group1 only.',
  "this._dh = this.groupName === 'modp2'",
  `  ? createDiffieHellman(Buffer.from('${oakleyGroup2}', 'hex'), 2)`,
  '  : createDiffieHellmanGroup(this.groupName);',
].join('\n        ');
if (!source.includes(replacement)) {
  if (source.split(original).length !== 2) {
    throw new Error('ssh2 named-group implementation changed. Review the Seruli SSH group1 patch.');
  }
  fs.writeFileSync(file, source.replace(original, replacement));
}
