/* Loaded after home.js; functions share the existing classic-script scope. */
const peso = cents => new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP'}).format(cents/100);
const statusNames = ['received','washing','ready','claimed'];
function orderButton(text,fn,cls='secondary'){const b=el('button',text,cls);b.type='button';b.addEventListener('click',fn);return b;}
function orderField(label,input){const l=el('label',label);l.append(input);return l;}
function orderSelect(items){const s=el('select');for(const [id,name] of items){const o=el('option',name);o.value=id;s.append(o);}return s;}
function showOrderError(error,version){if(version!==viewVersion)return;if(error.status===401)showGuest('Your session expired. Please sign in.',true);else notice('workspaceNotice',error.message,true);}
// The order intake form and order history are separate panels for managers.
let managerOrderTab = 'create';
async function renderOrders(content,version){
    const manager=user.role==='owner'||user.role==='staff';
    const card=panel(manager?'Manage laundry orders':'My laundry orders',manager?'Create orders, manage their progress and view tracking details.':'Amounts are calculated by the server. Status progresses from received to claimed.');
    card.classList.add(manager?'orders-manager':'orders-customer');
    content.append(card);
    const loading=el('p','Loading orders…','empty');card.append(loading);
    try{
        const [data,rateData,customersData,paymentData]=await Promise.all([api('/api/orders'),manager?api('/api/services'):null,manager?api('/api/users/customers'):null,api('/api/payments')]);
        if(version!==viewVersion)return;
        const latestPayments=new Map();for(const p of paymentData.payments){if(!latestPayments.has(p.order_id))latestPayments.set(p.order_id,p);}
        loading.remove();
        const list=el('section',undefined,'orders-list');
        let editing=null, saving=false;
        if(manager){
            const tabs=el('div',undefined,'order-tabs');tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','Laundry order views');
            const create=el('section',undefined,'order-create');create.id='orders-create-panel';list.id='orders-list-panel';
            const tabItems=[['create','Create order',create],['list','Laundry orders',list]];
            const tabButtons=tabItems.map(([key,label,section])=>{
                const button=orderButton(label,()=>selectTab(key),'order-tab');button.id='orders-tab-'+key;button.setAttribute('role','tab');button.setAttribute('aria-controls',section.id);
                section.setAttribute('role','tabpanel');section.setAttribute('aria-labelledby',button.id);section.tabIndex=0;tabs.append(button);return button;
            });
            function selectTab(key,focus=false){
                managerOrderTab=key;
                tabItems.forEach(([id,,section],i)=>{const active=id===key;section.hidden=!active;tabButtons[i].setAttribute('aria-selected',String(active));tabButtons[i].tabIndex=active?0:-1;if(active&&focus)tabButtons[i].focus();});
            }
            tabs.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();selectTab(e.key==='Home'?'create':e.key==='End'?'list':managerOrderTab==='create'?'list':'create',true);});
            card.append(tabs,create,list);
            const form=el('form',undefined,'form-stack order-form order-intake');
            const heading=el('h3','New laundry order','section-title');
            const intro=el('p','Select a customer, choose a service, and enter the measured weight.','muted');
            const fields=el('div',undefined,'order-input-grid');
            const customer=orderSelect([['','Select customer'],...customersData.customers.map(c=>[c.id,c.full_name+' · '+c.email])]);customer.required=true;customer.id='order-customer';
            const service=orderSelect(rateData.services.map(s=>[s.id,s.name+' — '+peso(s.rate)+'/kg']));service.required=true;service.id='order-service';
            const weight=el('input');weight.id='order-weight';weight.type='number';weight.min='0.1';weight.max='1000';weight.step='0.1';weight.required=true;weight.placeholder='e.g. 5.0';weight.inputMode='decimal';
            const estimate=el('strong',peso(0),'order-estimate');estimate.setAttribute('aria-live','polite');
            const rateText=el('p','Choose a service and enter weight.','muted');
            const estimateBox=el('div',undefined,'order-estimate-box');estimateBox.append(el('p','Estimated total','muted'),estimate,rateText,el('p','Final price is validated by the server.','muted'));
            function preview(){const r=rateData.services.find(s=>s.id===service.value);const w=Number(weight.value);const valid=weight.value!==''&&Number.isFinite(w)&&weight.validity.valid;estimate.textContent=peso(valid?Math.round(Math.round(w*10)*(r?.rate||0)/10):0);rateText.textContent=r?peso(r.rate)+' per kg'+(valid?' × '+w+' kg':''):'Select a service';}
            weight.addEventListener('input',preview);service.addEventListener('change',preview);
            const submit=el('button','Create order','primary');submit.type='submit';
            const cancel=orderButton('Clear form',()=>{if(saving)return;const wasEditing=editing!==null;reset();if(wasEditing)selectTab('list',true);});
            function reset(){editing=null;heading.textContent='New laundry order';submit.textContent='Create order';cancel.textContent='Clear form';form.reset();preview();}
            const customerField=orderField('Customer',customer);customerField.classList.add('order-customer-field');
            const weightField=orderField('Laundry weight (kg)',weight);weightField.append(el('small','0.1–1,000 kg, in 0.1 kg increments.'));
            fields.append(customerField,orderField('Service type',service),weightField);
            const actions=el('div',undefined,'order-form-actions');actions.append(cancel,submit);
            form.append(heading,intro,fields,estimateBox,actions);create.append(form);preview();
            form.addEventListener('submit',async e=>{
                e.preventDefault();if(saving)return;saving=true;submit.disabled=true;cancel.disabled=true;
                const body={customerId:Number(customer.value),serviceId:service.value,weight:Number(weight.value)};const id=editing;
                for(const field of [customer,service,weight])field.disabled=true;
                try{await api(id?'/api/orders/'+id:'/api/orders',id?'PUT':'POST',body);if(version===viewVersion){managerOrderTab='list';renderPage('orders');notice('workspaceNotice','Order saved successfully.');}}
                catch(error){showOrderError(error,version);}
                finally{saving=false;submit.disabled=false;cancel.disabled=false;for(const field of [customer,service,weight])field.disabled=false;}
            });
            card.startEdit=o=>{if(saving)return;editing=o.id;heading.textContent='Edit laundry order';submit.textContent='Save changes';cancel.textContent='Cancel edit';customer.value=String(o.customer_id);service.value=o.service_id;weight.value=String(o.weight_units/10);preview();selectTab('create');customer.focus();};
            selectTab(managerOrderTab);
        }else{
            const tabs=el('div',undefined,'order-tabs');tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','Customer order views');
            const tracking=el('section',undefined,'customer-track-panel');list.id='customer-orders-panel';tracking.id='customer-tracking-panel';
            tracking.append(el('h3','Track laundry','section-title'),el('p','Enter a claim-stub number to check its current laundry status.','muted'));makeTracking(tracking);
            const items=[['list','My orders',list],['track','Track laundry',tracking]];let activeKey='list';
            const buttons=items.map(([key,label,section])=>{const b=orderButton(label,()=>select(key),'order-tab');b.id='customer-orders-tab-'+key;b.setAttribute('role','tab');b.setAttribute('aria-controls',section.id);section.setAttribute('role','tabpanel');section.setAttribute('aria-labelledby',b.id);section.tabIndex=0;tabs.append(b);return b;});
            function select(key,focus=false){activeKey=key;items.forEach(([id,,section],i)=>{const active=id===key;section.hidden=!active;buttons[i].setAttribute('aria-selected',String(active));buttons[i].tabIndex=active?0:-1;if(active&&focus)buttons[i].focus();});}
            tabs.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();select(e.key==='Home'?'list':e.key==='End'?'track':activeKey==='list'?'track':'list',true);});
            card.append(tabs,list,tracking);select('list');
        }
        const toolbar=el('div',undefined,'toolbar mt-4');
        const search=el('input');search.type='search';search.placeholder=manager?'Search claim stub, customer or service…':'Search claim stub or service';search.setAttribute('aria-label','Search orders');
        const filter=orderSelect([['','All statuses'],...statusNames.map(s=>[s,s[0].toUpperCase()+s.slice(1)])]);filter.setAttribute('aria-label','Filter status');
        toolbar.append(search,filter);list.append(toolbar);
        const count=el('p',undefined,'order-row-count muted');count.setAttribute('role','status');list.append(count);
        const wrap=el('div',undefined,'table-wrap');wrap.tabIndex=0;wrap.setAttribute('role','region');wrap.setAttribute('aria-label','Laundry orders table, scroll horizontally if needed');
        const table=el('table');const thead=el('thead');const head=el('tr');for(const label of ['Claim stub',...(manager?['Customer']:[]),'Service','Weight','Total','Status','Payment','Actions']){const th=el('th',label);th.scope='col';head.append(th);}thead.append(head);const tbody=el('tbody');table.append(thead,tbody);wrap.append(table);list.append(wrap);
        function draw(){
            tbody.replaceChildren();const q=search.value.trim().toLowerCase();const rows=data.orders.filter(o=>(!filter.value||o.status===filter.value)&&[o.claim_code,o.service_name,o.customer_name].some(v=>String(v).toLowerCase().includes(q)));
            count.textContent=rows.length+' of '+data.orders.length+' orders';
            for(const o of rows){
                const p=latestPayments.get(o.id);const tr=el('tr');const claim=el('td');
                const claimGroup=el('div',undefined,'claim-cell');claimGroup.append(el('span',o.claim_code,'claim-number'),claimCopyButton(o.claim_code,true));claim.append(claimGroup);
                tr.append(claim);for(const value of [...(manager?[o.customer_name]:[]),o.service_name,o.weight_units/10+' kg',peso(o.total)])tr.append(el('td',value));
                const status=el('td');const pill=el('span',o.status,'order-status');pill.dataset.status=o.status;status.append(pill);tr.append(status,el('td',paymentLabel(p?.status)));
                const td=el('td');const group=el('div',undefined,'order-actions');
                const qr=orderButton('View tracking',()=>showTrackingDialog(card,o,p,qr));group.append(qr);
                paymentControls(group,o,p,version);
                if(manager){
                    const next=statusNames[statusNames.indexOf(o.status)+1];
                    async function change(button,method,path,body){button.disabled=true;try{await api(path,method,body);if(version===viewVersion){managerOrderTab='list';renderPage('orders');notice('workspaceNotice','Order updated.');}}catch(error){showOrderError(error,version);}finally{button.disabled=false;}}
                    if(next){const b=orderButton('Mark '+next,()=>change(b,'PATCH','/api/orders/'+o.id+'/status',{status:next}));group.append(b);}
                    if(o.status==='received'&&!p){group.append(orderButton('Edit',()=>card.startEdit(o)));const d=orderButton('Delete',()=>{if(confirm('Delete this received order?'))change(d,'DELETE','/api/orders/'+o.id);});group.append(d);}
                }
                td.append(group);tr.append(td);tbody.append(tr);
            }
            if(!rows.length){const tr=el('tr');const td=el('td','No matching orders.','empty');td.colSpan=manager?8:7;tr.append(td);tbody.append(tr);}
        }
        search.addEventListener('input',draw);filter.addEventListener('change',draw);draw();
    }catch(error){loading.textContent=error.message;if(!loading.isConnected)card.append(loading);showOrderError(error,version);}
}
async function renderRates(content,version){const card=panel('Service rates','Changes apply to newly created or edited received orders. Existing order totals are stored separately.');content.append(card);try{const {services}=await api('/api/services');if(version!==viewVersion)return;for(const s of services){const f=el('form',undefined,'form-stack rate-form');const input=el('input');input.type='number';input.min='1';input.max='10000';input.step='0.01';input.required=true;input.value=String(s.rate/100);const b=el('button','Save rate','primary');b.type='submit';f.append(orderField(s.name+' (PHP/kg)',input),b);f.addEventListener('submit',async e=>{e.preventDefault();b.disabled=true;try{await api('/api/services/'+s.id,'PUT',{rate:Math.round(Number(input.value)*100)});if(version===viewVersion)notice('workspaceNotice','Rate saved.');}catch(error){showOrderError(error,version);}finally{b.disabled=false;}});card.append(f);}}catch(error){showOrderError(error,version);}}
function makeTracking(container){const form=el('form',undefined,'form-stack');const input=el('input');input.required=true;input.placeholder='LT-…';input.maxLength=27;prefillClaimFromHash(input);const b=el('button','Track laundry','primary');b.type='submit';const output=el('p',undefined,'notice');output.hidden=true;output.setAttribute('role','status');form.append(orderField('Claim-stub number',input),b,output);container.append(form);form.addEventListener('submit',async e=>{e.preventDefault();b.disabled=true;output.hidden=false;output.textContent='Looking up order…';output.classList.remove('error');try{const {order}=await api('/api/orders/track/'+encodeURIComponent(input.value.trim()));output.textContent=order.claim_code+' · Status: '+order.status.toUpperCase();}catch(error){output.textContent=error.message;output.classList.add('error');}finally{b.disabled=false;}});}
function renderTracking(content){const card=panel('Track your laundry','Enter the claim-stub number supplied by the laundry shop.');makeTracking(card);content.append(card);}
function loadOrderMetrics(metrics,version){for(const status of statusNames){const m=metric(status[0].toUpperCase()+status.slice(1),'…');m.dataset.orderStatus=status;metrics.append(m);}api('/api/orders').then(({orders})=>{if(version!==viewVersion)return;for(const m of metrics.querySelectorAll('[data-order-status]'))m.querySelector('strong').textContent=String(orders.filter(o=>o.status===m.dataset.orderStatus).length);}).catch(error=>{if(version!==viewVersion)return;for(const m of metrics.querySelectorAll('[data-order-status]'))m.querySelector('strong').textContent='—';showOrderError(error,version);});}
makeTracking(document.querySelector('.tracking-note'));
