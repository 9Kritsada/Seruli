const crypto=require('node:crypto');

/** Questions waiting for the user. Anything that goes away before an answer counts as Cancel. */
class SshPrompts{
  constructor(send){this.send=send;this.pending=new Map();}
  ask(sessionId,payload){
    const promptId=crypto.randomUUID();
    return new Promise(resolve=>{this.pending.set(promptId,{sessionId,resolve});this.send({...payload,promptId,sessionId});});
  }
  answer(input){
    const waiting=this.pending.get(input?.promptId);if(!waiting)return false;
    this.pending.delete(input.promptId);
    const reply={accepted:input.accepted===true,remember:input.remember===true};
    if(Array.isArray(input?.responses))reply.responses=input.responses.map(v=>String(v??''));
    waiting.resolve(reply);return true;
  }
  cancel(sessionId){
    for(const [promptId,waiting] of this.pending)if(sessionId===undefined||waiting.sessionId===sessionId){this.pending.delete(promptId);this.send({dismiss:promptId});waiting.resolve({accepted:false,remember:false});}
  }
}
/** Only a plain password question may be answered with the saved password; one-time codes go to the user. */
function asksForPassword(prompts){
  if(prompts.length!==1||prompts[0].echo)return false;
  const text=String(prompts[0].prompt||'');
  return /password|รหัสผ่าน/i.test(text)&&!/one.?time|otp|token|code|new password/i.test(text);
}
/** The login time limit. It stops while the user is typing an answer. */
function loginTimer(ms,expire){
  let timer,done=false;
  const pause=()=>clearTimeout(timer);
  const resume=()=>{pause();if(!done)timer=setTimeout(expire,ms);};
  const stop=()=>{done=true;pause();};
  resume();return {pause,resume,stop};
}
module.exports={SshPrompts,asksForPassword,loginTimer};
