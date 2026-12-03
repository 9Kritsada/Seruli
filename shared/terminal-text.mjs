// Render common line-oriented CLI control sequences without changing the raw archive.
export class TerminalText {
  constructor(emit){this.emit=emit;this.lines=[[]];this.row=0;this.column=0;this.state='text';this.sequence='';this.saved=[0,0];this.ended=false;}
  write(text){
    for(const c of text){
      if(this.state==='string'){if(c==='\x07'||c==='\x9c')this.state='text';else if(c==='\x1b')this.state='string-escape';continue;}
      if(this.state==='string-escape'){this.state=c==='\\'?'text':'string';continue;}
      if(this.state==='escape'){if(c==='['){this.state='csi';this.sequence='';}else if(']P^_X'.includes(c))this.state='string';else if('()*+-. /%#'.includes(c))this.state='charset';else{this.state='text';if(c==='7')this.saved=[this.row,this.column];if(c==='8')[this.row,this.column]=this.saved;}continue;}
      if(this.state==='charset'){this.state='text';continue;}
      if(this.state==='csi'){if(c>='@'&&c<='~'){this.control(c,this.sequence);this.state='text';}else if(this.sequence.length<128)this.sequence+=c;else{this.state='text';this.sequence='';}continue;}
      if(c==='\x1b'){this.state='escape';continue;}if(c==='\x9b'){this.state='csi';this.sequence='';continue;}if(c==='\x9d'){this.state='string';continue;}
      if(c==='\r'){this.column=0;continue;}if(c==='\n'){this.row++;this.column=0;this.lines[this.row]??=[];this.flush();continue;}if(c==='\b'){this.column=Math.max(0,this.column-1);continue;}
      if(c==='\t'){const stop=(Math.floor(this.column/8)+1)*8;while(this.column<stop)this.put(' ');continue;}if(c<' '||(c>='\x7f'&&c<='\x9f'))continue;this.put(c);
    }
  }
  put(c){const line=this.lines[this.row]??=[];line[this.column++]=c;}
  control(final,sequence){if(/[^\d;]/.test(sequence))return;const p=sequence.split(';').map(Number),n=Math.max(1,Math.min(10000,p[0]||1)),line=this.lines[this.row]??=[];
    if(final==='K'){if(p[0]===2)this.lines[this.row]=[];else if(p[0]===1){for(let i=0;i<=Math.min(this.column,line.length);i++)line[i]=' ';}else line.length=Math.min(line.length,this.column);}
    else if(final==='D')this.column=Math.max(0,this.column-n);else if(final==='C')this.column=Math.min(10000,this.column+n);else if(final==='G'||final==='`')this.column=n-1;
    else if(final==='A')this.row=Math.max(0,this.row-n);else if(final==='B'){this.row=Math.min(this.lines.length,this.row+n);this.lines[this.row]??=[];}
    else if(final==='s')this.saved=[this.row,this.column];else if(final==='u')[this.row,this.column]=this.saved;
    // Color, device modes and screen clears are not printable transcript text.
  }
  line(value){return Array.from(value||[],c=>c??' ').join('').replace(/ +$/,'');}
  flush(){if(this.row<256)return;const count=this.row-128;this.emit(this.lines.splice(0,count).map(v=>this.line(v)).join('\n')+'\n');this.row-=count;this.saved[0]=Math.max(0,this.saved[0]-count);}
  finish(){if(this.ended)return;this.ended=true;this.emit(this.lines.map(v=>this.line(v)).join('\n'));this.lines=[];}
}
export function readableTerminalText(text){const plain=text.replace(/\r\n/g,'\n');if(!/[\x00-\x08\x0b-\x1f\x7f-\x9f]/.test(plain))return plain;const chunks=[],parser=new TerminalText(value=>chunks.push(value));parser.write(text);parser.finish();return chunks.join('');}
