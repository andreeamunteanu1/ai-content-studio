import json, uuid
from pathlib import Path
p=Path(__file__).parent
def node(name,typ,version,params,pos,**extras):
    return {"parameters":params,"id":str(uuid.uuid4()),"name":name,"type":"n8n-nodes-base."+typ,"typeVersion":version,"position":pos,**extras}
def loc(value,mode):return {"__rl":True,"value":value,"mode":mode}
def sheet(name):return {"resource":"sheet","operation":"read","documentId":loc("REPLACE_WITH_SPREADSHEET_ID","id"),"sheetName":loc(name,"name"),"options":{}}
nodes=[
node("Manual Trigger","manualTrigger",1,{},[0,-100]),
node("Weekly Schedule","scheduleTrigger",1.3,{"rule":{"interval":[{"field":"cronExpression","expression":"0 18 * * 0"}]}},[0,100]),
node("Read Previous Plans","googleSheets",4.6,sheet("Weekly Plan"),[240,0],alwaysOutputData=True,executeOnce=True),
node("Read Research Backlog","googleSheets",4.6,sheet("Research Backlog"),[480,0],alwaysOutputData=True,executeOnce=True),
node("Build Candidate Batches","code",2,{"mode":"runOnceForAllItems","jsCode":(p/"build_batches.js").read_text()},[720,0]),
node("Content Strategist","httpRequest",4.2,{"method":"POST","url":"https://REPLACE_WITH_STRATEGIST_GATEWAY/content-strategist/chat","authentication":"genericCredentialType","genericAuthType":"httpHeaderAuth","sendBody":True,"contentType":"json","specifyBody":"json","jsonBody":"={{ { message: JSON.stringify({ week_start: $json.week_start, ideas: $json.ideas }), context: { format: 'json' } } }}","options":{"batching":{"batch":{"batchSize":1,"batchInterval":90000}},"response":{"response":{"fullResponse":True,"neverError":True,"responseFormat":"autodetect"}},"timeout":120000}},[960,0],onError="continueRegularOutput"),
node("Select Weekly Plan","code",2,{"mode":"runOnceForAllItems","jsCode":(p/"select_week.js").read_text()},[1200,0]),
node("Write Weekly Plan","googleSheets",4.6,{"resource":"sheet","operation":"appendOrUpdate","documentId":loc("REPLACE_WITH_SPREADSHEET_ID","id"),"sheetName":loc("Weekly Plan","name"),"columns":{"mappingMode":"autoMapInputData","value":{},"matchingColumns":["plan_id"],"schema":[],"attemptToConvertTypes":False,"convertFieldsToString":False},"options":{}},[1440,0]),
]
chain=[n["name"] for n in nodes[2:]]
connections={name:{"main":[[{"node":target,"type":"main","index":0}]]} for name,target in zip(chain,chain[1:])}
for name in ["Manual Trigger","Weekly Schedule"]:connections[name]={"main":[[{"node":chain[0],"type":"main","index":0}]]}
workflow={"name":"AI Content Studio — Weekly Content Strategist","nodes":nodes,"pinData":{},"connections":connections,"active":False,"settings":{"executionOrder":"v1","timezone":"Europe/Bucharest"},"tags":[]}
(p/"weekly-strategist.n8n.json").write_text(json.dumps(workflow,indent=2,ensure_ascii=False)+"\n")
