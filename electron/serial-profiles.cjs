const {serialOptions}=require('./model.cjs');
function validateSerialProfile(input){
  if(!input||typeof input!=='object'||typeof input.name!=='string'||!input.name.trim())throw new Error('Serial profile name is required.');
  const text=(value,max=200)=>typeof value==='string'?value.trim().slice(0,max):'';
  const options=serialOptions({...input,path:input.path||'__template__'});
  return {id:text(input.id),name:text(input.name),path:text(input.path,1000),baudRate:options.baudRate,dataBits:options.dataBits,stopBits:options.stopBits,parity:options.parity,rtscts:options.rtscts,xon:options.xon,serialNumber:text(input.serialNumber),vendorId:text(input.vendorId),productId:text(input.productId)};
}
function selectSerialPort(config,ports){
  if(config.serialNumber){const matches=ports.filter(p=>p.serialNumber===config.serialNumber&&(!config.vendorId||p.vendorId===config.vendorId)&&(!config.productId||p.productId===config.productId));if(matches.length===1)return matches[0];if(matches.length>1)throw new Error('Multiple matching USB adapters. Select the port manually.');throw new Error('The saved USB serial adapter is unavailable.');}
  const exact=ports.find(p=>p.path===config.path);if(exact)return exact;
  throw new Error('Serial port is unavailable. Connect the adapter and refresh the port list.');
}
module.exports={validateSerialProfile,selectSerialPort};
