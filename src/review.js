export function schedule(previous={},grade,now=Date.now()){
 const days=previous.days||0;
 const interval=[0,Math.max(1,Math.ceil(days*1.2)),days?Math.ceil(days*2.4):2,days?Math.ceil(days*3.5):4][grade];
 const due=new Date(now);
 if(interval){due.setDate(due.getDate()+interval);due.setHours(0,0,0,0)}
 else due.setMinutes(due.getMinutes()+10);
 return {days:interval,due:+due,count:(previous.count||0)+1,correct:(previous.correct||0)+Number(grade>=2),last:now};
}
export async function question(text,lang){
 const options={expectedInputs:[{type:'text',languages:[lang]}],expectedOutputs:[{type:'text',languages:[lang]}]};
 if(!globalThis.LanguageModel||await LanguageModel.availability(options)!=='available')
  throw Error('Este navegador no tiene un modelo local disponible para este idioma. Podés escribir tu pregunta.');
 const session=await LanguageModel.create(options);
 try{
  const task={en:'Write one study question answered by the passage. Return only the question.',es:'Escribí una sola pregunta de estudio cuya respuesta sea el fragmento. Devolvé solo la pregunta.',pt:'Escreva uma pergunta de estudo respondida pelo trecho. Retorne apenas a pergunta.'};
  return (await session.prompt(task[lang]+'\n'+text.slice(0,2600))).trim();
 }finally{session.destroy()}
}
