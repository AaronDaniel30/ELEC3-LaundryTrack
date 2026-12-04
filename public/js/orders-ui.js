/* Loaded after home.js; functions share the existing classic-script scope. */
const peso = cents => new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP'}).format(cents/100);
const statusNames = ['received','washing','ready','claimed'];
function orderButton(text,fn,cls='secondary'){const b=el('button',text,cls);b.type='button';b.addEventListener('click',fn);return b;}
function orderField(label,input){const l=el('label',label);l.append(input);return l;}
function orderSelect(items){const s=el('select');for(const [id,name] of items){const o=el('option',name);o.value=id;s.append(o);}return s;}
function showOrderError(error,version){if(version!==viewVersion)return;if(error.status===401)showGuest('Your session expired. Please sign in.',true);else notice('workspaceNotice',error.message,true);}
async function renderOrders(content,version){
    const card=panel(user.role==='customer'?'My laundry orders':'Laundry orders','Amounts are calculated by the server. Status progresses from received to claimed.');content.append(card);
    const loading=el('p','Loading orders…','empty');card.append(loading);
    try{
        const manager=user.role!=='customer';
        const [data,rateData,customersData,paymentData]=await Promise.all([api('/api/orders'),manager?api('/api/services'):null,manager?api('/api/users/customers'):null,api('/api/payments')]);
        const latestPayments=new Map();for(const p of paymentData.payments){if(!latestPayments.has(p.order_id))latestPayments.set(p.order_id,p);}
        if(version!==viewVersion)return;loading.remove();
        let editing=null;
        if(manager){
            const form=el('form',undefined,'form-stack order-form');
            const heading=el('h3','New laundry order','section-title');
            const customer=orderSelect([['','Select customer'],...customersData.customers.map(c=>[c.id,c.full_name+' · '+c.email])]);customer.required=true;
            const service=orderSelect(rateData.services.map(s=>[s.id,s.name+' — '+peso(s.rate)+'/kg']));
            const weight=el('input');weight.type='number';weight.min='0.1';weight.max='1000';weight.step='0.1';weight.required=true;weight.placeholder='5.0';
            const estimate=el('strong',peso(0),'order-estimate');
            function preview(){const r=rateData.services.find(s=>s.id===service.value);estimate.textContent=peso(Math.round(Math.round(Number(weight.value)*10)*(r?.rate||0)/10));}
            weight.addEventListener('input',preview);service.addEventListener('change',preview);
            const submit=el('button','Create order','primary');submit.type='submit';
            function reset(){editing=null;heading.textContent='New laundry order';submit.textContent='Create order';form.reset();preview();}
            const cancel=orderButton('Clear / cancel edit',reset);
            form.append(heading,orderField('Customer',customer),orderField('Service type',service),orderField('Laundry weight (kg)',weight),el('p','Estimated total','muted'),estimate,submit,cancel);card.append(form);
            form.addEventListener('submit',async e=>{e.preventDefault();submit.disabled=true;try{await api(editing?'/api/orders/'+editing:'/api/orders',editing?'PUT':'POST',{customerId:Number(customer.value),serviceId:service.value,weight:Number(weight.value)});if(version===viewVersion){renderPage('orders');notice('workspaceNotice','Order saved successfully.');}}catch(error){showOrderError(error,version);}finally{submit.disabled=false;}});
            editing= null;
            card.startEdit=o=>{editing=o.id;heading.textContent='Edit '+o.claim_code;submit.textContent='Save changes';customer.value=String(o.customer_id);service.value=o.service_id;weight.value=String(o.weight_units/10);preview();customer.focus();};
        }
        const toolbar=el('div',undefined,'toolbar mt-4');const search=el('input');search.type='search';search.placeholder='Search claim stub or service';search.setAttribute('aria-label','Search orders');const filter=orderSelect([['','All statuses'],...statusNames.map(s=>[s,s])]);filter.setAttribute('aria-label','Filter status');toolbar.append(search,filter);card.append(toolbar);
        const wrap=el('div',undefined,'table-wrap');const table=el('table');const thead=el('thead');const head=el('tr');for(const label of ['Claim stub','Customer','Service','Weight','Total','Status','Payment','Actions']){const th=el('th',label);th.scope='col';head.append(th);}thead.append(head);const tbody=el('tbody');table.append(thead,tbody);wrap.append(table);card.append(wrap);
        function draw(){tbody.replaceChildren();const q=search.value.trim().toLowerCase();const rows=data.orders.filter(o=>(!filter.value||o.status===filter.value)&&[o.claim_code,o.service_name,o.customer_name].some(v=>String(v).toLowerCase().includes(q)));for(const o of rows){const p=latestPayments.get(o.id);const tr=el('tr');for(const value of [o.claim_code,o.customer_name,o.service_name,o.weight_units/10+' kg',peso(o.total),o.status,paymentLabel(p?.status)])tr.append(el('td',value));{const td=el('td');const group=el('div',undefined,'order-actions');group.append(orderButton('QR stub',()=>showClaimQr(card,o)));paymentControls(group,o,p,version);if(manager){const next=statusNames[statusNames.indexOf(o.status)+1];async function change(button,method,path,body){button.disabled=true;try{await api(path,method,body);if(version===viewVersion){renderPage('orders');notice('workspaceNotice','Order updated.');}}catch(error){showOrderError(error,version);}finally{button.disabled=false;}}
            if(next){const b=orderButton('Mark '+next,()=>change(b,'PATCH','/api/orders/'+o.id+'/status',{status:next}));group.append(b);}if(o.status==='received' && !p){group.append(orderButton('Edit',()=>card.startEdit(o)));if(!p){const d=orderButton('Delete',()=>{if(confirm('Delete this received order?'))change(d,'DELETE','/api/orders/'+o.id);});group.append(d);}}}td.append(group);tr.append(td);}tbody.append(tr);}if(!rows.length){const tr=el('tr');const td=el('td','No matching orders.','empty');td.colSpan=8;tr.append(td);tbody.append(tr);}}
        search.addEventListener('input',draw);filter.addEventListener('change',draw);draw();
    }catch(error){loading.textContent=error.message;showOrderError(error,version);}
}
async function renderRates(content,version){const card=panel('Service rates','Changes apply to newly created or edited received orders. Existing order totals are stored separately.');content.append(card);try{const {services}=await api('/api/services');if(version!==viewVersion)return;for(const s of services){const f=el('form',undefined,'form-stack rate-form');const input=el('input');input.type='number';input.min='1';input.max='10000';input.step='0.01';input.required=true;input.value=String(s.rate/100);const b=el('button','Save rate','primary');b.type='submit';f.append(orderField(s.name+' (PHP/kg)',input),b);f.addEventListener('submit',async e=>{e.preventDefault();b.disabled=true;try{await api('/api/services/'+s.id,'PUT',{rate:Math.round(Number(input.value)*100)});if(version===viewVersion)notice('workspaceNotice','Rate saved.');}catch(error){showOrderError(error,version);}finally{b.disabled=false;}});card.append(f);}}catch(error){showOrderError(error,version);}}
function makeTracking(container){const form=el('form',undefined,'form-stack');const input=el('input');input.required=true;input.placeholder='LT-…';input.maxLength=27;prefillClaimFromHash(input);const b=el('button','Track laundry','primary');b.type='submit';const output=el('p',undefined,'notice');output.hidden=true;output.setAttribute('role','status');form.append(orderField('Claim-stub number',input),b,output);container.append(form);form.addEventListener('submit',async e=>{e.preventDefault();b.disabled=true;output.hidden=false;output.textContent='Looking up order…';output.classList.remove('error');try{const {order}=await api('/api/orders/track/'+encodeURIComponent(input.value.trim()));output.textContent=order.claim_code+' · Status: '+order.status.toUpperCase();}catch(error){output.textContent=error.message;output.classList.add('error');}finally{b.disabled=false;}});}
function renderTracking(content){const card=panel('Track your laundry','Enter the claim-stub number supplied by the laundry shop.');makeTracking(card);content.append(card);}
function loadOrderMetrics(metrics,version){for(const status of statusNames){const m=metric(status[0].toUpperCase()+status.slice(1),'…');m.dataset.orderStatus=status;metrics.append(m);}api('/api/orders').then(({orders})=>{if(version!==viewVersion)return;for(const m of metrics.querySelectorAll('[data-order-status]'))m.querySelector('strong').textContent=String(orders.filter(o=>o.status===m.dataset.orderStatus).length);}).catch(error=>{if(version!==viewVersion)return;for(const m of metrics.querySelectorAll('[data-order-status]'))m.querySelector('strong').textContent='—';showOrderError(error,version);});}
makeTracking(document.querySelector('.tracking-note'));
