import { randomUUID, timingSafeEqual } from 'node:crypto';
import { getOrder, orderError } from './orders.js';

function returnUrl(orderId,reference,base=process.env.PUBLIC_BASE_URL||'https://laundrytrack-elec3.onrender.com') {
    let origin;try{origin=new URL(base);}catch{throw orderError(503,'Invalid public payment return URL.');}
    if(origin.protocol!=='https:'||origin.username||origin.password||origin.port||origin.pathname!=='/'||origin.search||origin.hash)throw orderError(503,'Invalid public payment return URL.');
    const url=new URL('/payment-return.html',origin);
    url.searchParams.set('order',String(orderId));url.searchParams.set('ref',reference);
    return url.href;
}
export function xenditClient({key=process.env.XENDIT_SECRET_KEY, fetcher=fetch, publicBaseUrl=process.env.PUBLIC_BASE_URL||'https://laundrytrack-elec3.onrender.com'}={}) {
    async function request(path, body) {
        if (!key?.startsWith('xnd_development_')) throw orderError(503,'Xendit test key is not configured.');
        let response, data;
        try {
            response=await fetcher('https://api.xendit.co'+path,{method:body?'POST':'GET',headers:{Authorization:'Basic '+Buffer.from(key+':').toString('base64'),'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(8000),redirect:'error'});
            data=await response.json();
        } catch { console.warn('[Xendit] Network, timeout or invalid JSON response'); throw orderError(502,'Cannot reach Xendit.'); }
        if (!response.ok) { const code=typeof data?.error_code==='string'&&/^[A-Z0-9_]{1,80}$/.test(data.error_code)?data.error_code:'UNKNOWN'; console.warn('[Xendit] Provider HTTP status:',response.status,code); throw orderError(502,'Xendit rejected the request.'); }
        return data;
    }
    return {
        ensureConfigured(){if(!key?.startsWith('xnd_development_'))throw orderError(503,'Xendit test key is not configured.');returnUrl(1,'check',publicBaseUrl);},
        create: (reference, cents, orderId)=>request('/sessions',{reference_id:reference,session_type:'PAY',mode:'PAYMENT_LINK',amount:cents/100,currency:'PHP',country:'PH',capture_method:'AUTOMATIC',allow_save_payment_method:'DISABLED',allowed_payment_channels:['GCASH'],description:'LaundryTrack Test Payment',...(orderId?{success_return_url:returnUrl(orderId,reference,publicBaseUrl),cancel_return_url:returnUrl(orderId,reference,publicBaseUrl)}:{})}),
        get: id=>request('/sessions/'+encodeURIComponent(id))
    };
}
const validSessionId=id=>typeof id==='string'&&/^ps-[a-zA-Z0-9-]{8,100}$/.test(id);
export function verifySession(p,s) {
    const checks={id:validSessionId(s?.payment_session_id)&&(!p.session_id||p.session_id===s.payment_session_id),reference:s?.reference_id===p.reference,currency:s?.currency==='PHP',type:s?.session_type==='PAY',mode:s?.mode==='PAYMENT_LINK',amount:Number.isFinite(s?.amount)&&Math.abs(s.amount*100-p.amount)<=1e-6};
    const failed=Object.keys(checks).filter(k=>!checks[k]);
    if(failed.length){console.warn('[Xendit] Session validation fields:',failed.join(','));throw orderError(502,'Payment details could not be verified.');}
    const status=({ACTIVE:'pending',COMPLETED:'paid',EXPIRED:'expired',CANCELED:'failed'})[s.status];
    if(!['pending','paid','expired','failed'].includes(status)){console.warn('[Xendit] Unrecognized session status');throw orderError(502,'Unknown payment status.');}
    return status;
}
export function checkoutUrl(value) {
    try { const url=new URL(value); if(url.protocol==='https:' && !url.username && !url.password && !url.port && ['checkout-staging.xendit.co','checkout.xendit.co','xen.to','dev.xen.to'].includes(url.hostname)) return url.href; } catch { /* invalid URL */ }
    console.warn('[Xendit] Invalid or unapproved checkout URL');throw orderError(502,'Invalid checkout URL.');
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
    if(['review','creating'].includes(existing?.status) && existing.session_id){
        const recovered=await reconcile(db,existing,client);
        if(['pending','paid'].includes(recovered.status))return publicPayment(recovered);
        if(!['expired','failed'].includes(recovered.status))throw orderError(409,'Payment verification is still pending.');
        existing.status=recovered.status;
    }
    if(existing?.status==='pending'){
        const current=await reconcile(db,existing,client);
        if(current.status==='pending' || current.status==='paid')return publicPayment(current);
        if(!['expired','failed'].includes(current.status))throw orderError(409,'Payment requires review.');
    }
    if(existing?.status==='paid')throw orderError(409,'Payment already exists.');
    if(existing&&['creating','review'].includes(existing.status))throw orderError(409,'Previous checkout is not yet verified. Do not pay again.');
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
        let s=await client.create(reference,p.amount,id);
        // Persist a candidate only when the provider echoes our unique reference. A later
        // authenticated GET must still verify every field before checkout or paid status.
        if(validSessionId(s?.payment_session_id)&&s.reference_id===reference){
            verifiedId=s.payment_session_id;
            await db.run("UPDATE payments SET session_id=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='creating' AND session_id IS NULL",[verifiedId,p.id]);
        }
        let status,url;
        try {status=verifySession(p,s);url=status==='pending'?checkoutUrl(s.payment_link_url):null;}
        catch(error){
            const candidate=verifiedId||s?.payment_session_id;
            if(!validSessionId(candidate))throw error;
            s=await client.get(candidate);
            status=verifySession({...p,session_id:candidate},s);
            verifiedId=candidate;
            url=status==='pending'?checkoutUrl(s.payment_link_url):null;
        }
        await db.run("UPDATE payments SET session_id=?,checkout_url=?,status=?,paid_at=CASE WHEN ?='paid' THEN CURRENT_TIMESTAMP ELSE NULL END,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='creating'",[s.payment_session_id,url,status,status,p.id]);
    } catch(error) {
        console.warn('[Xendit] Checkout not confirmed; preserving payment reservation:',error.publicMessage||'provider response unavailable');
        await db.run("UPDATE payments SET status='review',session_id=COALESCE(session_id,?),updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='creating'",[verifiedId,p.id]);
        // If a verified webhook already completed the session, return the saved result.
        const saved=await db.get('SELECT * FROM payments WHERE id=?',[p.id]);
        if(saved&&['paid','pending'].includes(saved.status))return publicPayment(saved);
        throw error;
    }
    return publicPayment(await db.get('SELECT * FROM payments WHERE id=?',[p.id]));
}
export async function reconcile(db,p,client=xenditClient()) {
    if(!p?.session_id || !['pending','paid','review','creating'].includes(p.status))return p;
    if(['review','creating'].includes(p.status))return recoverSession(db,p,p.session_id,client);
    if(p.status==='paid')return p;
    const s=await client.get(p.session_id);
    const status=verifySession(p,s);
    const url=status==='pending'?checkoutUrl(s.payment_link_url||p.checkout_url):null;
    await db.run("UPDATE payments SET status=?,checkout_url=?,updated_at=CURRENT_TIMESTAMP,paid_at=CASE WHEN ?='paid' THEN COALESCE(paid_at,CURRENT_TIMESTAMP) ELSE paid_at END WHERE id=? AND status='pending'",[status,url,status,p.id]);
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
