const palettes=require('../shared/palettes.json');
function titleOverlay(theme){const palette=palettes.find(p=>p[0]===theme)||palettes[0];return {color:palette[2],symbolColor:palette[3],height:52};}
function windowChrome(platform,theme){if(platform==='win32'){const overlay=titleOverlay(theme);return {titleBarStyle:'hidden',titleBarOverlay:overlay,backgroundColor:overlay.color};}if(platform==='darwin')return {titleBarStyle:'hidden',trafficLightPosition:{x:18,y:18}};return {};}
module.exports={titleOverlay,windowChrome};
