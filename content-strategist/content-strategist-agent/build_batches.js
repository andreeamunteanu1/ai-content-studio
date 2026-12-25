// n8n Code node — read the backlog and prior weekly plans.
const backlog = $input.all().map(x => x.json ?? {});
const history = $('Read Previous Plans').all().map(x => x.json ?? {});
const parts = new Intl.DateTimeFormat('en-CA', {timeZone:'Europe/Bucharest',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
const p = Object.fromEntries(parts.map(x => [x.type,x.value]));
const monday = new Date(Date.UTC(+p.year,+p.month-1,+p.day));
monday.setUTCDate(monday.getUTCDate() + ((8-monday.getUTCDay())%7));
const week_start = monday.toISOString().slice(0,10);
if (history.some(x => String(x.week_start).slice(0,10) === week_start && x.plan_id)) {
  console.log('A plan already exists for '+week_start+'; no duplicate write. Inspect Weekly Plan.');
  return [];
}
const norm = v => String(v ?? '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
const terms = v => new Set(norm(v).split(' ').filter(x => x.length>2 && !['the','and','for','with','how','you','your','from','what','why','this','that','using'].includes(x)));
const duplicate = (a,b) => {
  if (norm(a)===norm(b)) return true;
  const x=terms(a),y=terms(b);
  const common=[...x].filter(k=>y.has(k)).length;
  return common>=3 && common/(new Set([...x,...y]).size||1)>=0.72;
};
const previous = history.filter(x => ['proposed','approved','published','planned','scheduled'].includes(String(x.status??'').toLowerCase())).map(x=>x.topic).filter(Boolean);
const clip = (x,n) => String(x??'').slice(0,n);
const parse = x => {if(Array.isArray(x))return x;try{const v=JSON.parse(x);return Array.isArray(v)?v:null;}catch{return null;}};
const claims = x => {
  const values=parse(x);
  return values ? values.map(c=>typeof c==='string'?c:c.claim+' ['+(c.source_ids??[]).join(',')+']').join('; ') : String(x??'');
};
const sources = x => {
  const values=parse(x);
  return values ? values.map(s=>typeof s==='string'?s:'['+s.id+'] '+s.title+' '+s.url).join('; ') : String(x??'');
};
const candidates = backlog.filter(x=>typeof x.topic==='string' && norm(x.topic) && ['new',''].includes(String(x.status??'').trim().toLowerCase()))
  .sort((a,b)=>(Date.parse(b.created_at)||0)-(Date.parse(a.created_at)||0));
const groups = new Map(), accepted=[];
for(const r of candidates){
  if([...previous,...accepted].some(t=>duplicate(t,r.topic)))continue;
  accepted.push(r.topic);
  const cat=String(r.research_category||'Other');
  if(!groups.has(cat))groups.set(cat,[]);
  groups.get(cat).push(r);
}
// Round-robin categories, choosing newest first in each.
const selected=[];
while(selected.length<24 && [...groups.values()].some(a=>a.length)){
  for(const rows of groups.values()){
    if(rows.length && selected.length<24)selected.push(rows.shift());
  }
}
function hashTitle(title){
  let h=2166136261;
  for(const ch of norm(title)){h=Math.imul(h^ch.charCodeAt(0),16777619)>>>0;}
  return 'idea-'+h.toString(16).padStart(8,'0');
}
const rows=selected.map((r,i)=>{
  const id=hashTitle(r.topic)+'-'+i;
  const raw={...r,id};
  const candidate={id,topic:clip(r.topic,250),category:clip(r.research_category,150),
    audience_problem:clip(r.audience_problem,280),educational_takeaway:clip(r.educational_takeaway,350),
    comedy_angle:clip(r.comedy_angle,250),claims:clip(claims(r.claims),750),sources:clip(sources(r.sources),500),
    uncertainties:clip(r.uncertainties,200)};
  return {raw,candidate};
});
const out=[];
for(let i=0;i<rows.length;i+=4){
  const chunk=rows.slice(i,i+4);
  out.push({json:{week_start,batch_id:i/4+1,ideas:chunk.map(x=>x.candidate),rows:chunk.map(x=>x.raw)}});
}
console.log('Weekly candidates: '+rows.length+'; model batches: '+out.length);
return out;
