// Checks GitHub Releases for a newer version and installs it.
// macOS builds are ad-hoc signed, which Squirrel.Mac cannot update, so the app bundle is swapped here.
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
const {execFile,spawn}=require('node:child_process'),{promisify}=require('node:util');
const exec=promisify(execFile);
const REPO='9Kritsada/Seruli';
const LATEST=`https://api.github.com/repos/${REPO}/releases/latest`;
const PAGE='https://seruli.9krits.com/download/';
const ASSET={'darwin-arm64':/^Seruli-[\d.]+-arm64\.dmg$/,'darwin-x64':/^Seruli-[\d.]+(?:-x64)?\.dmg$/,'win32-x64':/^Seruli\.Setup\.[\d.]+\.exe$/};
const MAX_BYTES=600e6;
// Waits for the app to quit, swaps the bundle and reopens it; the old one comes back if the swap fails.
const SWAP=`pid=$1 app=$2 new=$3 open=$4
while kill -0 "$pid" 2>/dev/null; do sleep 0.3; done
old="$app.old"
rm -rf "$old"
mv "$app" "$old" || exit 1
if mv "$new" "$app"; then rm -rf "$old"; else mv "$old" "$app"; fi
"$open" "$app"`;

function newer(candidate,current){
  const parse=v=>/^v?(\d+)\.(\d+)\.(\d+)$/.exec(String(v))?.slice(1).map(Number),a=parse(candidate),b=parse(current);
  if(!a||!b)return false;
  for(let i=0;i<3;i++)if(a[i]!==b[i])return a[i]>b[i];
  return false;
}

class Updater{
  constructor({current,dir,stallMs=30000,fetch=globalThis.fetch,platform=process.platform,arch=process.arch}){Object.assign(this,{current,dir,stallMs,fetch,platform,arch});this.abort=null;this.found=null;this.busy=false;}
  async check(){
    const response=await this.fetch(LATEST,{headers:{accept:'application/vnd.github+json','user-agent':'Seruli'},signal:AbortSignal.timeout(10000)});
    if(!response.ok)throw Error('Could not check for updates.');
    const release=await response.json(),version=String(release.tag_name||'').replace(/^v/,'');
    this.found=null;
    if(!newer(version,this.current))return {available:false,current:this.current};
    const pattern=ASSET[`${this.platform}-${this.arch}`],asset=(release.assets||[]).find(a=>pattern?.test(a.name));
    // Without a published checksum the download cannot be verified, so it is left to the browser.
    const digest=/^sha256:([0-9a-f]{64})$/.exec(asset?.digest||'')?.[1];
    const usable=digest&&asset.size<=MAX_BYTES&&asset.browser_download_url.startsWith(`https://github.com/${REPO}/releases/download/`);
    this.found={version,asset:usable?{name:asset.name,url:asset.browser_download_url,size:asset.size,digest}:null};
    return {available:true,current:this.current,version,installable:!!usable};
  }
  cancel(){this.abort?.abort(Error('Update cancelled.'));}
  async download(onProgress=()=>{}){
    const asset=this.found?.asset;if(!asset)throw Error('No update is ready to install.');
    await fs.rm(this.dir,{recursive:true,force:true});await fs.mkdir(this.dir,{recursive:true,mode:0o700});
    const file=path.join(this.dir,asset.name),abort=this.abort=new AbortController();
    const hash=crypto.createHash('sha256');let bytes=0,percent=-1,timer,handle;
    // A connection that goes quiet would otherwise leave the progress stuck for good.
    const wait=()=>{clearTimeout(timer);timer=setTimeout(()=>abort.abort(Error('The update download stalled. Check the connection and try again.')),this.stallMs);};
    const stopped=new Promise((_,reject)=>abort.signal.addEventListener('abort',()=>reject(abort.signal.reason),{once:true}));stopped.catch(()=>{});
    const unlessStopped=promise=>Promise.race([promise,stopped]);
    try{
      wait();
      const response=await unlessStopped(this.fetch(asset.url,{headers:{'user-agent':'Seruli'},signal:abort.signal}));
      if(!response.ok||!response.body)throw Error('The update download failed.');
      handle=await fs.open(file,'w',0o600);const reader=response.body.getReader();
      for(;;){
        const {done,value}=await unlessStopped(reader.read());if(done)break;wait();
        bytes+=value.length;if(bytes>asset.size)throw Error('The update download failed.');
        hash.update(value);await handle.write(value);
        const next=Math.floor(bytes/asset.size*100);if(next!==percent)onProgress(percent=next);
      }
    }catch(error){await fs.rm(file,{force:true});throw abort.signal.aborted?abort.signal.reason:error;}
    finally{clearTimeout(timer);this.abort=null;await handle?.close();}
    if(bytes!==asset.size||hash.digest('hex')!==asset.digest){await fs.rm(file,{force:true});throw Error('The downloaded file does not match the release. Nothing was changed.');}
    return file;
  }
}

/** Puts the app from the disk image in place of `bundle` once process `pid` has ended. */
async function installMac(dmg,bundle,{pid=process.pid,open='/usr/bin/open',work=path.dirname(dmg)}={}){
  const staging=bundle+'.update',mount=path.join(work,'mount');
  if(!bundle.endsWith('.app')||bundle.includes('/AppTranslocation/')||bundle.startsWith('/Volumes/'))throw Error('Move Seruli to the Applications folder, then update again.');
  try{await fs.access(path.dirname(bundle),fs.constants.W_OK);}catch{throw Error('Seruli has no permission to replace itself here. Download the update instead.');}
  await fs.rm(staging,{recursive:true,force:true});await fs.mkdir(mount,{recursive:true});
  await exec('/usr/bin/hdiutil',['attach','-nobrowse','-readonly','-mountpoint',mount,dmg]);
  try{
    await exec('/usr/bin/ditto',[path.join(mount,'Seruli.app'),staging]);
    await exec('/usr/bin/codesign',['--verify','--deep','--strict',staging]);
  }catch(error){await fs.rm(staging,{recursive:true,force:true});throw error;}
  finally{await exec('/usr/bin/hdiutil',['detach',mount]).catch(()=>{});}
  spawn('/bin/sh',['-c',SWAP,'seruli-update',String(pid),bundle,staging,open],{detached:true,stdio:'ignore'}).unref();
}
function installWindows(installer){spawn(installer,[],{detached:true,stdio:'ignore'}).unref();}
module.exports={Updater,newer,installMac,installWindows,PAGE};
