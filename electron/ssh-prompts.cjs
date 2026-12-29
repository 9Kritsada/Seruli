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
    this.pending.delete(input.promptId);waiting.resolve({accepted:input.accepted===true,remember:input.remember===true});return true;
  }
  cancel(sessionId){
    for(const [promptId,waiting] of this.pending)if(sessionId===undefined||waiting.sessionId===sessionId){this.pending.delete(promptId);this.send({dismiss:promptId});waiting.resolve({accepted:false,remember:false});}
  }
}
module.exports={SshPrompts};
