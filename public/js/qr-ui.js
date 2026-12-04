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
