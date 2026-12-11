// QR generation uses the authenticated same-origin API; no third-party browser request.
function showClaimQr(card,order){
    card.querySelector('.qr-panel')?.remove();
    const area=el('section',undefined,'qr-panel');area.setAttribute('aria-label','QR claim stub');
    const title=el('h3','QR claim stub','section-title');const code=el('p',order.claim_code,'qr-code-text');
    const info=el('p','Scan with a phone. If it shows a claim number, enter it on the public tracking page.','muted');
    const status=el('p','Loading QR code…','notice');status.setAttribute('role','status');
    const img=el('img');img.alt='QR code for laundry claim '+order.claim_code;img.width=240;img.height=240;img.hidden=true;
    const url='/api/orders/'+order.id+'/qr';
    const download=el('a','Download QR PNG','secondary');download.href=url;download.download=order.claim_code+'.png';download.hidden=true;
    const close=orderButton('Close',()=>area.remove());const buttons=el('div',undefined,'order-actions');buttons.append(download,close);
    img.addEventListener('load',()=>{img.hidden=false;download.hidden=false;status.textContent='QR code ready.';});
    img.addEventListener('error',()=>{status.textContent='QR unavailable. You can still track using the claim number above. Close and reopen to retry.';status.classList.add('error');});
    area.append(title,code,info,status,img,buttons);card.prepend(area);img.src=url;area.scrollIntoView({block:'nearest'});close.focus({preventScroll:true});
}
function prefillClaimFromHash(input){const code=new URLSearchParams(location.hash.slice(1)).get('claim');if(code&&/^LT-[A-F0-9]{24}$/i.test(code))input.value=code.toUpperCase();}

// Manager tracking dialog: native modal keeps keyboard focus inside until closed.
async function copyClaimNumber(code,anchor){
    try{if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(code);return true;}}catch{/* Fall back for browsers with restricted clipboard access. */}
    const field=el('textarea');field.value=code;field.readOnly=true;field.className='claim-copy-fallback';
    const host=anchor.closest('dialog')||document.body;host.append(field);field.select();
    let copied=false;try{copied=document.execCommand('copy');}catch{/* Show a selectable code if copying is unavailable. */}finally{field.remove();if(anchor.isConnected)anchor.focus({preventScroll:true});}
    return copied;
}
function claimCopyButton(code,compact=false){
    const button=el('button',undefined,'secondary claim-copy');button.type='button';
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.8');svg.setAttribute('aria-hidden','true');
    const r=document.createElementNS(svg.namespaceURI,'rect');for(const [k,v] of Object.entries({x:8,y:8,width:12,height:12,rx:2}))r.setAttribute(k,v);const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d','M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2');svg.append(r,path);
    const label=el('span',compact?'Copy':'Copy stub number');button.append(svg,label);button.setAttribute('aria-label','Copy claim stub '+code);button.title='Copy claim stub';
    let timer;button.addEventListener('click',async()=>{button.disabled=true;const ok=await copyClaimNumber(code,button);button.disabled=false;if(!button.isConnected)return;clearTimeout(timer);label.textContent=ok?'Copied!':'Copy failed';button.setAttribute('aria-label',ok?'Claim stub copied':'Copy unavailable; select the claim number manually');timer=setTimeout(()=>{label.textContent=compact?'Copy':'Copy stub number';button.setAttribute('aria-label','Copy claim stub '+code);},2000);});return button;
}
function showTrackingDialog(card,order,payment,trigger){
    if(!card.isConnected)return;
    const existing=card.querySelector('.tracking-dialog');if(existing){if(existing.open)existing.close();existing.remove();}
    const dialog=el('dialog',undefined,'tracking-dialog');dialog.setAttribute('aria-labelledby','tracking-dialog-title');
    const header=el('div',undefined,'tracking-dialog-header');const title=el('h3','Tracking stub & QR code','section-title');title.id='tracking-dialog-title';
    const close=orderButton('×',()=>dialog.close(),'secondary tracking-close');close.setAttribute('aria-label','Close tracking details');header.append(title,close);
    const body=el('div',undefined,'tracking-dialog-body');const grid=el('div',undefined,'tracking-dialog-grid');
    const qr=el('div',undefined,'tracking-qr');const img=el('img');img.width=240;img.height=240;img.alt='QR code for claim '+order.claim_code;img.hidden=true;
    const status=el('p','Loading QR code…','muted');status.setAttribute('role','status');const url='/api/orders/'+order.id+'/qr';
    const download=el('a','Download QR PNG','secondary');download.href=url;download.download=order.claim_code+'.png';download.hidden=true;
    const retry=orderButton('Retry QR',load);retry.hidden=true;
    function load(){img.hidden=true;download.hidden=true;retry.hidden=true;status.textContent='Loading QR code…';img.removeAttribute('src');img.src=url;}
    img.addEventListener('load',()=>{img.hidden=false;download.hidden=false;status.textContent='QR code ready.';});
    img.addEventListener('error',()=>{img.hidden=true;download.hidden=true;retry.hidden=false;status.textContent='QR unavailable. You can still use the claim number.';});
    qr.append(img,status,retry,download);
    const codeArea=el('div',undefined,'tracking-code-area');const code=el('input');code.type='text';code.readOnly=true;code.id='tracking-claim-code';code.value=order.claim_code;code.addEventListener('focus',()=>code.select());
    const label=el('label','Claim-stub number');label.htmlFor=code.id;
    codeArea.append(label,code,claimCopyButton(order.claim_code),el('p','Scan with your phone camera and open the link to see the latest laundry status. No sign-in required.','muted'));const live=el('a','Open live tracking','secondary tracking-open-link');live.href='/track.html#claim='+encodeURIComponent(order.claim_code);live.target='_blank';live.rel='noopener noreferrer';codeArea.append(live);grid.append(qr,codeArea);
    const detailTitle=el('h4','Order details','section-title');const details=el('dl',undefined,'tracking-details');
    for(const [key,value] of [['Customer',order.customer_name],['Service',order.service_name],['Weight',order.weight_units/10+' kg'],['Total',peso(order.total)],['Laundry status',order.status],['Payment',paymentLabel(payment?.status)]]){const row=el('div');row.append(el('dt',key),el('dd',value));details.append(row);}
    body.append(grid,detailTitle,details);const footer=el('div',undefined,'tracking-dialog-footer');footer.append(orderButton('Close',()=>dialog.close()));dialog.append(header,body,footer);card.append(dialog);
    dialog.addEventListener('close',()=>{dialog.remove();if(trigger?.isConnected)trigger.focus({preventScroll:true});},{once:true});
    dialog.addEventListener('click',e=>{if(e.target!==dialog)return;const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();});
    dialog.showModal();close.focus();load();
}
