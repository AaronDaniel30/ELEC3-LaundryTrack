import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {openDatabase} from '../src/db/database.js';
import {createApp} from '../src/app.js';
import {hashPassword} from '../src/services/password.js';
test('Payments REST API authorizes checkout, refresh and webhook',async()=>{
    const db=await openDatabase(':memory:');let server;let session;
    const client={async create(reference,amount){session={payment_session_id:'ps-123456789012345678901234',reference_id:reference,amount:amount/100,currency:'PHP',session_type:'PAY',mode:'PAYMENT_LINK',status:'ACTIVE',payment_link_url:'https://checkout-staging.xendit.co/session/demo'};return {...session};},async get(){return {...session};}};
    try{
        const hash=await hashPassword('TestPass1234');for(const [id,role] of [[1,'customer'],[2,'customer'],[3,'staff']])await db.run('INSERT INTO users(id,full_name,email,password_hash,role) VALUES(?,?,?,?,?)',[id,'Demo '+id,'demo'+id+'@example.com',hash,role]);
        server=createApp(db,{payments:{client,webhookToken:'test-webhook'}}).listen(0,'127.0.0.1');await once(server,'listening');const base='http://127.0.0.1:'+server.address().port;
        async function req(path,method='GET',body,cookie,token){const headers={};if(cookie)headers.Cookie=cookie;if(token)headers['x-callback-token']=token;if(body!==undefined)headers['Content-Type']='application/json';const r=await fetch(base+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]};}
        async function login(id){const r=await req('/api/auth/login','POST',{email:'demo'+id+'@example.com',password:'TestPass1234'});assert.equal(r.status,200);return r.cookie;}
        const customer=await login(1),other=await login(2),staff=await login(3);const created=await req('/api/orders','POST',{customerId:1,serviceId:'fold',weight:5},staff);assert.equal(created.status,201);const id=created.data.order.id;const path='/api/payments/orders/'+id;
        assert.equal((await req('/api/payments')).status,401);assert.equal((await req(path+'/checkout','POST',{},staff)).status,403);assert.equal((await req(path+'/checkout','POST',{},other)).status,404);assert.equal((await req(path+'/checkout','POST',undefined,customer)).status,400);
        const p=await req(path+'/checkout','POST',{amount:1},customer);assert.equal(p.status,200);assert.equal(p.data.payment.amount,35000);assert.equal((await req('/api/payments','GET',undefined,other)).data.payments.length,0);
        const body={event:'payment_session.completed',data:{payment_session_id:session.payment_session_id}};session.status='COMPLETED';assert.equal((await req('/api/payments/webhook','POST',body,undefined,'wrong')).status,401);assert.equal((await req('/api/payments/webhook','POST',body,undefined,'test-webhook')).status,200);assert.equal((await req(path+'/refresh','POST',{},customer)).data.payment.status,'paid');assert.equal((await req(path+'/checkout','POST',{},customer)).status,409);
    }finally{try{if(server)await new Promise(resolve=>server.close(resolve));}finally{await db.close();}}
});
