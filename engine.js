(function(root){
"use strict";
const templates={"Monthly accounting":["Bank statement","Sales invoices","Purchase invoices","Expense receipts"],"GST":["Sales register","Purchase register"],"TDS":["Payment register","TDS challan"],"ITR":["Income statement","Bank statement","Investment statement"],"Audit":["Trial balance","Bank confirmation","Ledger exports"]};
const types=[...new Set(Object.values(templates).flat())];
const names=["Patel Industries","Shah Enterprises","Mehta Traders","Krishna Textiles","Desai Associates","Surya Foods","Narmada Logistics","Lotus Packaging","Gujarat Tools","Sapphire Retail","Riverfront Studio","Arjun Chemicals","Aarav Hardware","Prism Exports","Avani Services","Unity Fabrics","Kiran Traders","Apex Components","Vardhan Motors","Nexa Solutions","Om Distributors","Prakash Metals","Orbit Design","Greenleaf Foods","Summit Consulting"];
const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
const iso=d=>d.toISOString().slice(0,10);
const today=()=>iso(new Date());
const month=()=>today().slice(0,7);
const monthLabel=p=>new Date(p+"-01T12:00:00").toLocaleDateString("en-IN",{month:"long",year:"numeric"});
const dayLabel=d=>d?new Date(d+"T12:00:00").toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric"}):"—";
function offset(n){const d=new Date();d.setUTCDate(d.getUTCDate()+n);return iso(d)}
function dueFor(p){let d=new Date(p+"-01T12:00:00Z");d.setUTCMonth(d.getUTCMonth()+1);d.setUTCDate(5);return iso(d)}
function checklist(services){return [...new Set(services.flatMap(s=>templates[s]||[]))]}
function newRequest(client,period,due,items=checklist(client.services)){
 return {id:uid(),clientId:client.id,period,due,items:items.map(type=>({id:uid(),type,status:"pending",documentId:null,note:""})),created:today(),lastReminder:null,promise:null,reminderCount:0,requestSent:false,notes:[]};
}
function readiness(r){return r.items.every(i=>i.status==="approved")?"ready":r.items.some(i=>i.status==="review"||i.status==="rejected")?"review":r.due<today()?"overdue":"pending"}
const progress=r=>r.items.filter(i=>i.status==="approved").length;
function dueReminder(r){return !r.items.every(i=>i.status==="approved")&&r.items.some(i=>["pending","rejected"].includes(i.status))&&(!r.promise||r.promise<=today())&&(!r.lastReminder||r.lastReminder<today())}
function stats(reqs){let s={total:reqs.length,ready:0,review:0,overdue:0,pending:0,received:0,documents:0};for(const r of reqs){s[readiness(r)]++;s.received+=progress(r);s.documents+=r.items.length}return s}
function initial(){
 let p=month(),clients=names.map((name,i)=>({id:"c"+(i+1),name,email:"client"+(i+1)+"@example.test",phone:"",services:i%5===0?["GST"]:i%4===0?["Monthly accounting","TDS"]:["Monthly accounting"],created:today()}));
 let requests=[],docs=[];
 clients.forEach((c,i)=>{const r=newRequest(c,p,i>=22?offset(-2):offset(8));r.requestSent=i<19;
 r.items.forEach((item,j)=>{let approved=i<16||(i<22&&j<Math.max(1,r.items.length-1));if(approved||i>=19&&i<22&&j===r.items.length-1){let status=approved?"approved":"review",doc={id:uid(),clientId:c.id,requestId:r.id,itemId:item.id,name:item.type.toLowerCase().replaceAll(" ","_")+"_"+p+".txt",type:item.type,period:p,received:today(),status,source:"Sample data",note:status==="review"?"Please verify reporting period.":"Approved example",text:"Synthetic example only. Document type: "+item.type+"\nReporting month: "+p};docs.push(doc);item.status=status;item.documentId=doc.id}});
 requests.push(r)});
 return {version:1,clients,requests,docs,activity:[{id:uid(),text:"Demo workspace created with 25 fictional clients.",at:new Date().toISOString()}],settings:{firm:"YashFlow Demo CA",email:"",reminderDays:3},outbox:[]};
}
function inferType(name,text=""){const s=(name+" "+text.slice(0,4500)).toLowerCase().replace(/[_-]/g," ");let choices=[
 ["Credit card statement",/credit card statement/],
 ["Bank statement",/bank\s*(?:account\s*)?statement|statement of account|opening balance.*closing balance/s],["Purchase register",/purchase register/],["Sales register",/sales register/],["Purchase invoices",/purchase invoice|supplier invoice|vendor invoice/],["Sales invoices",/sales invoice|customer invoice/],["Expense receipts",/expense|receipt/],["TDS challan",/tds challan/],["Payment register",/payment register/],["Income statement",/income statement|form 16/],["Investment statement",/investment statement/],["Trial balance",/trial balance/],["Bank confirmation",/bank confirmation/],["Ledger exports",/ledger export|general ledger/]];
 return choices.find(x=>x[1].test(s))?.[0]||"Unknown";
}
function inferPeriod(name,text=""){let s=name+" "+text.slice(0,5000);let found=s.match(/(?<!\d)(20\d{2})[-_/.](0[1-9]|1[0-2])(?!\d)/);if(found)return found[1]+"-"+found[2];let n=s.match(/\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(20\d{2})\b/i);if(n){let idx=["january","february","march","april","may","june","july","august","september","october","november","december"].indexOf(n[1].toLowerCase());return n[2]+"-"+String(idx+1).padStart(2,"0")}return "";}
function analyzeLocal(name,text,period,expected){let type=inferType(name,text),detectedPeriod=inferPeriod(name,text);let warnings=[];if(type==="Unknown")warnings.push("Document type not detected");if(expected&&type!=="Unknown"&&type!==expected)warnings.push("Type differs from checklist");if(!detectedPeriod)warnings.push("Reporting period not detected");else if(detectedPeriod!==period)warnings.push("Reporting period differs from request");if(!text)warnings.push("File contents not extracted; verify manually");return {type,period:detectedPeriod,warnings,method:"Rules-based suggestion",summary:warnings.length?warnings.join("; "):"Suggested match. Verify source document before approval."}}
function replyLocal(text){const s=text.toLowerCase();let d="";if(/\btomorrow\b/.test(s))d=offset(1);else if(/\btoday\b/.test(s))d=today();else{const m=s.match(/\b(20\d{2}-\d{2}-\d{2})\b/);if(m&&!Number.isNaN(Date.parse(m[1])))d=m[1]}return {promise:d,summary:d?"Client appears to promise submission on "+dayLabel(d)+". Confirm before saving.":"No unambiguous promised date found. Review this reply.",method:"Rules-based suggestion"}}
function pendingItems(r){return r.items.filter(i=>["pending","rejected"].includes(i.status))}
function draft(c,r,firm,kind="request"){const items=kind==="reminder"?pendingItems(r):r.items.filter(x=>x.status!=="approved");const ref=r.id.slice(0,8).toUpperCase();const subject=(kind==="reminder"?"Reminder":"Document request")+" · "+monthLabel(r.period)+" · "+c.name+" [CA-"+ref+"]";
 const body="Hello "+c.name+",\n\n"+(kind==="reminder"?"A friendly reminder that the following documents are still outstanding:":"Please provide the following documents for "+monthLabel(r.period)+":")+"\n\n"+items.map(i=>"- "+i.type+(i.status==="rejected"&&i.note?" ("+i.note+")":"")).join("\n")+"\n\nRequested by: "+dayLabel(r.due)+".\nPlease reply to this email or forward the relevant document emails.\n\nThank you,\n"+firm;return {subject,body,to:c.email}}
const csvCell=v=>{let s=String(v??"");if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};
function exportRows(state,period){let rows=[["Client","Email","Period","Due","Document type","Status","Document filename","Review note"]];for(const r of state.requests.filter(x=>x.period===period)){let c=state.clients.find(x=>x.id===r.clientId);for(const i of r.items){let d=state.docs.find(x=>x.id===i.documentId);rows.push([c?.name,c?.email,r.period,r.due,i.type,i.status,d?.name,i.note])}}return rows.map(r=>r.map(csvCell).join(",")).join("\r\n")}
function parseCSV(text){let rows=[],row=[],cell="",quoted=false;for(let i=0;i<text.length;i++){let c=text[i];if(quoted){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++}else quoted=false}else cell+=c}else if(c==='"'&&!cell)quoted=true;else if(c===","){row.push(cell);cell=""}else if(c==="\n"){row.push(cell.replace(/\r$/,""));if(row.some(x=>x.trim()))rows.push(row);row=[];cell=""}else cell+=c}if(quoted)throw Error("Unclosed CSV quote");row.push(cell.replace(/\r$/,""));if(row.some(x=>x.trim()))rows.push(row);return rows}
root.CA={templates,types,uid,today,month,monthLabel,dayLabel,offset,dueFor,checklist,newRequest,readiness,progress,dueReminder,stats,initial,analyzeLocal,replyLocal,pendingItems,draft,exportRows,parseCSV};
})(globalThis);
