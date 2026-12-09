'use strict';
const $ = id => document.getElementById(id);
let user = null;
let viewVersion = 0;
let currentPage = 'overview';
const menu = {
    owner: [['overview','Overview','⌂'],['orders','Laundry orders','▤'],['users','All users','♙'],['customers','Customers','♙'],['rates','Service rates','₱'],['payments','Payments','₱'],['reports','Reports','▥'],['account','My account','⚙']],
    staff: [['overview','Overview','⌂'],['orders','Laundry orders','▤'],['customers','Customers','♙'],['payments','Payments','₱'],['reports','Reports','▥'],['account','My account','⚙']],
    customer: [['overview','Overview','⌂'],['orders','My orders','▤'],['tracking','Track laundry','⌕'],['payments','My payments','₱'],['account','My account','⚙']]
};
const descriptions = {
    orders: 'Order intake, weight, service pricing, and status tracking will be connected in the order management phase.',
    rates: 'Service rates will be managed here once the pricing API is implemented.',
    payments: 'Test-mode payment checkout and payment history will be connected in the payment integration phase.',
    reports: 'Daily sales and unclaimed laundry reports.',
    tracking: 'Claim-stub lookup will be connected once the order tracking endpoint is implemented.'
};
function el(tag, text, cls) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (cls) node.className = cls;
    return node;
}
function notice(id, message = '', error = false) {
    const node = $(id);
    node.textContent = message;
    node.classList.toggle('error', error);
    node.hidden = !message;
}
function setTheme(dark) {
    document.documentElement.classList.toggle('dark', dark);
    $('themeButton').textContent = dark ? 'Light mode' : 'Dark mode';
    $('themeButton').setAttribute('aria-pressed', String(dark));
    try { localStorage.setItem('laundrytrack-theme', dark ? 'dark' : 'light'); } catch { /* Optional preference storage. */ }
}
let savedTheme = null;
try { savedTheme = localStorage.getItem('laundrytrack-theme'); } catch { /* Optional preference storage. */ }
setTheme(savedTheme ? savedTheme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches);
$('themeButton').addEventListener('click', () => setTheme(!document.documentElement.classList.contains('dark')));
$('today').textContent = new Intl.DateTimeFormat('en-PH', {dateStyle:'medium',timeZone:'Asia/Manila'}).format(new Date());
async function api(endpoint, method = 'GET', body) {
    const options = {method, credentials:'same-origin', headers:{Accept:'application/json'}, signal:AbortSignal.timeout(10000)};
    if (body !== undefined) { options.headers['Content-Type'] = 'application/json'; options.body = JSON.stringify(body); }
    let response;
    try { response = await fetch(endpoint, options); } catch { throw new Error('Unable to reach the server. Please try again.'); }
    let data = null;
    if (response.status !== 204) {
        try { data = await response.json(); } catch { throw new Error('Unexpected server response. Please try again.'); }
    }
    if (!response.ok) {
        const error = new Error(data?.error || 'Request failed.');
        error.status = response.status;
        throw error;
    }
    return data;
}
function passwordToggle(input) {
    const wrapper = el('div', undefined, 'password-control');
    const button = el('button', 'Show', 'secondary password-toggle');
    button.type = 'button';
    button.setAttribute('aria-label', 'Show password');
    button.setAttribute('aria-controls', input.id);
    button.setAttribute('aria-pressed', 'false');
    input.before(wrapper); wrapper.append(input, button);
    function hide() {
        input.type = 'password'; button.textContent = 'Show';
        button.setAttribute('aria-label', 'Show password'); button.setAttribute('aria-pressed', 'false');
    }
    button.addEventListener('click', () => {
        if (input.type === 'text') return hide();
        input.type = 'text'; button.textContent = 'Hide';
        button.setAttribute('aria-label', 'Hide password'); button.setAttribute('aria-pressed', 'true');
    });
    input.form?.addEventListener('reset', hide);
    return hide;
}
// Separate the toggle from the label so clicking it does not submit or focus the wrong field.
for (const id of ['loginPassword', 'registerPassword']) {
    const input = $(id), label = input.parentElement;
    const group = el('div', undefined, 'password-field');
    label.before(group); group.append(label);
    label.htmlFor = id; label.removeChild(input); label.after(input);
    passwordToggle(input);
}
function showForm(register = false) {
    for (const id of ['loginForm','registerForm']) $(id).reset();
    $('loginPanel').hidden = register;
    $('registerPanel').hidden = !register;
}
function showGuest(message = '', isError = false) {
    user = null;
    viewVersion++;
    $('workspace').hidden = true;
    $('pageContent').replaceChildren();
    $('roleNav').replaceChildren();
    $('profileName').textContent = '';
    $('profileRole').textContent = '';
    $('avatar').textContent = 'LT';
    $('loadingView').hidden = true;
    $('guestView').hidden = false;
    showForm(false);
    notice('authNotice', message, isError);
}
$('showRegister').addEventListener('click', () => { notice('authNotice'); showForm(true); $('registerName').focus(); });
$('showLogin').addEventListener('click', () => { notice('authNotice'); showForm(false); $('loginEmail').focus(); });
function submitForm(id, handler, busyText) {
    $(id).addEventListener('submit', async event => {
        event.preventDefault();
        const form = event.currentTarget;
        const button = form.querySelector('button[type=submit]');
        if (button.disabled) return;
        const original = button.textContent;
        button.disabled = true; button.textContent = busyText;
        notice('authNotice');
        try { await handler(form); }
        catch (error) { notice('authNotice', error.message, true); }
        finally { button.disabled = false; button.textContent = original; }
    });
}
submitForm('loginForm', async form => {
    const data = await api('/api/auth/login','POST', {email:$('loginEmail').value,password:$('loginPassword').value});
    form.reset();
    showWorkspace(data.user);
}, 'Signing in…');
submitForm('registerForm', async form => {
    const data = await api('/api/auth/register','POST',{fullName:$('registerName').value,email:$('registerEmail').value,password:$('registerPassword').value});
    form.reset(); showForm(false); $('loginEmail').value = data.user.email;
    notice('authNotice','Account created. You may now sign in.'); $('loginPassword').focus();
}, 'Creating account…');
function showWorkspace(account) {
    if (!account || !Object.hasOwn(menu,account.role)) { showGuest('Unsupported account role.',true); return; }
    user = account;
    $('guestView').hidden = true; $('loadingView').hidden = true; $('workspace').hidden = false;
    updateProfileHeader();
    $('roleLabel').textContent = user.role.toUpperCase() + ' WORKSPACE';
    $('roleNav').replaceChildren();
    for (const [key,label,icon] of menu[user.role]) {
        const button = el('button',undefined,'nav-item'); button.type='button'; button.dataset.page=key;
        const mark=el('span',icon,'nav-icon'); mark.setAttribute('aria-hidden','true');
        button.append(mark,el('span',label)); button.addEventListener('click',()=>renderPage(key)); $('roleNav').append(button);
    }
    renderPage('overview');
    $('main').focus();
}
function panel(title, description) {
    const node = el('section',undefined,'panel');
    node.append(el('h2',title,'section-title'),el('p',description,'muted'));
    return node;
}
function metric(label, value) {
    const node=el('div',undefined,'metric'); node.append(el('small',label),el('strong',String(value))); return node;
}
function planned(title, text) {
    const node=panel(title,text); const tag=el('span','Planned feature','tag mt-4'); node.append(tag); return node;
}
function renderOverview(content, version) {
    const metrics=el('div',undefined,'metric-grid');
    const roles = {owner:'Owner',staff:'Staff',customer:'Customer'};
    metrics.append(metric('Signed-in role',roles[user.role]));
    if(user.role==='owner' || user.role==='staff') {
        const label=user.role==='owner'?'Total users':'Active customers';
        const dataMetric=metric(label,'…'); metrics.append(dataMetric);
        const endpoint=user.role==='owner'?'/api/users':'/api/users/customers';
        api(endpoint).then(data=>{if(version===viewVersion) dataMetric.querySelector('strong').textContent=String(data.count);})
            .catch(error=>{if(version===viewVersion){dataMetric.querySelector('strong').textContent='—';if(error.status===401)showGuest('Your session has expired. Please sign in again.',true);else notice('workspaceNotice',error.message,true);}});
    }
    loadOrderMetrics(metrics,version);
    content.append(metrics);
    const overview=panel('Welcome, '+user.full_name.split(/\s+/)[0]+'!','Your account is connected to the LaundryTrack backend. Available tools are shown below; upcoming modules are marked clearly.');
    const features=el('div',undefined,'feature-grid');
    for(const [key,label] of menu[user.role].filter(item=>!['overview','account'].includes(item[0]))) {
        const live=['users','customers','orders','rates','tracking','payments','reports'].includes(key);
        const item=el('article',undefined,'feature'); item.append(el('span',live?'Available':'Planned','tag'),el('h3',label),el('p',live?(['users','customers'].includes(key)?'View real user records from SQLite.':({orders:'Manage or view laundry orders.',rates:'Manage service pricing.',tracking:'Check status using your claim stub.',payments:'View GCash test payment status and history.',reports:'View reports available to your role.'}[key])):descriptions[key]));
        if(live){const b=el('button','Open '+label.toLowerCase(),'text-button mt-3');b.type='button';b.addEventListener('click',()=>renderPage(key));item.append(b);}
        features.append(item);
    }
    overview.append(features); content.append(overview);
}
async function renderUsers(content, version, customersOnly) {
    const title=customersOnly?'Customer directory':'User directory';
    const card=panel(title,'Records retrieved from the live local SQLite database.');
    const loading=el('p','Loading records…','empty');card.append(loading);content.append(card);
    try {
        const data=await api(customersOnly?'/api/users/customers':'/api/users');
        if(version!==viewVersion)return;
        const rows=customersOnly?data.customers:data.users;
        loading.remove();
        const toolbar=el('div',undefined,'toolbar mt-4');
        const search=el('input');search.type='search';search.placeholder='Search name or email';search.setAttribute('aria-label','Search users');
        const count=el('span','','muted');toolbar.append(search,count);card.append(toolbar);
        const wrap=el('div',undefined,'table-wrap');const table=el('table');const header=el('thead');const tr=el('tr');
        for(const label of ['Name','Email','Role',...(!customersOnly?['Status']:[])]){const th=el('th',label);th.scope='col';tr.append(th);}header.append(tr);const tbody=el('tbody');table.append(header,tbody);wrap.append(table);card.append(wrap);
        function draw(){const q=search.value.trim().toLowerCase();const filtered=rows.filter(r=>[r.full_name,r.email,r.role].some(v=>String(v).toLowerCase().includes(q)));count.textContent=filtered.length+' of '+rows.length+' records';tbody.replaceChildren();for(const row of filtered){const tr=el('tr');for(const val of [row.full_name,row.email,row.role,...(!customersOnly?[row.is_active?'Active':'Inactive']:[])])tr.append(el('td',val));tbody.append(tr);}if(!filtered.length){const tr=el('tr');const td=el('td','No matching records.','empty');td.colSpan=customersOnly?3:4;tr.append(td);tbody.append(tr);}}
        search.addEventListener('input',draw);draw();
    } catch(error){if(version!==viewVersion)return;if(error.status===401){showGuest('Your session has expired. Please sign in again.',true);return;}loading.textContent=error.message;const retry=el('button','Retry','secondary');retry.type='button';retry.addEventListener('click',()=>renderPage(customersOnly?'customers':'users'));card.append(retry);}
}
function updateProfileHeader() {
    $('profileName').textContent = user.full_name;
    $('profileRole').textContent = user.role;
    $('avatar').textContent = user.full_name.trim().split(/\s+/).slice(0,2).map(n=>n[0] || '').join('').toUpperCase();
}
function renderAccount(content) {
    const version = viewVersion, accountId = user.id;
    const grid = el('div', undefined, 'account-grid');
    const profile = panel('Edit profile', 'Update your name and email. Your role cannot be changed here.');
    const security = panel('Change password', 'For security, all sessions will be signed out after changing your password.');
    const profileForm = el('form', undefined, 'form-stack');
    const passwordForm = el('form', undefined, 'form-stack');
    const field = (form, title, id, type, autocomplete, value = '') => {
        const group = el('div', undefined, 'password-field');
        const label = el('label', title); label.htmlFor = id;
        const input = el('input'); input.id = id; input.type = type; input.autocomplete = autocomplete;
        input.required = true; input.value = value;
        input.maxLength = type === 'password' ? 128 : type === 'email' ? 254 : 100;
        if (type === 'password') input.minLength = 8;
        if (type === 'text') input.minLength = 2;
        group.append(label,input); form.append(group);
        if (type === 'password') passwordToggle(input);
        return input;
    };
    const name = field(profileForm,'Full name','accountName','text','name',user.full_name);
    const email = field(profileForm,'Email address','accountEmail','email','email',user.email);
    if (/^demo\.(owner|staff|customer)(0[1-9]|1[0-9]|20)@example\.com$/i.test(user.email)) {
        email.readOnly = true;
        profileForm.append(el('p','Demo email is fixed to preserve sample account seeding.','muted'));
    }
    profileForm.append(el('p','Role: ' + user.role,'muted'));
    const verify = field(profileForm,'Current password','profileCurrentPassword','password','current-password');
    const current = field(passwordForm,'Current password','accountCurrentPassword','password','current-password');
    const next = field(passwordForm,'New password','accountNewPassword','password','new-password');
    const confirm = field(passwordForm,'Confirm new password','accountConfirmPassword','password','new-password');
    passwordForm.append(el('p','Use 8–128 characters. Choose a different password.','muted'));
    function wire(form, label, action) {
        const button = el('button', label, 'primary'); button.type = 'submit';
        const message = el('p', '', 'notice'); message.hidden = true; message.setAttribute('role','status');
        form.append(button,message);
        form.addEventListener('submit', async event => {
            event.preventDefault(); if (button.disabled) return;
            button.disabled = true; message.hidden = true;
            try { await action(message); }
            catch (error) {
                if (version !== viewVersion) return;
                if (error.status === 401) { showGuest('Your session has expired. Please sign in again.',true); return; }
                message.textContent = error.message; message.classList.add('error'); message.hidden = false;
            } finally { button.disabled = false; }
        });
    }
    wire(profileForm,'Save changes',async message => {
        const data = await api('/api/auth/profile','PATCH',{fullName:name.value,email:email.value,currentPassword:verify.value});
        if (!user || user.id !== accountId) return;
        user = data.user; updateProfileHeader();
        if (version !== viewVersion) return;
        profileForm.reset(); name.value = user.full_name; email.value = user.email; verify.value = '';
        message.textContent = data.message; message.classList.remove('error'); message.hidden = false;
    });
    wire(passwordForm,'Change password',async () => {
        if (next.value !== confirm.value) throw new Error('New passwords do not match.');
        const data = await api('/api/auth/password','PATCH',{currentPassword:current.value,newPassword:next.value,confirmPassword:confirm.value});
        passwordForm.reset();
        if (user && user.id === accountId) { const address = user.email; showGuest(data.message); $('loginEmail').value = address; $('loginPassword').focus(); }
    });
    profile.append(profileForm); security.append(passwordForm); grid.append(profile,security); content.append(grid);
}
function renderPage(key) {
    if(!user || !menu[user.role].some(item=>item[0]===key))return;
    currentPage=key;const version=++viewVersion;notice('workspaceNotice');
    for(const button of $('roleNav').querySelectorAll('button')){if(button.dataset.page===key)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');}
    const title=menu[user.role].find(item=>item[0]===key)[1];$('pageTitle').textContent=title;$('pageSubtitle').textContent=key==='overview'?'Manage your LaundryTrack workspace.': 'LaundryTrack · '+title;
    const content=$('pageContent');content.replaceChildren();
    if(key==='overview')renderOverview(content,version);else if(key==='users'||key==='customers')renderUsers(content,version,key==='customers');else if(key==='account')renderAccount(content);else if(key==='orders')renderOrders(content,version);else if(key==='rates')renderRates(content,version);else if(key==='tracking')renderTracking(content);else if(key==='payments')renderPayments(content,version);else if(key==='reports')renderReports(content,version);else content.append(planned(title,descriptions[key]));
}
$('logoutButton').addEventListener('click',async()=>{const button=$('logoutButton');button.disabled=true;try{await api('/api/auth/logout','POST',{});showGuest('You have been signed out.');$('loginEmail').focus();}catch(error){if(error.status===401)showGuest('Your session has expired.');else notice('workspaceNotice',error.message,true);}finally{button.disabled=false;}});
api('/api/health').then(()=>{$('connection').textContent='Server online';}).catch(()=>{$('connection').textContent='Server unavailable';});
api('/api/auth/me').then(data=>showWorkspace(data.user)).catch(error=>showGuest(error.status===401?'':'Unable to verify your session. Please try again.',error.status!==401)).finally(()=>{$('loadingView').hidden=true;});
