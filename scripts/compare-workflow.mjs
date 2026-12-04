// Run separately: node --test scripts/compare-workflow.mjs
// A minimal DOM adapter executes the untouched baseline script, not a rewrite.
// Synthetic submit deliberately bypasses native HTML validation, like a modified client.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { openDatabase } from '../src/db/database.js';
import { createOrder, advanceOrder, deleteOrder, getOrder } from '../src/services/orders.js';
const html = await readFile(new URL('../ai-slop/index.html', import.meta.url),'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/i)?.[1];
assert.ok(script, 'Original baseline script is required');
function baseline(){
 const elements=new Map(), store=new Map();
 const element=tag=>({tag, value:'',children:[], handlers:{},textContent:'',append(...nodes){this.children.push(...nodes);if(this.tag==='select'&&this.children.length===1)this.value=nodes[0].value;},replaceChildren(){this.children=[];},setAttribute(){},addEventListener(n,f){this.handlers[n]=f;},reset(){}});
 const get=id=>{if(!elements.has(id))elements.set(id,element(['service','filter'].includes(id)?'select':'input'));return elements.get(id);};
 const ctx=vm.createContext({document:{getElementById:get,createElement:element},localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)},confirm:()=>true,console});
 vm.runInContext(script,ctx,{timeout:1000});get('filter').value='';
 const rows=()=>JSON.parse(store.get('laundrytrack.orders.v1')||'[]');
 return {
  async create(weight){get('customer').value='Fictional customer';get('weight').value=String(weight);get('service').value='Wash, Dry & Fold';get('orderForm').handlers.submit({preventDefault(){},target:get('orderForm')});const row=rows()[0];if(!row)throw Error('Order rejected');return {total:Math.round(row.total*100),status:row.status};},
  async advance(status){const tr=get('rows').children[0];const select=tr.children[5].children[0];select.value=({ready:'Ready for Pickup',washing:'Washing',claimed:'Claimed',received:'Pending'})[status];select.onchange();return rows()[0].status;},
  async remove(){get('rows').children[0].children[6].children[0].onclick();return rows().length===0;},
  close:async()=>{}
 };
}
async function engineered(){
 const db=await openDatabase(':memory:');
 try {for(const [id,role] of [[1,'customer'],[2,'staff']]) await db.run('INSERT INTO users(id,full_name,email,password_hash,role) VALUES(?,?,?,?,?)',[id,'Fixture '+id,'fixture'+id+'@example.com','test-only',role]);}catch(e){await db.close();throw e;}
 const user={id:2,role:'staff'};let order;
 return {async create(weight){order=await createOrder(db,user,{customerId:1,weight,serviceId:'fold'});return order;},async advance(status){return (await advanceOrder(db,user,order.id,status)).status;},async remove(){await deleteOrder(db,user,order.id);try{await getOrder(db,order.id,user);return false;}catch(e){if(e.status===404)return true;throw e;}},close:()=>db.close()};
}
const rejects=async f=>{try{await f();return false;}catch{return true;}};
const scenarios=[
 ['5 kg at PHP 70/kg = 35000 centavos',async a=>(await a.create(5)).total===35000,true],
 ['Minimum 0.1 kg = 700 centavos',async a=>(await a.create(.1)).total===700,true],
 ['Reject zero weight',async a=>rejects(()=>a.create(0)),true],
 ['Reject 0.15 kg even if browser validation is bypassed',async a=>rejects(()=>a.create(.15)),false],
 ['Reject skipping received directly to ready',async a=>{await a.create(5);return rejects(()=>a.advance('ready'));},false],
 ['Reject moving claimed back to received',async a=>{await a.create(5);for(const s of ['washing','ready','claimed'])await a.advance(s);return rejects(()=>a.advance('received'));},false],
 ['Reject deletion of claimed order',async a=>{await a.create(5);for(const s of ['washing','ready','claimed'])await a.advance(s);return rejects(()=>a.remove());},false]
];
for(const [name,run,expectedBaseline] of scenarios){
 test(name,async()=>{const b=baseline(), e=await engineered();try{const before=await run(b),after=await run(e);console.log(`${name} | baseline: ${before?'PASS':'FAIL'} | engineered: ${after?'PASS':'FAIL'}`);assert.equal(after,true,'Engineered version must meet the common rule');assert.equal(before,expectedBaseline,'Baseline result changed; review comparison');}finally{await b.close();await e.close();}});
}
