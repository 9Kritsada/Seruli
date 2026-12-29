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
// Blends two #rrggbb colours; amount is the share of the second one.
const mix=(a,b,amount)=>'#'+[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-amount)+parseInt(b.slice(i,i+2),16)*amount).toString(16).padStart(2,'0')).join('');
export function applyShellTheme(settings) {
  const t=themeById(settings.theme),style=document.documentElement.style;
  // The app around the terminal stays close to neutral so long sessions are easy on the eyes;
  // a theme only tints it slightly. The terminal itself keeps the theme's own colours.
  const base=t.light?{bg:'#f7f7f8',panel:'#ededf0',fg:'#27282d',muted:'#62646d'}:{bg:'#17181b',panel:'#1f2024',fg:'#d8d9de',muted:'#9b9da6'};
  const bg=mix(base.bg,t.bg,.2),panel=mix(base.panel,t.panel,.2),fg=mix(base.fg,t.fg,.1),muted=mix(base.muted,t.muted,.15);
  const soft=colour=>mix(colour,base.fg,.25),accent=soft(t.accent);
  const values={'app-bg':bg,'app-fg':fg,'app-panel':panel,'app-muted':muted,'accent':accent,'ip-color':soft(t.ip),'success-color':soft(t.semantic.success),'error-color':soft(t.semantic.error),'warning-color':soft(t.semantic.mac),'app-border':muted+'45','app-hover':accent+'14','app-selected':accent+'1f','app-accent-bg':accent+'1c','app-primary-fg':t.light?'#ffffff':bg,'term-bg':t.bg};
  for(const [name,value] of Object.entries(values))style.setProperty('--'+name,value);
  document.documentElement.dataset.theme=t.id;
  document.documentElement.style.colorScheme=t.light?'light':'dark';
}
