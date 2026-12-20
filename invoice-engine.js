/* Financial checks and import/export helpers — no external service or model calls. */
(function(root){
"use strict";
const fields=[
["client","Client"],["direction","Direction"],["invoice_number","Invoice number"],["invoice_date","Invoice date"],
["supplier_name","Supplier name"],["supplier_gstin","Supplier GSTIN"],["buyer_name","Buyer name"],["buyer_gstin","Buyer GSTIN"],
["taxable_amount","Taxable amount (₹)"],["cgst","CGST (₹)"],["sgst","SGST (₹)"],["igst","IGST (₹)"],["cess","Cess (₹)"],["other_charges","Other charges (₹)"],["rounding","Round-off (₹)"],["total_amount","Invoice total (₹)"]
];
const amounts=new Set(["taxable_amount","cgst","sgst","igst","cess","other_charges","rounding","total_amount"]);
const clean=v=>v===null||v===undefined?"":String(v).trim();
const number=v=>{
 if(typeof v==="number")return Number.isFinite(v)?v:null;
 const s=clean(v).replace(/[,₹]/g,"").replace(/^INR\s*/i,"").trim();
 if(!s||!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(s))return null;
 const n=Number(s);return Number.isFinite(n)?n:null;
};
function date(v){let s=clean(v);let m=s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
 if(m)return m[1]+"-"+m[2].padStart(2,"0")+"-"+m[3].padStart(2,"0");
 m=s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
 return m?m[3]+"-"+m[2].padStart(2,"0")+"-"+m[1].padStart(2,"0"):s;
}
function validDate(v){if(!/^\d{4}-\d{2}-\d{2}$/.test(v))return false; const d=new Date(v+"T00:00:00Z");return Number.isFinite(+d)&&d.toISOString().slice(0,10)===v}
const aliases={vendor_name:"supplier_name",vendor_gstin:"supplier_gstin",supplier:"supplier_name",gstin:"supplier_gstin",invoice_no:"invoice_number",invoice_num:"invoice_number",date:"invoice_date",invoice_total:"total_amount",grand_total:"total_amount",total:"total_amount",taxable_value:"taxable_amount",buyer:"buyer_name",customer_name:"buyer_name",customer_gstin:"buyer_gstin",round_off:"rounding"};
function normalise(raw, defaults={}){
 const r={};for(const [k,v] of Object.entries(raw||{})){const key=k.toLowerCase().trim().replace(/[^a-z0-9]+/g,"_").replace(/_$/,"");r[aliases[key]||key]=v}
 const obj={};for(const [k] of fields){let v=r[k]??defaults[k]??"";obj[k]=amounts.has(k)?(number(v)??clean(v)):clean(v)}
 obj.invoice_date=date(obj.invoice_date);obj.supplier_gstin=obj.supplier_gstin.toUpperCase();obj.buyer_gstin=obj.buyer_gstin.toUpperCase();obj.direction=obj.direction.toLowerCase()==="sales"?"Sales":"Purchase";
 return obj;
}
const gstinOK=s=>/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(s);
const fy=s=>validDate(s)?Number(s.slice(0,4))-(Number(s.slice(5,7))<4?1:0):"";
const close=(a,b)=>Math.abs(a-b)<=1.000001;
function duplicateKey(r){return [r.supplier_gstin,r.invoice_number,fy(r.invoice_date)].map(v=>clean(v).toUpperCase()).join("|")}
function checks(r,all=[]){
 const req=["client","invoice_number","invoice_date","supplier_name","supplier_gstin","taxable_amount","cgst","sgst","igst","total_amount"];
 const missing=req.filter(k=>!clean(r[k]));const checks=[];
 const add=(name,passed,fail,ok)=>checks.push({name,passed,message:passed?ok:fail});
 add("Required fields",!missing.length,"Missing: "+missing.map(k=>fields.find(x=>x[0]===k)?.[1]||k).join(", "),"Required invoice fields are present.");
 add("Invoice date",validDate(r.invoice_date),"Enter a valid invoice date (YYYY-MM-DD).","Date format is valid.");
 const gstOk=gstinOK(r.supplier_gstin)&&(!r.buyer_gstin||gstinOK(r.buyer_gstin));
 add("GSTIN format",gstOk,"Check the 15-character supplier GSTIN and buyer GSTIN, if provided.","GSTIN patterns are valid. Registration status is not verified.");
 const nums={};let invalid=[];for(const k of amounts){let n=number(r[k]);if(n===null&&["cess","other_charges","rounding"].includes(k)&&!clean(r[k]))n=0;nums[k]=n;if(n===null||(k!=="rounding"&&n<0))invalid.push(k)}
 add("Numeric amounts",!invalid.length,"Enter valid, non-negative amounts (round-off may be negative): "+invalid.map(k=>fields.find(x=>x[0]===k)?.[1]||k).join(", "),"All required amounts are numeric.");
 const tGood=!invalid.length;const expected=nums.taxable_amount+nums.cgst+nums.sgst+nums.igst+nums.cess+nums.other_charges+nums.rounding;
 add("Invoice arithmetic",tGood&&close(expected,nums.total_amount),tGood?"Expected ₹"+expected.toFixed(2)+" from taxable value, taxes, charges and round-off; actual ₹"+nums.total_amount.toFixed(2)+".":"Complete amounts before checking the total.","Total agrees with taxable value, taxes and adjustments within ₹1.");
 const taxGood=tGood&&!(nums.igst>0&&(nums.cgst>0||nums.sgst>0))&&close(nums.cgst,nums.sgst);
 add("GST component consistency",taxGood,"IGST should not be mixed with CGST/SGST on this invoice-level check; CGST and SGST should agree. Check original invoice.","Tax components pass basic consistency checks.");
 const dup=!!r.invoice_number&&gstinOK(r.supplier_gstin)&&validDate(r.invoice_date)&&all.some(x=>x.id!==r.id&&duplicateKey(x)===duplicateKey(r));
 add("Duplicate invoice",!dup,"Another record has the same supplier GSTIN, invoice number and financial year.","No duplicate supplier/invoice/FY key found in this workspace.");
 return checks;
}
const status=(r,all)=>checks(r,all).some(c=>!c.passed)?"exception":r.approved?"approved":"review";
function parseCSV(s){let rows=[],row=[],cell="",quoted=false;
 for(let i=0;i<s.length;i++){let c=s[i];if(quoted){if(c==='"'){if(s[i+1]==='"'){cell+='"';i++}else quoted=false}else cell+=c}else if(c==='"'&&!cell){quoted=true}else if(c===','){row.push(cell);cell=""}else if(c==='\n'||c==='\r'){if(c==='\r'&&s[i+1]==='\n')i++;row.push(cell);if(row.some(x=>x.trim()))rows.push(row);row=[];cell=""}else cell+=c}
 if(quoted)throw Error("CSV contains an unclosed quote.");row.push(cell);if(row.some(x=>x.trim()))rows.push(row);
 if(rows.length<2)throw Error("CSV requires a header and at least one data row.");const header=rows.shift().map(x=>x.replace(/^\uFEFF/,"").trim());return rows.map((r,i)=>{if(r.length!==header.length)throw Error("CSV row "+(i+2)+" has an incorrect number of columns.");return Object.fromEntries(header.map((h,j)=>[h,r[j]]))});
}
function parseText(text){const defs={
 invoice_number:/^(?:invoice\s*(?:no\.?|number|#)|bill\s*(?:no\.?|number))\s*[:#-]\s*(.+)$/im,
 invoice_date:/^(?:invoice\s*date|date)\s*[:#-]\s*(.+)$/im,
 supplier_name:/^(?:supplier(?:\s*name)?|vendor(?:\s*name)?|seller(?:\s*name)?)\s*[:#-]\s*(.+)$/im,
 supplier_gstin:/^(?:supplier\s*(?:gstin|gst\s*no)|vendor\s*gstin|seller\s*gstin|gstin)\s*[:#-]\s*(.+)$/im,
 buyer_name:/^(?:buyer(?:\s*name)?|bill\s*to|customer(?:\s*name)?)\s*[:#-]\s*(.+)$/im,
 buyer_gstin:/^(?:buyer\s*gstin|customer\s*gstin|recipient\s*gstin)\s*[:#-]\s*(.+)$/im,
 taxable_amount:/^(?:taxable\s*(?:amount|value)|subtotal|sub\s*total)\s*[:#-]\s*(.+)$/im,
 cgst:/^CGST(?:\s*amount)?\s*[:#-]\s*(.+)$/im,sgst:/^SGST(?:\s*amount)?\s*[:#-]\s*(.+)$/im,igst:/^IGST(?:\s*amount)?\s*[:#-]\s*(.+)$/im,cess:/^cess\s*[:#-]\s*(.+)$/im,other_charges:/^other\s*charges\s*[:#-]\s*(.+)$/im,rounding:/^(?:round[ -]?off|rounding)\s*[:#-]\s*(.+)$/im,
 total_amount:/^(?:grand\s*total|invoice\s*total|total\s*(?:amount|payable)|total)\s*[:#-]\s*(.+)$/im
 };let result={};for(const [k,re] of Object.entries(defs)){const m=text.match(re);if(m)result[k]=m[1].trim()}return result;
}
const xmlEscape=x=>String(x).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;");
function col(i){let s="";for(i++;i;i=Math.floor((i-1)/26))s=String.fromCharCode(65+(i-1)%26)+s;return s}
const encoder=new TextEncoder();const bytes=s=>encoder.encode(s);
const pack=(...chunks)=>{const a=new Uint8Array(chunks.reduce((n,x)=>n+x.length,0));let offset=0;for(const x of chunks){a.set(x,offset);offset+=x.length}return a};
const crcTable=Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=(n&1)?0xedb88320^(n>>>1):n>>>1;return n>>>0});const crc32=a=>{let c=0xffffffff;for(let x of a)c=crcTable[(c^x)&255]^(c>>>8);return(c^0xffffffff)>>>0};
const hdr=(size,fn)=>{const b=new Uint8Array(size);fn(new DataView(b.buffer));return b};
const w16=(v,o,n)=>v.setUint16(o,n,true),w32=(v,o,n)=>v.setUint32(o,n,true);
function zip(files){let locals=[],centrals=[],offset=0;for(const [name,body] of Object.entries(files)){const n=bytes(name),data=bytes(body),crc=crc32(data);
const local=hdr(30,v=>{w32(v,0,0x04034b50);w16(v,4,20);w32(v,14,crc);w32(v,18,data.length);w32(v,22,data.length);w16(v,26,n.length)});
const central=hdr(46,v=>{w32(v,0,0x02014b50);w16(v,4,20);w16(v,6,20);w32(v,16,crc);w32(v,20,data.length);w32(v,24,data.length);w16(v,28,n.length);w32(v,42,offset)});
locals.push(local,n,data);centrals.push(central,n);offset+=local.length+n.length+data.length}
const central=pack(...centrals);const end=hdr(22,v=>{w32(v,0,0x06054b50);w16(v,8,Object.keys(files).length);w16(v,10,Object.keys(files).length);w32(v,12,central.length);w32(v,16,offset)});return pack(...locals,central,end)}
function workbook(records){
 const table=[fields.map(x=>x[1]),...records.map(r=>fields.map(([k])=>amounts.has(k)?number(r[k])??"":clean(r[k])))];
 const rows=table.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((x,j)=>{const ref=col(j)+(i+1);return typeof x==="number"?'<c r="'+ref+'"><v>'+x+'</v></c>':'<c r="'+ref+'" t="inlineStr"><is><t xml:space="preserve">'+xmlEscape(x)+'</t></is></c>'}).join("")+'</row>').join("");
 const header='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
 return zip({
 "[Content_Types].xml":header+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
 "_rels/.rels":header+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
 "xl/workbook.xml":header+'<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Approved invoices" sheetId="1" r:id="rId1"/></sheets></workbook>',
 "xl/_rels/workbook.xml.rels":header+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
 "xl/worksheets/sheet1.xml":header+'<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols><col min="1" max="16" width="22" customWidth="1"/></cols><sheetData>'+rows+'</sheetData><autoFilter ref="A1:P'+table.length+'"/></worksheet>'
 });
}
root.CAEngine={fields,amounts,normalise,number,date,validDate,checks,status,parseCSV,parseText,workbook};
})(typeof window!=="undefined"?window:globalThis);
