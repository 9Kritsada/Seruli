const {test}=require('node:test'),assert=require('node:assert/strict'),http=require('node:http');
const n=require('../electron/network-test.cjs');
test('macOS and Windows adapter facts are parsed without guessing',()=>{
  assert.deepEqual(n.parseHardwarePorts('Hardware Port: Wi-Fi\nDevice: en0\n\nHardware Port: Thunderbolt 1\nDevice: en1\n\nHardware Port: USB 10/100/1000 LAN\nDevice: en7\n').map(a=>[a.id,a.wireless]),[['en0',true],['en7',false]]);
  assert.deepEqual(n.parseIfconfig('\tmedia: autoselect (1000baseT <full-duplex>)\n\tstatus: active\n'),{link:'connected',speedMbps:1000,duplex:'full'});
  assert.deepEqual(n.parseIfconfig('\tmedia: autoselect (2.5Gbase-T <full-duplex>)\n\tstatus: active\n').speedMbps,2500);
  assert.deepEqual(n.parseIfconfig('\tmedia: autoselect\n\tstatus: inactive\n'),{link:'disconnected',speedMbps:0,duplex:''});
  assert.deepEqual(n.parseDhcpPacket('router (ip_mult): {192.168.1.1}\ndomain_name_server (ip_mult): {1.1.1.1, 8.8.8.8}\nserver_identifier (ip): 192.168.1.1\n'),{server:'192.168.1.1',gateway:'192.168.1.1',dns:['1.1.1.1','8.8.8.8']});
  assert.deepEqual(n.parseWindowsConfig('{"dhcp":true,"server":"10.0.0.2","gateway":["10.0.0.1"],"dns":["10.0.0.53","fe80::1"]}'),{dhcp:true,server:'10.0.0.2',gateway:'10.0.0.1',dns:['10.0.0.53']});
  assert.deepEqual(n.parsePing('4 packets transmitted, 0 packets received, 100.0% packet loss\n'),{sent:4,received:0,ms:null});
  assert.equal(n.parsePing('4 packets transmitted, 4 packets received, 0.0% packet loss\nround-trip min/avg/max/stddev = 1.0/2.5/4.0/1.1 ms\n').ms,2.5);
  assert.deepEqual(n.parseNetstat('Name Mtu Network Address Ipkts Ierrs Ibytes Opkts Oerrs Obytes Coll\nen7 1500 <Link#9> aa:bb:cc:dd:ee:ff 10 0 5000 8 0 700 0\n'),{rx:5000,tx:700});
});
async function server(t,handler){const s=http.createServer(handler);await new Promise(r=>s.listen(0,'127.0.0.1',r));t.after(()=>{s.closeAllConnections();s.close();});return 'http://127.0.0.1:'+s.address().port;}
function speedServer(t){let served=0,received=0;return server(t,(req,res)=>{const url=new URL(req.url,'http://x');
  if(url.pathname==='/__down'){const bytes=Number(url.searchParams.get('bytes'));served+=bytes;res.end(Buffer.alloc(bytes));}
  else if(url.pathname==='/__up'){req.on('data',d=>received+=d.length);req.on('end',()=>res.end('ok'));}
  else res.end('h=127.0.0.1\n');}).then(url=>({url,totals:()=>({served,received})}));}
