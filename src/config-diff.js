// Exact line comparison; large changed blocks fall back to replacement, never drop lines.
export function diffConfig(before,after){
  const a=before.replace(/\r\n?/g,'\n').split('\n'),b=after.replace(/\r\n?/g,'\n').split('\n');
  let first=0,lastA=a.length,lastB=b.length;while(first<lastA&&first<lastB&&a[first]===b[first])first++;
  while(lastA>first&&lastB>first&&a[lastA-1]===b[lastB-1]){lastA--;lastB--;}
  const rows=a.slice(0,first).map(text=>({type:'equal',text})),n=lastA-first,m=lastB-first;let simplified=false;
  if(n*m<=1000000){
    const width=m+1,dp=new Uint32Array((n+1)*width);
    for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)dp[i*width+j]=a[first+i]===b[first+j]?dp[(i+1)*width+j+1]+1:Math.max(dp[(i+1)*width+j],dp[i*width+j+1]);
    let i=0,j=0;while(i<n||j<m){if(i<n&&j<m&&a[first+i]===b[first+j]){rows.push({type:'equal',text:a[first+i]});i++;j++;}else if(i<n&&(j===m||dp[(i+1)*width+j]>=dp[i*width+j+1]))rows.push({type:'remove',text:a[first+i++]});else rows.push({type:'add',text:b[first+j++]});}
  }else{simplified=true;for(let i=first;i<lastA;i++)rows.push({type:'remove',text:a[i]});for(let j=first;j<lastB;j++)rows.push({type:'add',text:b[j]});}
  for(let i=lastA;i<a.length;i++)rows.push({type:'equal',text:a[i]});
  let oldLine=0,newLine=0;for(const row of rows){row.oldLine=row.type==='add'?null:++oldLine;row.newLine=row.type==='remove'?null:++newLine;}
  return {rows,added:rows.filter(r=>r.type==='add').length,removed:rows.filter(r=>r.type==='remove').length,simplified};
}
