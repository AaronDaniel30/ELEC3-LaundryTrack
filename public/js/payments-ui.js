/* Payment status is always obtained from the server, never from browser redirects. */
const paymentLabel = status => ({creating:'Creating checkout',pending:'Pending',review:'Verification pending',paid:'Paid',expired:'Expired',failed:'Failed / canceled'}[status] || 'Unpaid');
async function paymentAction(id, action, version, button, data={}) {
    button.disabled=true;
    try {
        const {payment}=await api('/api/payments/orders/'+id+'/'+action,'POST',data);
        if(version!==viewVersion)return;
        if(action==='checkout' && user?.role==='customer' && payment?.status==='pending' && payment.checkout_url){
            // Same-tab hosted checkout avoids popup blockers. Provider returns to verification page.
            window.location.assign(payment.checkout_url);
            return;
        }
        renderPage(currentPage);
        notice('workspaceNotice','Payment status: '+paymentLabel(payment?.status));
    } catch(error){
        if(version!==viewVersion)return;
        if(action==='checkout' && error.status!==401){renderPage(currentPage);notice('workspaceNotice','Checkout could not be confirmed. Use Retry checkout or Check payment status. Do not pay again if you already completed payment.',true);}
        else showOrderError(error,version);
    }
    finally{button.disabled=false;}
}
function paymentControls(group,o,p,version){
    if(user.role==='customer' && o.status!=='claimed' && (!p||['failed','expired'].includes(p.status))){
        const b=orderButton('Pay with GCash',()=>paymentAction(o.id,'checkout',version,b),'primary');group.append(b);
    }
    if(p?.status==='pending'){
        if(user.role==='customer'){
            const b=orderButton('Open checkout',()=>paymentAction(o.id,'checkout',version,b));group.append(b);
        }
        const b=orderButton('Refresh payment',()=>paymentAction(o.id,'refresh',version,b));group.append(b);
    }
    if(p?.status==='review'){
        if(user.role==='customer'&&o.status!=='claimed'){const retry=orderButton('Retry checkout',()=>paymentAction(o.id,'checkout',version,retry),'primary');group.append(retry);}
        const refresh=orderButton('Check payment status',()=>paymentAction(o.id,'refresh',version,refresh));group.append(refresh);
        if(user.role==='owner'){
            const recover=orderButton('Recover payment',()=>{const sessionId=window.prompt('Paste the matching Xendit payment session ID (ps-...). Check the payment reference in Xendit first.');if(sessionId?.trim())paymentAction(o.id,'recover',version,recover,{sessionId:sessionId.trim()});});group.append(recover);
        }else group.append(el('small','A previous attempt could not be confirmed. Do not pay twice.','muted'));
    }
    if(p?.status==='creating'){const b=orderButton('Check payment status',()=>paymentAction(o.id,'refresh',version,b));group.append(b);}
}
async function renderPayments(content,version){
    const card=panel(user.role==='customer'?'My payments':'Payment history','GCash through Xendit TEST MODE only. No real money is collected. After checkout, LaundryTrack automatically verifies your payment. You can also check its status here.');content.append(card);
    const loading=el('p','Loading payments…','empty');card.append(loading);
    try{
        const [{orders},{payments}]=await Promise.all([api('/api/orders'),api('/api/payments')]);
        if(version!==viewVersion)return;loading.remove();
        const latest=new Map();for(const p of payments){if(!latest.has(p.order_id))latest.set(p.order_id,p);}
        const wrap=el('div',undefined,'table-wrap mt-4'), table=el('table'), head=el('thead'), tr=el('tr');
        for(const label of ['Claim stub','Customer','Amount','Payment status','Actions']){const th=el('th',label);th.scope='col';tr.append(th);}head.append(tr);table.append(head);
        const body=el('tbody');for(const o of orders){const p=latest.get(o.id);const row=el('tr');for(const v of [o.claim_code,o.customer_name,peso(o.total),paymentLabel(p?.status)])row.append(el('td',v));const td=el('td'),group=el('div',undefined,'order-actions');paymentControls(group,o,p,version);td.append(group);row.append(td);body.append(row);}
        if(!orders.length){const row=el('tr'),td=el('td','No orders yet.','empty');td.colSpan=5;row.append(td);body.append(row);}table.append(body);wrap.append(table);card.append(wrap);
        const history=panel('Payment attempts','Stored transaction references and confirmed payment timestamps.');content.append(history);
        const historyWrap=el('div',undefined,'table-wrap mt-4'), ht=el('table'), hh=el('thead'), hr=el('tr');for(const label of ['Claim stub','Reference','Amount','Status','Recorded at (UTC)']){const th=el('th',label);th.scope='col';hr.append(th);}hh.append(hr);ht.append(hh);const hb=el('tbody');for(const p of payments){const row=el('tr');for(const v of [p.claim_code,p.reference,peso(p.amount),paymentLabel(p.status),p.paid_at||p.created_at])row.append(el('td',v));hb.append(row);}if(!payments.length){const row=el('tr'),td=el('td','No payment attempts yet.','empty');td.colSpan=5;row.append(td);hb.append(row);}ht.append(hb);historyWrap.append(ht);history.append(historyWrap);
    }catch(error){loading.textContent=error.message;showOrderError(error,version);}
}