const small={download:{ms:400,bytes:3e6,streams:2},upload:{ms:400,bytes:2e6,streams:2}};
/** A tester whose commands are faked and whose traffic stays on this computer. */
function tester({url,address='127.0.0.1',ifconfig='\tmedia: autoselect (1000baseT <full-duplex>)\n\tstatus: active\n',moved=true,gatewayReplies=4,packet='router (ip_mult): {127.0.0.1}\ndomain_name_server (ip_mult): {127.0.0.1}\nserver_identifier (ip): 127.0.0.1\n'}={}){
  let counter=0;const calls=[];
  const run=async(file,args)=>{calls.push(file);
    if(file.endsWith('networksetup'))return {stdout:'Hardware Port: USB LAN\nDevice: en7\n'};
    if(file.endsWith('ifconfig'))return {stdout:ifconfig};
    if(file.endsWith('ipconfig'))return {stdout:packet};
    if(file.endsWith('ping')){const stdout=`4 packets transmitted, ${gatewayReplies} packets received\nround-trip min/avg/max/stddev = 1/2/3/1 ms\n`;if(!gatewayReplies)throw Object.assign(Error('exit 2'),{stdout});return {stdout};}
    if(file.endsWith('netstat')){if(moved)counter+=1e8;return {stdout:`en7 1500 <Link#9> aa 1 0 ${counter} 1 0 ${counter} 0\n`};}
    throw Error('unexpected command');};
  const resolver=()=>({setServers(){},setLocalAddress(){},resolve4:async()=>['127.0.0.1'],cancel(){}});
  return {calls,t:new n.NetworkTest({platform:'darwin',run,server:url,limits:small,resolver,request:http.request,interfaces:()=>({en7:[{address,netmask:'255.0.0.0',family:'IPv4',internal:false}]})})};
}
const check=async t=>{await t.list();return (await t.start({adapter:'en7',kind:'check'})).steps;};
test('a healthy connection passes every step, and a silent gateway is only a warning',async t=>{
  const {url}=await speedServer(t),steps=await check(tester({url}).t);
  assert.deepEqual(Object.values(steps).map(s=>s.state),['pass','pass','pass','pass','pass']);
  const quiet=await check(tester({url,gatewayReplies:0}).t);assert.deepEqual([quiet.gateway.state,quiet.gateway.code,quiet.internet.state],['warn','no-reply','pass']);
});
test('no link and self-assigned addresses stop before touching the network; a captive portal does not pass',async t=>{
  const portal=await server(t,(req,res)=>res.end('<html>Sign in</html>'));
  const down=tester({url:portal,ifconfig:'\tstatus: inactive\n'}),none=await check(down.t);assert.deepEqual([none.link.code,none.internet.state],['no-link','skip']);assert(!down.calls.some(c=>c.endsWith('ping')));
  const apipa=await check(tester({url:portal,address:'169.254.10.2'}).t);assert.deepEqual([apipa.ip.code,apipa.dns.state],['self-assigned','skip']);
  assert.equal((await check(tester({url:portal}).t)).internet.code,'portal');
});
test('speed is measured through the chosen adapter and stays within the data cap',async t=>{
  const s=await speedServer(t),{t:net}=tester({url:s.url});await net.list();const result=(await net.start({adapter:'en7',kind:'speed'})).speed;
  assert.equal(result.phase,'done');assert(result.download>0&&result.upload>0&&result.ping>=0);assert.equal(result.verified,true);
  assert(s.totals().served<=small.download.bytes);assert(s.totals().received<=small.upload.bytes);
});
test('traffic that left through another connection is not reported as this adapter\u2019s speed',async t=>{
  const {url}=await speedServer(t),{t:net}=tester({url,moved:false});await net.list();const result=(await net.start({adapter:'en7',kind:'speed'})).speed;
  assert.deepEqual([result.phase,result.code,result.download],['error','other-route',null]);
});
test('Stop aborts a running speed test; unknown adapters and parallel runs are refused',async t=>{
  const url=await server(t,(req,res)=>{if(req.url.includes('bytes=0'))return res.end();res.write(Buffer.alloc(1000));});
  const {t:net}=tester({url});await net.list();await assert.rejects(net.start({adapter:'eth9',kind:'speed'}),/choose/);
  net.limits={download:{ms:30000,bytes:1e9,streams:2},upload:small.upload};
  const running=net.start({adapter:'en7',kind:'speed'});await assert.rejects(net.start({adapter:'en7',kind:'check'}),/already running/);
  setTimeout(()=>net.stop(),150);const result=await running;assert.deepEqual([result.speed.phase,result.running],['stopped','']);
});
test('a server that refuses requests is reported as rate limiting, not as a speed',async t=>{
  const url=await server(t,(req,res)=>{if(req.url.includes('bytes=0'))return res.end();res.writeHead(429,{'retry-after':'120'});res.end();});
  const {t:net}=tester({url});await net.list();const result=(await net.start({adapter:'en7',kind:'speed'})).speed;
  assert.deepEqual([result.phase,result.code,result.download,result.retryMinutes],['error','rate-limit',null,2]);
});
test('a limited download still reports the upload',async t=>{
  const url=await server(t,(req,res)=>{if(req.url.startsWith('/__up')){req.resume();return req.on('end',()=>res.end('ok'));}if(req.url.includes('bytes=0'))return res.end();res.writeHead(429,{'retry-after':'3000'});res.end();});
  const {t:net}=tester({url});await net.list();const result=(await net.start({adapter:'en7',kind:'speed'})).speed;
  assert.deepEqual([result.phase,result.download,result.code,result.retryMinutes],['done',null,'rate-limit',50]);assert(result.upload>0);
});
