const {stripVTControlCharacters}=require('node:util');
const {readableTerminalText}=require('../shared/terminal-text.mjs');
function validateCommands(value){
  if(typeof value!=='string'||value.length>16000||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value))throw new Error('Commands must be plain text (maximum 16,000 characters).');
  const commands=value.replace(/\r\n?/g,'\n').split('\n').map(c=>c.trim()).filter(Boolean);
  if(!commands.length||commands.length>30||commands.some(c=>c.length>2000))throw new Error('Use 1–30 commands, maximum 2,000 characters per command.');return commands;
}
function promptAtEnd(text){const plain=stripVTControlCharacters(text);const line=plain.split(/\r\n|\n|\r/).at(-1).trim();return line.length<=120&&/^[^\x00-\x1f]+[#$>]$/.test(line)?line:null;}
function promptRoot(prompt){return prompt.replace(/\([^)]*\)(?=[#$>]$)/,'');}
function cleanOutput(raw,command,prompt){const lines=readableTerminalText(raw).split('\n');while(lines.length&&!lines[0].trim())lines.shift();if(lines[0]?.trim()===command||lines[0]?.trim()===prompt+command)lines.shift();while(lines.length&&!lines.at(-1).trim())lines.pop();if(lines.at(-1)?.trim()===prompt)lines.pop();return lines.join('\n');}
class CommandRunner {
  constructor({commands,prompt,write,mode='snippet',timeout=30000,maxBytes=4*1024*1024,onStep}){
    this.commands=validateCommands(commands);if(!prompt)throw new Error('Wait for the device prompt, or press Enter in the terminal first.');
    this.basePrompt=prompt;this.write=write;this.mode=mode;this.timeout=timeout;this.maxBytes=maxBytes;this.onStep=onStep;this.index=-1;this.outputs=[];this.done=false;this.bytes=0;
    this.promise=new Promise((resolve,reject)=>{this.resolve=resolve;this.reject=reject;});
  }
  start(){this.next();return this.promise;}
  next(){
    if(this.done)return;
    if(++this.index>=this.commands.length){this.done=true;this.resolve({content:this.outputs.at(-1)||'',outputs:this.outputs,commands:this.commands.join('\n')});return;}
    this.buffer='';this.tail='';this.onStep?.({step:this.index+1,total:this.commands.length,command:this.commands[this.index]});
    clearTimeout(this.timer);this.timer=setTimeout(()=>this.fail('Timed out waiting for the device prompt. No configuration snapshot was saved.'),this.timeout);
    const command=this.commands[this.index];
    Promise.resolve().then(()=>{if(!this.done)return this.write(command+'\r');}).catch(error=>this.fail(error.message));
  }
  feed(text){
    if(this.done)return;this.bytes+=Buffer.byteLength(text);if(this.bytes>this.maxBytes){this.fail('Output exceeds 4 MiB. Capture stopped without saving a partial backup.');return;}
    this.buffer+=text;this.tail=(this.tail+text).slice(-4096);
    if(/--\s*More\s*--|---\(more\)---|Press any key to continue|More:\s*$/i.test(stripVTControlCharacters(this.tail))){this.fail('Pagination detected. Finish the pager in the terminal and disable paging before retrying.');return;}
    const prompt=promptAtEnd(this.tail);if(!prompt)return;
    if(this.mode==='capture'?prompt!==this.basePrompt:promptRoot(prompt)!==promptRoot(this.basePrompt))return;
    clearTimeout(this.timer);
    const output=cleanOutput(this.buffer,this.commands[this.index],prompt);
    if(/(^|\n)\s*(?:%\s*(?:Invalid|Error|Incomplete|Ambiguous|Authorization|Permission|Privilege|Access)|error:|syntax error|unknown command|invalid command|command not found|not authorized|permission denied|access.denied)/i.test(output)){this.fail('The device rejected a command. Check its output and choose the correct profile or commands.');return;}
    if(this.mode==='capture'&&/\bACCESS-DENIED\b/.test(output)){this.fail('Configuration contains ACCESS-DENIED placeholders. Use an account allowed to view the full configuration.');return;}
    this.outputs.push(output);this.basePrompt=prompt;this.next();
  }
  fail(message){if(this.done)return;this.done=true;clearTimeout(this.timer);this.reject(new Error(message));}
  cancel(){this.fail('Task cancelled. No backup was saved. The device command may still be running; wait for its prompt.');}
}
module.exports={CommandRunner,validateCommands,promptAtEnd,cleanOutput};
