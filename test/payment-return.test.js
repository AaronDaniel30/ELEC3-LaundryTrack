import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const source=await readFile(new URL('../public/js/payment-return.js',import.meta.url),'utf8');
const ref='LT-PAY-12345678-1234-1234-1234-123456789012';
async function run(responses,search='?order=12&ref='+ref){
    const nodes=new Map(),calls=[];
    const document={getElementById(id){if(!nodes.has(id))nodes.set(id,{hidden:true,textContent:'',addEventListener(){}});return nodes.get(id);}};
    const fetch=async(path,options)=>{calls.push([path,options.method]);const r=responses.shift();assert.ok(r,'Unexpected request');return {ok:!r.error,status:r.error||200,json:async()=>({payment:r})};};
    const ctx=vm.createContext({document,location:{search},URLSearchParams,Intl,AbortSignal,fetch,setTimeout:f=>f()});
    await vm.runInContext(source,ctx);
    return {calls,nodes};
}
test('Return page automatically refreshes and displays only server-confirmed paid status',async()=>{const p={reference:ref,status:'pending',amount:35000};const {calls,nodes}=await run([p,{...p,status:'paid'}]);assert.deepEqual(calls,[['/api/payments/orders/12','GET'],['/api/payments/orders/12/refresh','POST']]);assert.equal(nodes.get('heading').textContent,'Payment successful!');});
test('Return page never trusts a forged success flag or a different payment reference',async()=>{const {calls,nodes}=await run([{reference:'different',status:'paid',amount:35000}],'?order=12&ref='+ref+'&status=paid');assert.equal(calls.length,1);assert.equal(nodes.get('heading').textContent,'Payment attempt not found');});
test('Return page keeps unpaid attempts pending and limits automatic requests',async()=>{const p={reference:ref,status:'pending',amount:35000};const {calls,nodes}=await run(Array(10).fill(p));assert.equal(calls.length,10);assert.equal(nodes.get('heading').textContent,'Verification pending');assert.equal(nodes.get('retry').hidden,false);});
