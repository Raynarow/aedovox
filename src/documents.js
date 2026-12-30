let modulePDF;
export const pdfjs={
  getDocument(options) {
    modulePDF??=import('../vendor/pdf.min.mjs').then(pdf=>{
      pdf.GlobalWorkerOptions.workerSrc='./vendor/pdf.worker.min.mjs';
      return pdf;
    });
    return {promise:modulePDF.then(pdf=>pdf.getDocument(options).promise)};
  }
};
export function margins(pages){
  if(pages.length<4)return pages;
  const lines=pages.map(t=>t.trim().split('\n'));
  for(const i of [0,-1]){
    const count=new Map();
    const key=l=>l.at(i)?.trim().replace(/\s+\d+$/,'').toLowerCase();
    for(const l of lines){
      const k=key(l);
      if(l.length>4&&k&&k.length<100)count.set(k,(count.get(k)||0)+1);
    }
    for(const l of lines)if(l.length>4&&count.get(key(l))>=Math.max(3,pages.length*.55))l.splice(i,1);
  }
  return lines.map(l=>l.join('\n'));
}
export function ordered(items,width){
  const content=items.filter(i=>i.str?.trim());
  const left=[],right=[];
  for(const i of content){
    const x=i.transform[4];
    if(x<width*.48&&x+i.width>width*.54)return items;
    (x<width*.49?left:right).push(i);
  }
  if(Math.min(left.length,right.length)<10)return items;
  const rows=a=>new Set(a.map(i=>Math.round(i.transform[5]/5)));
  const a=rows(left),b=rows(right);
  if(a.size<8||b.size<8||[...a].filter(y=>b.has(y)).length<5)return items;
  const sort=(a,b)=>Math.abs(a.transform[5]-b.transform[5])>2?b.transform[5]-a.transform[5]:a.transform[4]-b.transform[4];
  return [...left.sort(sort),...right.sort(sort)].map(i=>({...i,str:i.str+' '}));
}
