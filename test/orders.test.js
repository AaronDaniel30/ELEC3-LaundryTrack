import {test} from 'node:test';
import assert from 'node:assert/strict';
import {openDatabase} from '../src/db/database.js';
import {calculatePrice,canAdvance,createOrder,editOrder,advanceOrder,deleteOrder,listOrders,lookupOrder,getOrder,updateRate,seedDemoOrders} from '../src/services/orders.js';
const customer={id:1,role:'customer'},staff={id:3,role:'staff'};
async function fixture(fn){const db=await openDatabase(':memory:');try{for(const [id,role] of [[1,'customer'],[2,'customer'],[3,'staff']])await db.run('INSERT INTO users(id,full_name,email,password_hash,role) VALUES(?,?,?,?,?)',[id,'Test '+id,'test'+id+'@example.com','fixture',role]);await fn(db);}finally{await db.close();}}
const input={customerId:1,weight:5,serviceId:'fold'};
test('Price computes integer centavos',()=>assert.equal(calculatePrice(5,'fold').total,35000));
test('Price rejects invalid weight or service',()=>{for(const w of [0,-1,Infinity,1001,'5',0.15])assert.throws(()=>calculatePrice(w,'fold'));assert.throws(()=>calculatePrice(5,'missing'));});
test('Price accepts minimum and maximum weight',()=>{assert.equal(calculatePrice(.1,'wash').total,350);assert.equal(calculatePrice(1000,'wash').total,3500000);});
test('Status transition permits only next step',()=>{assert.equal(canAdvance('received','washing'),true);assert.equal(canAdvance('received','ready'),false);assert.equal(canAdvance('claimed','received'),false);assert.equal(canAdvance('ready','claimed'),true);});
test('Order create calculates total and ignores browser total',()=>fixture(async db=>{const o=await createOrder(db,staff,{...input,total:1});assert.equal(o.total,35000);assert.match(o.claim_code,/^LT-[A-F0-9]{24}$/);assert.equal(o.status,'received');}));
test('Order create rejects invalid customer',()=>fixture(async db=>{await assert.rejects(createOrder(db,staff,{...input,customerId:3}),{status:400});}));
test('Order edit recomputes price and delete works for received',()=>fixture(async db=>{const o=await createOrder(db,staff,input);assert.equal((await editOrder(db,staff,o.id,{...input,weight:.1})).total,700);await deleteOrder(db,staff,o.id);await assert.rejects(getOrder(db,o.id,staff),{status:404});}));
test('Order transitions reject skipping and lock processed records',()=>fixture(async db=>{const o=await createOrder(db,staff,input);await assert.rejects(advanceOrder(db,staff,o.id,'ready'),{status:409});for(const s of ['washing','ready','claimed'])assert.equal((await advanceOrder(db,staff,o.id,s)).status,s);await assert.rejects(editOrder(db,staff,o.id,input),{status:409});await assert.rejects(deleteOrder(db,staff,o.id),{status:409});}));
test('Customer sees own orders only and public lookup omits personal data',()=>fixture(async db=>{const o=await createOrder(db,staff,input);await createOrder(db,staff,{...input,customerId:2});assert.equal((await listOrders(db,customer)).length,1);await assert.rejects(getOrder(db,o.id,{id:2,role:'customer'}),{status:404});const row=await lookupOrder(db,o.claim_code.toLowerCase());assert.equal(row.status,'received');assert.equal(row.customer_id,undefined);assert.equal(row.customer_name,undefined);await assert.rejects(lookupOrder(db,'bad'),{status:400});await assert.rejects(lookupOrder(db,'LT-'+'0'.repeat(24)),{status:404});}));
test('Rate update validates and preserves old order totals',()=>fixture(async db=>{const o=await createOrder(db,staff,input);await assert.rejects(updateRate(db,'fold',0),{status:400});await assert.rejects(updateRate(db,'missing',100),{status:404});await updateRate(db,'fold',100);assert.equal((await getOrder(db,o.id,staff)).total,35000);assert.equal((await createOrder(db,staff,input)).total,500);}));
test('Order seeder creates 20 records without duplicates',()=>fixture(async db=>{for(let i=1;i<=20;i++)await db.run('INSERT INTO users(full_name,email,password_hash,role) VALUES(?,?,?,?)',['Demo '+i,'demo.customer'+String(i).padStart(2,'0')+'@example.com','fixture','customer']);await db.run('INSERT INTO users(full_name,email,password_hash,role) VALUES(?,?,?,?)',['Demo staff','demo.staff01@example.com','fixture','staff']);assert.equal(await seedDemoOrders(db),20);assert.equal(await seedDemoOrders(db),0);assert.equal((await listOrders(db,staff)).length,20);}));
test('Price computes correct total for fractional laundry weight', () => {
    assert.equal(calculatePrice(2.3, 'express').total, 21850);
});

test('Order create rejects inactive customer', () => fixture(async db => {
    await db.run('UPDATE users SET is_active = 0 WHERE id = ?', [1]);
    await assert.rejects(createOrder(db, staff, input), {status: 400});
}));
test('Price rounds custom service rate to the nearest centavo', () => {
    const rates = [
        { id: 'wash', name: 'Wash Only', rate: 3555 }
    ];

    const result = calculatePrice(0.3, 'wash', rates);

    assert.equal(result.weightUnits, 3);
    assert.equal(result.total, 1067);
});

test('Status transition rejects unchanged and unknown statuses', () => {
    assert.equal(canAdvance('washing', 'washing'), false);
    assert.equal(canAdvance('ready', 'invalid'), false);
    assert.equal(canAdvance('invalid', 'received'), false);
});
