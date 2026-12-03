// Array order is the saved display order. Group IDs are scoped to one site.
export const groupOf = host => host.groupId || '';
export function moveDevice(site, hostId, groupId, beforeId = null) {
  if (groupId && !(site.groups || []).some(g => g.id === groupId)) throw new Error('Building group not found.');
  const host = site.hosts.find(h => h.id === hostId);
  if (!host) throw new Error('Device not found.');
  if (beforeId === hostId) return site;
  const hosts = site.hosts.filter(h => h.id !== hostId);
  let index;
  if (beforeId !== null) {
    index = hosts.findIndex(h => h.id === beforeId && groupOf(h) === groupId);
    if (index < 0) throw new Error('Drop target no longer exists in this building group.');
  } else {
    index = hosts.reduce((last,h,i) => groupOf(h) === groupId ? i + 1 : last, -1);
    if (index < 0) index = hosts.length;
  }
  hosts.splice(index, 0, {...host, groupId});
  return {...site, hosts};
}
export function moveGroup(site, groupId, beforeId = null) {
  const groups = site.groups || [];
  const group = groups.find(g => g.id === groupId);
  if (!group) throw new Error('Building group not found.');
  if (groupId === beforeId) return site;
  const next = groups.filter(g => g.id !== groupId);
  const index = beforeId === null ? next.length : next.findIndex(g => g.id === beforeId);
  if (index < 0) throw new Error('Building group drop target not found.');
  next.splice(index, 0, group);
  return {...site, groups: next};
}
export function removeGroup(site, groupId) {
  return {...site, groups:(site.groups || []).filter(g => g.id !== groupId), hosts:site.hosts.map(h => groupOf(h) === groupId ? {...h,groupId:''} : h)};
}
export function stepDevice(site, hostId, direction) {
  const host = site.hosts.find(h => h.id === hostId);
  if (!host) throw new Error('Device not found.');
  const peers = site.hosts.filter(h => groupOf(h) === groupOf(host));
  const index = peers.findIndex(h => h.id === hostId), target = index + direction;
  if (target < 0 || target >= peers.length) return site;
  return moveDevice(site,hostId,groupOf(host),direction < 0 ? peers[target].id : peers[target + 1]?.id || null);
}
