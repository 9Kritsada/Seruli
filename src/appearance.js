import palettes from '../shared/palettes.json';
import config from '../shared/appearance.json';
export const defaults = config.defaults;
// Original palettes. Each has a complete ANSI palette and semantic network colors.
const palette = (id,name,bg,fg,accent,ip,green,red,yellow,blue,panel,muted,light=false) => {
  const brighten = hex => '#'+hex.slice(1).match(/../g).map(v=>Math.round(parseInt(v,16)*.8+255*.2).toString(16).padStart(2,'0')).join('');
  const colors={black:panel,red,green,yellow,blue,magenta:accent,cyan:ip,white:fg};
  const bright=Object.fromEntries(Object.entries(colors).map(([key,value])=>['bright'+key[0].toUpperCase()+key.slice(1),brighten(value)]));
  return {id,name,light,bg,fg,accent,ip,panel,muted,semantic:{ip,mac:yellow,interface:accent,success:green,error:red},terminal:{background:bg,foreground:fg,cursor:accent,cursorAccent:bg,selectionBackground:accent+'44',...colors,...bright}};
};
export const themes = palettes.map(values=>palette(...values));
export const themeById = id => themes.find(theme=>theme.id===id)||themes[0];
export function normalizeSettings(value={}) {
  const v=value&&typeof value==='object'?value:{};
  return {theme:config.themes.includes(v.theme)?v.theme:defaults.theme,fontSize:Number.isInteger(v.fontSize)?Math.min(24,Math.max(10,v.fontSize)):defaults.fontSize,lineHeight:typeof v.lineHeight==='number'&&Number.isFinite(v.lineHeight)?Math.round(Math.min(1.6,Math.max(1.1,v.lineHeight))*100)/100:defaults.lineHeight,highlight:typeof v.highlight==='boolean'?v.highlight:defaults.highlight};
}
export function terminalOptions(settings) {
  return {fontSize:settings.fontSize,lineHeight:settings.lineHeight,theme:{...themeById(settings.theme).terminal}};
}
export function applyShellTheme(settings) {
  const t=themeById(settings.theme),style=document.documentElement.style;
  const values={'app-bg':t.bg,'app-fg':t.fg,'app-panel':t.panel,'app-muted':t.muted,'accent':t.accent,'ip-color':t.ip,'success-color':t.semantic.success,'error-color':t.semantic.error,'warning-color':t.semantic.mac,'app-border':t.muted+'45','app-hover':t.accent+'18','app-selected':t.accent+'23','app-accent-bg':t.accent+'20','app-primary-fg':t.light?'#ffffff':t.bg};
  for(const [name,value] of Object.entries(values))style.setProperty('--'+name,value);
  document.documentElement.dataset.theme=t.id;
  document.documentElement.style.colorScheme=t.light?'light':'dark';
}
