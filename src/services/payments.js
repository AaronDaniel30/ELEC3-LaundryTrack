import { randomUUID, timingSafeEqual } from 'node:crypto';
import { getOrder, orderError } from './orders.js';

export function xenditClient({key=process.env.XENDIT_SECRET_KEY, fetcher=fetch}={}) {
    async function request(path, body) {
        if (!key?.startsWith('xnd_development_')) throw orderError(503,'Xendit test key is not configured.');
        let response, data;
        try {
            response=await fetcher('https://api.xendit.co'+path,{method:body?'POST':'GET',headers:{Authorization:'Basic '+Buffer.from(key+':').toString('base64'),'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(8000),redirect:'error'});
            data=await response.json();
        } catch { console.warn('[Xendit] Network, timeout or invalid JSON response'); throw orderError(502,'Cannot reach Xendit.'); }
        if (!response.ok) { console.warn('[Xendit] Provider HTTP status:',response.status); throw orderError(502,'Xendit rejected the request.'); }
        return data;
    }
    return {
        ensureConfigured(){if(!key?.startsWith('xnd_development_'))throw orderError(503,'Xendit test key is not configured.');},
        create: (reference, cents)=>request('/sessions',{reference_id:reference,session_type:'PAY',mode:'PAYMENT_LINK',amount:cents/100,currency:'PHP',country:'PH',capture_method:'AUTOMATIC',allow_save_payment_method:'DISABLED',allowed_payment_channels:['GCASH'],description:'LaundryTrack Test Payment'}),
        get: id=>request('/sessions/'+encodeURIComponent(id))
    };
}
export function verifySession(p, s) {
    if (!s || typeof s.payment_session_id!=='string' || !/^ps-[a-zA-Z0-9-]{8,100}$/.test(s.payment_session_id) || (p.session_id && p.session_id!==s.payment_session_id) || s.reference_id!==p.reference || s.currency!=='PHP' || s.session_type!=='PAY' || s.mode!=='PAYMENT_LINK' || !Number.isFinite(s.amount) || Math.abs(s.amount*100-p.amount)>1e-6) throw orderError(502,'Payment details could not be verified.');
    const status=({ACTIVE:'pending',COMPLETED:'paid',EXPIRED:'expired',CANCELED:'failed'})[s.status];
    if(!['pending','paid','expired','failed'].includes(status)) throw orderError(502,'Unknown payment status.');
    return status;
}
export function checkoutUrl(value) {
    try { const url=new URL(value); if(url.protocol==='https:' && !url.username && !url.password && !url.port && ['checkout-staging.xendit.co','checkout.xendit.co','xen.to','dev.xen.to'].includes(url.hostname)) return url.href; } catch { /* invalid URL */ }
    throw orderError(502,'Invalid checkout URL.');
}
export function validWebhookToken(actual, expected) {
    if(typeof actual!=='string'||typeof expected!=='string'||!expected) return false;
    const a=Buffer.from(actual), b=Buffer.from(expected);
    return a.length===b.length && timingSafeEqual(a,b);
}
const active="('creating','pending','review','paid')";
export async function listPayments(db,user) {
    return db.all(`SELECT p.id,p.order_id,p.reference,p.amount,p.status,p.created_at,p.updated_at,p.paid_at,o.claim_code,o.customer_id,u.full_name AS customer_name FROM payments p JOIN orders o ON o.id=p.order_id JOIN users u ON u.id=o.customer_id ${user.role==='customer'?'WHERE o.customer_id=?':''} ORDER BY p.id DESC`,user.role==='customer'?[user.id]:[]);
}
export async function paymentFor(db,id,user) {
    await getOrder(db,id,user);
    return db.get('SELECT * FROM payments WHERE order_id=? ORDER BY id DESC LIMIT 1',[id]);
}
function publicPayment(p) { if(!p)return null; const {session_id,checkout_url,...rest}=p; return {...rest,checkout_url:p.status==='pending'?checkout_url:null}; }
export async function getPayment(db,id,user) { return publicPayment(await paymentFor(db,id,user)); }
export async function startPayment(db,id,user,client=xenditClient()) {
    if(user.role!=='customer')throw orderError(403,'Only customers can start payments.');
    const o=await getOrder(db,id,user);
    const existing=await paymentFor(db,id,user);
    if(existing?.status==='pending'){
        const current=await reconcile(db,existing,client);
        if(current.status==='pending' || current.status==='paid')return publicPayment(current);
        if(!['expired','failed'].includes(current.status))throw orderError(409,'Payment requires review.');
    }
    if(existing && ['creating','review','paid'].includes(existing.status))throw orderError(409,'Payment already exists or requires review.');
    if(o.status==='claimed')throw orderError(409,'Claimed orders cannot start a new payment.');
    if(o.total<100)throw orderError(400,'Payment must be at least one peso.');
    client.ensureConfigured?.();
    // Atomically reserve the order, including its current amount and owner.
    const reference='LT-PAY-'+randomUUID();
    const result=await db.run(`INSERT OR IGNORE INTO payments(order_id,reference,amount,status) SELECT id,?,total,'creating' FROM orders WHERE id=? AND customer_id=? AND total=? AND status!='claimed' AND NOT EXISTS (SELECT 1 FROM payments WHERE order_id=? AND status IN ${active})`,[reference,id,user.id,o.total,id]);
    if(!result.changes)throw orderError(409,'Order or payment changed. Refresh first.');
    const p=await db.get('SELECT * FROM payments WHERE reference=?',[reference]);
    let verifiedId=null;
    try {
        const s=await client.create(reference,p.amount);
        const status=verifySession(p,s);
        verifiedId=s.payment_session_id;
        if(status!=='pending')throw orderError(502,'Unexpected checkout status.');
        const url=checkoutUrl(s.payment_link_url);
        await db.run("UPDATE payments SET session_id=?,checkout_url=?,status='pending',updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='creating'",[s.payment_session_id,url,p.id]);
    } catch(error) {
        // A network failure can mean Xendit created a session but the response was lost.
        // Never create a second checkout automatically in that case.
        console.warn('[Xendit] Checkout requires review:', error.publicMessage === 'Invalid checkout URL.' ? 'checkout URL rejected' : 'session creation or verification failed');
        await db.run("UPDATE payments SET status='review',session_id=COALESCE(session_id,?),updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='creating'",[verifiedId,p.id]);
        throw error;
    }
    return publicPayment(await db.get('SELECT * FROM payments WHERE id=?',[p.id]));
}
export async function reconcile(db,p,client=xenditClient()) {
    if(!p?.session_id || !['pending','paid','review'].includes(p.status))return p;
    if(p.status==='review')return recoverSession(db,p,p.session_id,client);
    if(p.status==='paid')return p;
    const s=await client.get(p.session_id);
    const status=verifySession(p,s);
    await db.run("UPDATE payments SET status=?,updated_at=CURRENT_TIMESTAMP,paid_at=CASE WHEN ?='paid' THEN COALESCE(paid_at,CURRENT_TIMESTAMP) ELSE paid_at END WHERE id=? AND status='pending'",[status,status,p.id]);
    return db.get('SELECT * FROM payments WHERE id=?',[p.id]);
}
export async function refreshPayment(db,id,user,client=xenditClient()) {
    return publicPayment(await reconcile(db,await paymentFor(db,id,user),client));
}
// Recover only after fetching the session directly from the authenticated provider.
async function recoverSession(db,p,id,client) {
    if(typeof id!=='string'||!/^ps-[a-zA-Z0-9-]{8,100}$/.test(id))throw orderError(400,'Enter a valid Xendit payment session ID.');
    const s=await client.get(id);
    const status=verifySession(p,s);
    if(s.payment_session_id!==id)throw orderError(502,'Session mismatch.');
    const url=status==='pending'?checkoutUrl(s.payment_link_url):null;
    await db.run("UPDATE payments SET session_id=?,checkout_url=?,status=?,paid_at=CASE WHEN ?='paid' THEN COALESCE(paid_at,CURRENT_TIMESTAMP) ELSE NULL END,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status IN ('creating','review')",[id,url,status,status,p.id]);
    return db.get('SELECT * FROM payments WHERE id=?',[p.id]);
}
export async function recoverPayment(db,id,user,sessionId,client=xenditClient()) {
    if(user.role!=='owner')throw orderError(403,'Only the owner can reconcile a payment session.');
    const p=await paymentFor(db,id,user);
    if(!p || p.status!=='review')throw orderError(409,'Only payments requiring review can be recovered.');
    return publicPayment(await recoverSession(db,p,sessionId,client));
}
export async function handlePaymentWebhook(db,body,client=xenditClient()) {
    if(!['payment_session.completed','payment_session.expired','payment_session.canceled'].includes(body?.event))return;
    const id=body?.data?.payment_session_id??body?.data?.id;
    if(typeof id!=='string'||!/^ps-[a-zA-Z0-9-]{8,100}$/.test(id))throw orderError(400,'Invalid session notification.');
    const p=await db.get('SELECT * FROM payments WHERE session_id=?',[id]);
    if(p)await reconcile(db,p,client);
    else if(typeof body.data.reference_id==='string') {
        const candidate=await db.get("SELECT * FROM payments WHERE reference=? AND status IN ('creating','review')",[body.data.reference_id]);
        if(candidate)await recoverSession(db,candidate,id,client);
    }
}
