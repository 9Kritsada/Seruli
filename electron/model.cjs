const crypto = require('node:crypto');
const appearance = require('../shared/appearance.json');
function validateSettings(value) {
  const v = value && typeof value === 'object' ? value : {};
  return {
    theme: appearance.themes.includes(v.theme) ? v.theme : appearance.defaults.theme,
    fontSize: Number.isInteger(v.fontSize) ? Math.min(24, Math.max(10, v.fontSize)) : appearance.defaults.fontSize,
    lineHeight: typeof v.lineHeight === 'number' && Number.isFinite(v.lineHeight) ? Math.round(Math.min(1.6, Math.max(1.1, v.lineHeight)) * 100) / 100 : appearance.defaults.lineHeight,
    highlight: typeof v.highlight === 'boolean' ? v.highlight : appearance.defaults.highlight
  };
}
function text(value, max = 200) { return typeof value === 'string' ? value.trim().slice(0, max) : ''; }
function validateSites(input) {
  if (!Array.isArray(input) || input.length > 500) throw new Error('Invalid site list (maximum 500 sites).');
  const ids = new Set();
  return input.map(site => {
    if (!site || typeof site !== 'object') throw new Error('Invalid site.');
    const id = text(site.id) || crypto.randomUUID();
    if (ids.has(id)) throw new Error('Duplicate site ID.'); ids.add(id);
    const name = text(site.name); if (!name) throw new Error('Site name is required.');
    if (!Array.isArray(site.hosts) || site.hosts.length > 2000) throw new Error('Invalid device list.');
    if (site.groups !== undefined && (!Array.isArray(site.groups) || site.groups.length > 200)) throw new Error('Invalid building group list (maximum 200).');
    const groupIds = new Set(), groupNames = new Set();
    const groups = (site.groups || []).map(group => {
      if (!group || typeof group !== 'object') throw new Error('Invalid building group.');
      const gid = text(group.id) || crypto.randomUUID(), groupName = text(group.name);
      if (!groupName) throw new Error('Building group name is required.');
      if (groupIds.has(gid)) throw new Error('Duplicate building group ID.');
      if (groupNames.has(groupName.toLowerCase())) throw new Error('Building group names must be unique within a site.');
      groupIds.add(gid); groupNames.add(groupName.toLowerCase());
      return { id: gid, name: groupName };
    });
    const hostIds = new Set();
    return { id, name, location: text(site.location), notes: text(site.notes, 4000), groups, hosts: site.hosts.map(host => {
      if (!host || typeof host !== 'object') throw new Error('Invalid device.');
      const hid = text(host.id) || crypto.randomUUID();
      if (hostIds.has(hid)) throw new Error('Duplicate device ID.'); hostIds.add(hid);
      const address = text(host.address, 253);
      if (!address || /[\s\x00-\x1f]/.test(address)) throw new Error('Enter a valid IP address or hostname.');
      const port = Number(host.port ?? 22);
      if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Port must be 1–65535.');
      const groupId = text(host.groupId);
      if (groupId && !groupIds.has(groupId)) throw new Error('Device refers to a building group outside its site.');
      return { id: hid, name: text(host.name) || address, address, port, username: text(host.username), role: text(host.role), notes: text(host.notes, 4000), groupId, credentialId:text(host.credentialId) };
    }) };
  });
}
function serialOptions(input) {
  const baudRate = Number(input.baudRate), dataBits = Number(input.dataBits), stopBits = Number(input.stopBits);
  if (!text(input.path) || ![300,1200,2400,4800,9600,19200,38400,57600,115200,230400,460800,921600].includes(baudRate) || ![5,6,7,8].includes(dataBits) || ![1,1.5,2].includes(stopBits) || !['none','even','odd','mark','space'].includes(input.parity)) throw new Error('Invalid serial settings.');
  return { path: input.path, baudRate, dataBits, stopBits, parity: input.parity, rtscts: input.rtscts === true, xon: input.xon === true, xoff: input.xon === true, autoOpen: false };
}
function validateSnippets(input) {
  if (!Array.isArray(input) || input.length > 500) throw new Error('Maximum 500 custom snippets.');
  const ids = new Set();
  return input.map(value => {
    if (!value || typeof value !== 'object') throw new Error('Invalid snippet.');
    const id = text(value.id) || crypto.randomUUID(), name = text(value.name);
    if (ids.has(id) || id.startsWith('builtin-')) throw new Error('Duplicate or reserved snippet ID.');
    ids.add(id); if (!name) throw new Error('Snippet name is required.');
    require('./command-runner.cjs').validateCommands(value.commands);
    return {id,name,vendor:text(value.vendor)||'Custom',description:text(value.description,1000),commands:value.commands.replace(/\r\n?/g,'\n')};
  });
}
module.exports = { validateSites, serialOptions, validateSettings, validateSnippets };
