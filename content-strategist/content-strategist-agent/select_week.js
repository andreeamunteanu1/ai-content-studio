// n8n Code node — global ranking; never treat an HTTP error as an idea.
const batches=$('Build Candidate Batches').all().map(x=>x.json);
if(!batches.length)return [];
const week=batches[0].week_start;
const originals=new Map(batches.flatMap(b=>b.rows.map(r=>[r.id,r])));
const scored=new Map(),notes=[];
let errors=0;
for(const {json} of $input.all()){
  try{
    if(json.error || (json.statusCode!=null && (json.statusCode<200 || json.statusCode>=300)))throw Error('HTTP '+(json.statusCode??'connection error'));
    let body=json.body??json;
    if(typeof body==='string')body=JSON.parse(body);
    let response=body.response??body;
    if(typeof response==='string')response=JSON.parse(response);
    if(response.week_start!==week || !Array.isArray(response.evaluations))throw Error('Unexpected response shape or week');
    for(const e of response.evaluations){
      if(!originals.has(e.id)||!Number.isFinite(e.score)||e.score<0||e.score>100||!e.scores||!['reel','carousel'].includes(e.format))continue;
      scored.set(e.id,{...e,original:originals.get(e.id)});
    }
    for(const w of response.warnings??[])notes.push(String(w));
  }catch(e){errors++;notes.push(String(e.message));}
}
const missing=originals.size-scored.size;
if(missing)notes.push(missing+' candidate(s) missing valid evaluations; plan is partial.');
const sorted=[...scored.values()].sort((a,b)=>b.score-a.score || b.scores.evidence_quality-a.scores.evidence_quality || String(a.id).localeCompare(String(b.id)));
const qualified=sorted.filter(e=>e.score>=80 && e.scores.evidence_quality>=6);
const chosen=[], used=new Set(),counts=new Map();
const cat=e=>String(e.original.research_category??'Other');
function take(format,cap){
  const candidate=qualified.find(e=>!used.has(e.id) && (!format||e.format===format) && (counts.get(cat(e))??0)<cap);
  if(!candidate)return false;
  chosen.push(candidate);used.add(candidate.id);counts.set(cat(candidate),(counts.get(cat(candidate))??0)+1);return true;
}
// Aim for three reels and two carousels, with no more than two from a category
// when alternatives exist. Never lower the quality/evidence thresholds to fill slots.
for(const f of ['reel','carousel','reel','carousel','reel'])take(f,2);
while(chosen.length<5 && take(null,2)){}
if(chosen.length<5 && qualified.length>chosen.length){
  notes.push('Category cap relaxed because too few diverse qualified ideas were available.');
  while(chosen.length<5 && take(null,5)){}
}
if(chosen.length<5)notes.push('Only '+chosen.length+' ideas reached the primary quality threshold (80/100, evidence >=6/10).');
const reserves=sorted.filter(e=>!used.has(e.id)&&e.score>=65&&e.scores.evidence_quality>=6).slice(0,2);
if(reserves.length<2)notes.push('Only '+reserves.length+' reserve ideas met the threshold.');
const warning=[...new Set(notes)].join(' | ').slice(0,3000);
const asText=x=>typeof x==='string'?x:JSON.stringify(x??'');
const safe=x=>{if(typeof x==='string'&&/^[=+\-@]/.test(x))return "'"+x;return x;};
const makeDate=i=>{const d=new Date(week+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+i);return d.toISOString().slice(0,10);};
const toRow=(e,i,reserve)=>({
  plan_id:week+':'+e.id,week_start:week,slot:reserve?'Reserve '+(i+1):['Mon','Tue','Wed','Thu','Fri'][i],
  publish_date:reserve?'':makeDate(i),idea_id:e.id,topic:e.original.topic,
  research_category:e.original.research_category??'',score:e.score,score_breakdown:JSON.stringify(e.scores),
  editorial_rationale:e.rationale,content_type:e.content_type,format:e.format,
  hook:e.hook,creative_concept:e.creative_concept,creative_instructions:(e.creative_instructions??[]).join('\n'),
  cta:e.cta,production_complexity:e.production_complexity,duration_seconds:e.duration_seconds??'',slide_count:e.slide_count??'',
  educational_takeaway:e.original.educational_takeaway??'',audience_problem:e.original.audience_problem??'',
  claims:asText(e.original.claims),sources:asText(e.original.sources),uncertainties:asText(e.original.uncertainties),
  verification:(e.verification??[]).join('\n'),review_required:true,status:reserve?'Reserve':'Proposed',
  plan_warning:warning,candidates_evaluated:scored.size,candidates_considered:originals.size
});
const results=[...chosen.map((e,i)=>toRow(e,i,false)),...reserves.map((e,i)=>toRow(e,i,true))];
if(!results.length){
  console.log('No rows qualified. '+warning+' HTTP failures: '+errors);
  return [];
}
return results.map(row=>({json:Object.fromEntries(Object.entries(row).map(([k,v])=>[k,safe(v)]))}));
