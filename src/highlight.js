// Analyze rendered text only; never add escape sequences to device output or logs.
export function networkTokens(text) {
  const found=[];
  function add(regex,kind,valid=()=>true){for(const match of text.matchAll(regex)){if(valid(match[0]))found.push({start:match.index,end:match.index+match[0].length,kind,text:match[0]});}}
  add(/(?<![\w.:])(?:\d{1,3}\.){3}\d{1,3}(?:\/(?:\d{1,3}))?(?![\w.])/g,'ip',value=>{const [ip,prefix]=value.split('/');return ip.split('.').every(octet=>Number(octet)<=255)&&(prefix===undefined||Number(prefix)<=32);});
  add(/(?<![\w:])(?:[\da-f]{2}:){5}[\da-f]{2}(?![\w:])|(?<![\w.])(?:[\da-f]{4}\.){2}[\da-f]{4}(?![\w.])/gi,'mac');
  add(/(?<![\w:])(?:[\da-f]{0,4}:){2,}[\da-f:.]*(?:%[\w.-]+)?(?:\/\d{1,3})?(?![\w:])/gi,'ip',value=>{
    const [ip,prefix]=value.split('/');if(prefix!==undefined&&Number(prefix)>128)return false;
    try{return Boolean(new URL(`http://[${ip.split('%')[0]}]/`).hostname);}catch{return false;}
  });
  add(/\b(?:TenGigabitEthernet|TwentyFiveGigE|FortyGigabitEthernet|HundredGigE|GigabitEthernet|FastEthernet|Ethernet|Port-channel|Loopback|Vlan|Twe|Tw|Te|Gi|Fa|Fi|Fo|Hu|Eth|Po)\d+(?:[/.:-]\d+)*\b/gi,'interface');
  add(/\b(?:administratively down|down|notconnect|err-disabled|failed|failure|error|denied|unreachable|invalid|shutdown)\b/gi,'error');
  add(/\b(?:up|connected|success|enabled|established)\b/gi,'success');
  // Prefer MAC over IPv6 when an address could be read as both.
  return found.sort((a,b)=>a.start-b.start||(a.kind==='mac'?-1:b.kind==='mac'?1:b.end-a.end)).filter((token,index,list)=>!list.slice(0,index).some(prev=>prev.start<=token.start&&prev.end>token.start));
}

/** The same colouring for saved logs, as HTML. Escaping happens here; the text itself is unchanged. */
export function highlightHtml(text, esc) {
  return String(text).split('\n').map(line => {
    let html = '', at = 0;
    for (const token of networkTokens(line)) {
      html += esc(line.slice(at, token.start)) + `<span data-network-token="${token.kind}">${esc(token.text)}</span>`;
      at = token.end;
    }
    return html + esc(line.slice(at));
  }).join('\n');
}

function* visibleTokens(buffer, start, end, cols) {
  let row = start;
  while (row > 0 && buffer.getLine(row)?.isWrapped) row--;
  while (row < end) {
    let text = '';
    const parts = [];
    do {
      const line = buffer.getLine(row);
      const nextLine = buffer.getLine(row + 1);
      const cells = [];
      const offset = text.length;
      for (let x = 0; x < cols; x++) {
        const cell = line.getCell(x);
        if (!cell || cell.getWidth() === 0) continue;
        // A wide glyph can leave one unused cell before wrapping to the next row.
        if (x === cols - 1 && !cell.getChars() && nextLine?.isWrapped && nextLine.getCell(0)?.getWidth() === 2) break;
        const chars = cell.getChars() || ' ';
        text += chars;
        for (let index = 0; index < chars.length; index++) cells.push({x, width:cell.getWidth()});
      }
      if (row >= start && row < end) parts.push({row, offset, cells});
      row++;
    } while (buffer.getLine(row)?.isWrapped);

    for (const token of networkTokens(text)) {
      for (const {row, offset, cells} of parts) {
        const first = cells[Math.max(0, token.start - offset)];
        const last = cells[Math.min(cells.length, token.end - offset) - 1];
        if (first && last) yield {token, row, x:first.x, width:last.x + last.width - first.x};
      }
    }
  }
}

export function attachHighlights(term, getSettings, getTheme) {
  let pending = 0;
  let disposed = false;
  let decorations = [];

  function remove({decoration, marker}) {
    decoration.dispose();
    marker.dispose();
  }

  function paint() {
    pending = 0;
    const buffer = term.buffer.active;
    if (!getSettings().highlight || buffer.type !== 'normal') {
      decorations.forEach(remove);
      decorations = [];
      return;
    }
    if (!term.element || term.element.closest('[hidden]')) return;

    const colors = getTheme().semantic;
    const start = Math.max(0, buffer.viewportY - 1);
    const end = Math.min(buffer.length, buffer.viewportY + term.rows + 1);
    // Markers follow their rows when xterm trims or moves scrollback.
    const previous = new Map();
    for (const entry of decorations) {
      if (!entry.marker.isDisposed && !entry.decoration.isDisposed) {
        previous.set(`${entry.marker.line}:${entry.key}`, entry);
      }
    }
    const next = [];
    for (const {token, row, x, width} of visibleTokens(buffer, start, end, term.cols)) {
      const color = colors[token.kind];
      const key = `${x}:${width}:${token.kind}:${color}:${token.text}`;
      const existing = previous.get(`${row}:${key}`);
      if (existing) {
        next.push(existing);
        previous.delete(`${row}:${key}`);
        continue;
      }
      const marker = term.registerMarker(row - buffer.baseY - buffer.cursorY);
      if (!marker) continue;
      const decoration = term.registerDecoration({marker, x, width, foregroundColor:color, layer:'top'});
      if (!decoration) {
        marker.dispose();
        continue;
      }
      decoration.onRender(element=>{element.dataset.networkToken=token.kind;element.title=token.text;});
      next.push({decoration, marker, key});
    }
    const retained = new Set(next);
    for (const entry of decorations) if (!retained.has(entry)) remove(entry);
    decorations = next;
  }

  function refresh() {
    if (!pending && !disposed) pending = requestAnimationFrame(paint);
  }

  const listeners = [term.onWriteParsed(refresh), term.onScroll(refresh), term.onResize(refresh), term.buffer.onBufferChange(refresh)];
  return {refresh, dispose(){
    disposed = true;
    cancelAnimationFrame(pending);
    listeners.forEach(listener=>listener.dispose());
    decorations.forEach(remove);
  }};
}
