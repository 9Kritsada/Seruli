/** English source text is the key; a missing translation falls back to it. */
export function translate(table, key, values) {
  const text = table && Object.hasOwn(table, key) ? table[key] : String(key ?? '');
  return values ? text.replace(/\{(\w+)\}/g, (match, name) => (name in values ? values[name] : match)) : text;
}
