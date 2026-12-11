(() => {
    'use strict';
    const stages = [
        ['received','Received','Your laundry has been accepted by the shop.'],
        ['washing','Washing','Your laundry is being processed.'],
        ['ready','Ready for pickup','Your laundry is ready to be collected.'],
        ['claimed','Claimed','Your laundry has already been collected.']
    ];
    const codePattern = /^LT-[A-F0-9]{24}$/;
    const node = (tag, text, cls) => {const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
    const button=(text,cls)=>{const b=node('button',text,cls);b.type='button';return b;};
    function claimFromHash(){return new URLSearchParams(location.hash.slice(1)).get('claim');}
    function displayDate(value){
        if(typeof value!=='string')return 'Unavailable';
        const normalized=/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d+)?$/.test(value)?value.replace(' ','T')+'Z':value;
        const date=new Date(normalized);return Number.isNaN(date.getTime())?'Unavailable':new Intl.DateTimeFormat('en-PH',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Manila'}).format(date);
    }
    function renderResult(output,order,refresh){
        const active=stages.findIndex(s=>s[0]===order.status);if(active<0||!codePattern.test(order.claim_code))throw Error('Unexpected tracking response. Try again.');
        const [status,title,description]=stages[active];
        const card=node('article',undefined,'lt-status-card');card.dataset.status=status;
        const headline=node('div',undefined,'lt-status-head');const mark=node('span',['01','02','✓','✓'][active],'lt-status-mark');mark.setAttribute('aria-hidden','true');const text=node('div');text.append(node('p','CURRENT STATUS','lt-status-kicker'),node('h2',title),node('p',description,'lt-status-description'));headline.append(mark,text);
        const progress=node('div',undefined,'lt-status-progress');const top=node('div',undefined,'lt-status-progress-label');top.append(node('strong','Order progress'),node('span',`Step ${active+1} of ${stages.length}`));
        const bar=node('progress');bar.max=stages.length;bar.value=active+1;bar.setAttribute('aria-label','Laundry progress');progress.append(top,bar);
        const steps=node('ol',undefined,'lt-status-steps');stages.forEach(([key,name,desc],i)=>{const li=node('li');li.dataset.state=i<active?'complete':i===active?'current':'pending';if(i===active)li.setAttribute('aria-current','step');const dot=node('span',i<active?'✓':String(i+1),'lt-status-dot');dot.setAttribute('aria-hidden','true');const body=node('div');body.append(node('strong',name),node('small',i<active?'Completed':i===active?'Current status':'Pending'));li.append(dot,body);steps.append(li);});
        const claim=node('div',undefined,'lt-status-claim');const code=node('code',order.claim_code);const copy=button('Copy','secondary');copy.setAttribute('aria-label','Copy tracking stub number');copy.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(order.claim_code);copy.textContent='Copied!';}catch{const selection=window.getSelection();const range=document.createRange();range.selectNodeContents(code);selection.removeAllRanges();selection.addRange(range);copy.textContent='Select & copy';}});claim.append(code,copy);
        const meta=node('dl',undefined,'lt-status-meta');for(const [label,value] of [['Order received',displayDate(order.created_at)],['Last order update',displayDate(order.updated_at)]]){const item=node('div');item.append(node('dt',label),node('dd',value));meta.append(item);}
        const foot=node('div',undefined,'lt-status-footer');const refreshButton=button('Refresh status','secondary');refreshButton.addEventListener('click',refresh);foot.append(node('small','Times shown in Philippine time.'),refreshButton);
        card.append(headline,progress,steps,node('p','TRACKING STUB','lt-status-kicker'),claim,meta,foot);output.replaceChildren(card);
    }
    function mount(container,{initial=null,auto=false}={}){
        if(!container)return;
        const form=node('form',undefined,'lt-track-form');form.noValidate=true;
        const label=node('label','Claim-stub number');const input=node('input');input.type='text';input.required=true;input.placeholder='LT-…';input.autocomplete='off';input.autocapitalize='characters';input.spellcheck=false;input.maxLength=27;label.append(input);
        const submit=node('button','Track laundry','primary');submit.type='submit';const output=node('div',undefined,'lt-track-output');const announcement=node('p',undefined,'lt-track-announcement');announcement.setAttribute('role','status');announcement.setAttribute('aria-live','polite');form.append(label,submit);container.append(form,announcement,output);
        let sequence=0,controller;
        async function lookup(code){
            const current=++sequence;controller?.abort();controller=new AbortController();const signal=controller.signal;
            code=String(code??'').trim().toUpperCase();input.value=code;output.replaceChildren();announcement.textContent='';announcement.classList.remove('lt-track-error');submit.disabled=false;
            if(!codePattern.test(code)){announcement.textContent='Enter a valid claim-stub number (LT- followed by 24 hexadecimal characters).';announcement.classList.add('lt-track-error');return;}
            submit.disabled=true;announcement.textContent='Checking latest laundry status…';let timeout=setTimeout(()=>controller.abort(),20000);
            try{
                const response=await fetch('/api/orders/track/'+encodeURIComponent(code),{method:'GET',credentials:'omit',cache:'no-store',headers:{Accept:'application/json'},signal});
                if(current!==sequence)return;
                if(response.status===404)throw Error('Order not found. Check your tracking stub or contact the laundry shop.');
                if(!response.ok)throw Error('Unable to check your order right now. Please try again.');
                const data=await response.json();if(current!==sequence)return;
                if(data?.order?.claim_code!==code)throw Error('Unexpected tracking response. Try again.');
                renderResult(output,data.order,()=>lookup(code));announcement.textContent='';
            }catch(error){if(current!==sequence)return;output.replaceChildren();announcement.textContent=signal.aborted||error instanceof TypeError?'Unable to reach the server. Check your internet connection and try again.':error.message;announcement.classList.add('lt-track-error');}
            finally{clearTimeout(timeout);if(current===sequence)submit.disabled=false;}
        }
        form.addEventListener('submit',e=>{e.preventDefault();lookup(input.value);});
        if(initial!==null){input.value=initial;if(auto)lookup(initial);}
        return lookup;
    }
    window.LaundryTracking={mount};
    // Preserve legacy QR links pointing to /#claim=... as well as the dedicated page.
    if(location.pathname==='/'||location.pathname==='/index.html'){
        const claim=claimFromHash();if(claim!==null){location.replace('/track.html#claim='+encodeURIComponent(claim));return;}
        addEventListener('hashchange',()=>{const next=claimFromHash();if(next!==null)location.replace('/track.html#claim='+encodeURIComponent(next));});
    }
    const standalone=document.getElementById('standaloneTracking');
    if(standalone){
        const theme=document.getElementById('trackTheme');let saved;try{saved=localStorage.getItem('laundrytrack-theme');}catch{}
        const setTheme=dark=>{document.documentElement.classList.toggle('dark',dark);theme.textContent=dark?'Light mode':'Dark mode';theme.setAttribute('aria-pressed',String(dark));try{localStorage.setItem('laundrytrack-theme',dark?'dark':'light');}catch{}};
        setTheme(saved?saved==='dark':matchMedia('(prefers-color-scheme: dark)').matches);theme.addEventListener('click',()=>setTheme(!document.documentElement.classList.contains('dark')));
        const lookup=mount(standalone,{initial:claimFromHash(),auto:true});
        addEventListener('hashchange',()=>lookup(claimFromHash()||''));
    }
})();
