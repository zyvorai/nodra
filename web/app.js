// Copyright 2026 Zyvor AI Labs · https://zyvor.dev
// SPDX-License-Identifier: LicenseRef-Zyvor-Production-2.0

const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const LS={
  get(k,d=''){try{const v=localStorage.getItem(k);return v==null?d:v}catch{return d}},
  set(k,v){try{localStorage.setItem(k,v)}catch{}},
};
const SS={
  get(k,d=''){try{const v=sessionStorage.getItem(k);return v==null?d:v}catch{return d}},
  set(k,v){try{sessionStorage.setItem(k,v)}catch{}},
  del(k){try{sessionStorage.removeItem(k)}catch{}},
};
let token=SS.get('nodra_token');
let role=SS.get('nodra_role','admin');
let expiresAt=SS.get('nodra_expires_at');
let refreshInFlight=null;
// Demo mode is client-side only: fixtures below stand in for the API and no request is ever sent.
let demo=new URLSearchParams(location.search).get('demo')==='1'||SS.get('nodra_demo')==='1';
let serverDemo=false; // the connected control plane looks like the repo demo fleet (nodra-sim sites)
const PAGES=['overview','sites','devices','fleet','streams','apps','wal','dlq','logs'];
let toastTimer=0;
const toast=m=>{const t=$('#toast');t.textContent=m;t.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),2400)};
const asList=v=>Array.isArray(v)?v:(v==null?[]:[v]);
const isAdmin=()=>role!=='viewer';

/* ---------- theme (saved choice is applied earlier by theme.js) ---------- */
function themeMode(){const t=LS.get('nodra_theme');return t==='light'||t==='dark'?t:'system'}
function setTheme(mode){
  if(mode==='light'||mode==='dark'){document.documentElement.setAttribute('data-theme',mode);LS.set('nodra_theme',mode)}
  else{document.documentElement.removeAttribute('data-theme');LS.set('nodra_theme','system')}
  syncThemeButtons();
}
function syncThemeButtons(){const m=themeMode();$$('[data-theme-set]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.themeSet===m)))}
$$('[data-theme-set]').forEach(b=>b.addEventListener('click',()=>setTheme(b.dataset.themeSet)));
syncThemeButtons();

/* ---------- session ---------- */
function persistSession(tok,rol,exp){
  token=tok||'';
  role=rol||'admin';
  expiresAt=exp||'';
  if(token)SS.set('nodra_token',token);else SS.del('nodra_token');
  SS.set('nodra_role',role);
  if(expiresAt)SS.set('nodra_expires_at',expiresAt);else SS.del('nodra_expires_at');
}

async function refreshSession(){
  if(demo||!token||!expiresAt)return token;
  if(refreshInFlight)return refreshInFlight;
  refreshInFlight=(async()=>{
    try{
      const r=await fetch('/api/v1/auth/refresh',{method:'POST',headers:{Authorization:`Bearer ${token}`}});
      if(r.status===401){signOut(false);throw new Error('Session expired')}
      if(!r.ok)return token;
      const data=await r.json();
      if(data.token)persistSession(data.token,(data.user&&data.user.role)||role,data.expires_at||'');
      return token;
    }finally{refreshInFlight=null}
  })();
  return refreshInFlight;
}

async function ensureFreshToken(){
  if(demo||!token||!expiresAt)return;
  const ms=Date.parse(expiresAt)-Date.now();
  if(Number.isFinite(ms)&&ms<5*60*1000)await refreshSession();
}

async function api(path,opt={}){
  if(demo)return demoApi(path,opt);
  await ensureFreshToken();
  const h={...(opt.headers||{})};
  if(token)h.Authorization=`Bearer ${token}`;
  if(opt.body)h['Content-Type']='application/json';
  const r=await fetch(path,{...opt,headers:h});
  if(r.status===401){signOut(false);throw new Error('Session expired')};
  if(!r.ok){let msg=`${r.status}`;try{const j=await r.json();msg=j.error||j.message||msg}catch{try{msg=await r.text()||msg}catch{}}throw new Error(msg)}
  return r.status===204?null:r.json()
}

function showLogin(){
  const gate=$('#loginGate');
  gate.classList.add('open');
  gate.setAttribute('aria-hidden','false');
  $('#appShell').hidden=true;
  document.body.classList.add('login-locked');
  document.body.classList.remove('demo-active');
  hideTour(false);
  fillLoginContext();
}
function showConsole(){
  const gate=$('#loginGate');
  gate.classList.remove('open');
  gate.setAttribute('aria-hidden','true');
  $('#appShell').hidden=false;
  document.body.classList.remove('login-locked');
  document.body.classList.toggle('demo-active',demo);
  document.title=demo?'Nodra — Demo data':'Nodra — Edge runtime';
  applyRoleUI();
  updateDemoUI();
  startPolling();
  maybeStartTour();
}
function signOut(toastMsg=true){
  const old=token;
  if(demo){exitDemo(false)}
  if(old&&!demo){
    fetch('/api/v1/auth/logout',{method:'POST',headers:{Authorization:`Bearer ${old}`}}).catch(()=>{});
  }
  persistSession('','admin','');
  serverDemo=false;
  showLogin();
  if(toastMsg)toast('Signed out');
}
function applyRoleUI(){
  $$('[data-admin-only]').forEach(el=>{el.hidden=!isAdmin()});
  const chip=$('#roleChip');
  if(chip){chip.textContent=demo?'Demo admin':(isAdmin()?'Admin':'Viewer');chip.classList.toggle('ok',isAdmin()&&!demo)}
}

/* ---------- demo mode ---------- */
function updateDemoUI(){
  $('#demoBar').hidden=!demo;
  const wrap=$('#demoSwitchWrap');
  // The switch exists only for an explicit ?demo=1 visit or a control plane seeded by nodra-sim / demo-client.sh.
  wrap.hidden=!(demo||serverDemo||new URLSearchParams(location.search).get('demo')==='1');
  $('#demoSwitch').checked=demo;
}
function enterDemo(){
  demo=true;SS.set('nodra_demo','1');demoReset();
  role='admin';
  showConsole();
  refresh();
  toast('Demo data on. Nothing is sent to a server.');
}
function exitDemo(reload=true){
  demo=false;SS.del('nodra_demo');
  if(location.search.includes('demo=')){history.replaceState(null,'',location.pathname+location.hash)}
  document.body.classList.remove('demo-active');
  if(!reload)return;
  if(token){role=SS.get('nodra_role','admin');showConsole();refresh()}
  else{showLogin()}
}
$('#demoSwitch').addEventListener('change',e=>{e.target.checked?enterDemo():exitDemo(true)});
$('#demoExit').addEventListener('click',()=>exitDemo(true));
$('#demoLink').addEventListener('click',e=>{e.preventDefault();history.replaceState(null,'','?demo=1'+location.hash);enterDemo()});

/* ---------- login ---------- */
function loginDest(){
  const{hostname,origin,port,protocol}=window.location;
  return{
    host:hostname||'localhost',
    origin:origin||'',
    port:port||(protocol==='https:'?'443':protocol==='http:'?'80':''),
    protocol:(protocol||'http:').replace(':','')
  };
}
async function fillLoginContext(){
  const d=loginDest();
  const el=$('#loginSignHost');
  if(el)el.textContent=d.host;
  document.title=`Sign in · Nodra`;
}

async function ensureSession(){
  if(demo){role='admin';showConsole();return true}
  if(!token){showLogin();return false}
  try{
    await ensureFreshToken();
    const me=await api('/api/v1/auth/me');
    if(!me.authenticated){signOut(false);return false}
    role=(me.user&&me.user.role)||'admin';
    if(me.expires_at)expiresAt=me.expires_at;
    persistSession(token,role,expiresAt);
    showConsole();
    return true
  }catch{
    signOut(false);
    return false
  }
}

$('#loginForm').addEventListener('submit',async e=>{
  e.preventDefault();
  const err=$('#loginErr');
  err.hidden=true;err.textContent='';
  const btn=$('#loginBtn');
  btn.disabled=true;btn.textContent='Signing in…';
  try{
    const res=await fetch('/api/v1/auth/login',{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({username:$('#loginUser').value.trim(),password:$('#loginPass').value})
    });
    const data=await res.json().catch(()=>({}));
    if(!res.ok)throw new Error(data.error||'Sign in failed');
    token=data.token||'';
    if(!token)throw new Error('No session token returned');
    role=(data.user&&data.user.role)||'admin';
    persistSession(token,role,data.expires_at||'');
    $('#loginPass').value='';
    showConsole();
    await refresh();
    toast(role==='viewer'?'Signed in as viewer':'Welcome back');
  }catch(ex){
    err.textContent=ex.message||'Sign in failed';
    err.hidden=false;
    $('#loginCard')&&$('#loginCard').classList.add('login-shake');
    setTimeout(()=>{const c=$('#loginCard');if(c)c.classList.remove('login-shake')},500);
  }finally{
    btn.disabled=false;btn.textContent='Sign in to Nodra';
  }
});

/* ---------- helpers ---------- */
const ago=s=>{if(!s)return'never';const n=(Date.now()-new Date(s).getTime())/1000;if(n<60)return`${Math.max(0,Math.floor(n))}s ago`;if(n<3600)return`${Math.floor(n/60)}m ago`;if(n<86400)return`${Math.floor(n/3600)}h ago`;return`${Math.floor(n/86400)}d ago`};
const bytes=n=>{if(!Number.isFinite(Number(n)))return'—';n=Number(n);for(const u of ['B','KB','MB','GB','TB']){if(n<1024||u==='TB')return`${n<10&&u!=='B'?n.toFixed(1):Math.round(n)} ${u}`;n/=1024}};
const dur=s=>{s=Math.round(s);if(s<60)return`${s}s`;if(s<3600)return`${Math.round(s/60)}m`;if(s<86400)return`${(s/3600).toFixed(1)}h`;return`${(s/86400).toFixed(1)}d`};
function E(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=String(text);return e}
const SVGNS='http://www.w3.org/2000/svg';
function icon(id,cls='ico'){const s=document.createElementNS(SVGNS,'svg');s.setAttribute('class',cls);s.setAttribute('aria-hidden','true');const u=document.createElementNS(SVGNS,'use');u.setAttribute('href','#'+id);s.append(u);return s}
function artEl(name,alt=''){const w=E('div','art');['light','dark'].forEach(m=>{const i=document.createElement('img');i.className=m==='light'?'art-l':'art-d';i.src=`/assets/art-${name}-${m}.svg`;i.alt=alt;i.width=320;i.height=200;w.append(i)});return w}
function emptyState(host,title,hint,art='generic',action=null){
  const d=E('div','empty');
  d.append(artEl(art),E('b','',title));
  if(hint)d.append(E('span','hint',hint));
  if(action&&isAdmin()){const b=E('button','primary',action[0]);b.type='button';b.onclick=action[1];d.append(b)}
  host.replaceChildren(d);
  return d;
}
const STATUS={ // text -> [class, icon]
  online:['ok','i-ok'],running:['ok','i-ok'],active:['ok','i-ok'],healthy:['ok','i-ok'],committed:['ok','i-ok'],completed:['ok','i-ok'],ok:['ok','i-ok'],info:['info','i-ok'],low:['info','i-ok'],
  failed:['bad','i-err'],high:['bad','i-err'],critical:['bad','i-err'],revoked:['bad','i-err'],aborted:['bad','i-err'],error:['bad','i-err'],'at risk':['bad','i-err'],
  syncing:['warn','i-sync'],pending:['warn','i-sync'],draft:['warn','i-sync'],paused:['warn','i-warn'],warning:['warn','i-warn'],medium:['warn','i-warn'],watch:['warn','i-warn'],
  offline:['off','i-off'],stopped:['off','i-off'],'no data':['off','i-off']
};
function statusEl(s){
  const key=String(s||'').toLowerCase();
  const m=STATUS[key]||['off','i-off'];
  const e=E('span',`status st-${m[0]}`);
  e.append(icon(m[1]),document.createTextNode(String(s||'unknown')));
  return e;
}
const statusClass=s=>(STATUS[String(s||'').toLowerCase()]||['off'])[0];
function actionCell(actions){
  const wrap=E('div','row-actions');
  (actions||[]).forEach(a=>{
    if(!a||(a.admin&&!isAdmin()))return;
    const b=E('button','action',a.label);
    b.type='button';
    if(a.danger)b.classList.add('danger');
    b.onclick=a.click;
    wrap.append(b);
  });
  return wrap;
}
function cellMain(a,b){const w=E('div','cell-main');w.append(E('b','',a||'—'));if(b)w.append(E('small','',b));return w}
function focusField(sel){const f=$(sel);if(!f)return;f.scrollIntoView({block:'center',behavior:'smooth'});f.focus({preventScroll:true})}
function confirmDialog({title,body='',label='Confirm',danger=false}){
  const dlg=$('#confirmDlg'),ok=$('#confirmOk'),cancel=$('#confirmCancel');
  $('#confirmTitle').textContent=title;$('#confirmBody').textContent=body;
  ok.textContent=label;ok.classList.toggle('danger',danger);
  return new Promise(res=>{
    const onClose=()=>{dlg.removeEventListener('close',onClose);dlg.removeEventListener('click',onBackdrop);res(dlg.returnValue==='ok')};
    const onBackdrop=e=>{if(e.target===dlg)dlg.close('cancel')};
    dlg.addEventListener('close',onClose);dlg.addEventListener('click',onBackdrop);
    dlg.returnValue='cancel';dlg.showModal();
    (danger?cancel:ok).focus();
  });
}
async function mutate(fn,okMsg,failMsg){
  try{await fn();toast(demo?`${okMsg} (demo)`:okMsg);refresh()}catch(e){toast(e.message||failMsg)}
}

/* ---------- data cache ---------- */
const D={overview:{},sites:[],devices:[],twins:[],routes:[],deployments:[],alerts:[],dlq:[],ota:[]};
const walHist=[];

/* ---------- table engine: filter, status filter, sortable columns, saved views ---------- */
const TBL={}, TS={};
const viewsAll=()=>{try{return JSON.parse(LS.get('nodra_views','{}'))||{}}catch{return{}}};
const saveViews=v=>LS.set('nodra_views',JSON.stringify(v));
const tstate=k=>TS[k]||(TS[k]={q:'',status:'',sort:'',dir:1});

function defineTable(key,spec){TBL[key]=spec;spec.key=key}
function ensureToolbar(spec){
  if(spec.tb)return spec.tb;
  const host=$(spec.host);
  const tb=E('div','toolbar');tb.setAttribute('role','search');tb.setAttribute('aria-label',`Filter ${spec.label}`);
  const q=document.createElement('input');q.type='search';q.placeholder=`Filter ${spec.label}`;q.setAttribute('aria-label',`Filter ${spec.label}`);q.autocomplete='off';
  const st=document.createElement('select');st.setAttribute('aria-label',`${spec.label} status`);
  const so=document.createElement('select');so.className='sort-sel';so.setAttribute('aria-label',`Sort ${spec.label}`);
  const vs=document.createElement('select');vs.setAttribute('aria-label',`Saved views for ${spec.label}`);
  const save=E('button','link-btn','Save view');save.type='button';
  const del=E('button','link-btn','Delete view');del.type='button';del.hidden=true;
  const count=E('span','count');count.setAttribute('aria-live','polite');
  tb.append(q,st,so,vs,save,del,count);
  host.before(tb);
  const s=tstate(spec.key);
  q.addEventListener('input',()=>{s.q=q.value;renderTable(spec.key)});
  st.addEventListener('change',()=>{s.status=st.value;renderTable(spec.key)});
  so.addEventListener('change',()=>{const[v,d]=so.value.split(':');s.sort=v;s.dir=d==='desc'?-1:1;renderTable(spec.key)});
  save.addEventListener('click',()=>{
    const name=(prompt('Name this view',s.q||s.status||'My view')||'').trim();
    if(!name)return;
    const all=viewsAll();const list=(all[spec.key]||[]).filter(v=>v.name!==name);
    list.push({name,q:s.q,status:s.status,sort:s.sort,dir:s.dir});all[spec.key]=list;saveViews(all);
    toast(`Saved view "${name}"`);spec.viewSel=name;renderTable(spec.key);
  });
  vs.addEventListener('change',()=>{
    const v=(viewsAll()[spec.key]||[]).find(x=>x.name===vs.value);
    spec.viewSel=vs.value;
    if(v){s.q=v.q||'';s.status=v.status||'';s.sort=v.sort||'';s.dir=v.dir||1}
    else{s.q='';s.status='';s.sort='';s.dir=1}
    renderTable(spec.key);
  });
  del.addEventListener('click',()=>{
    const all=viewsAll();all[spec.key]=(all[spec.key]||[]).filter(v=>v.name!==spec.viewSel);saveViews(all);
    toast(`Deleted view "${spec.viewSel}"`);spec.viewSel='';renderTable(spec.key);
  });
  spec.tb={el:tb,q,st,so,vs,del,count};
  return spec.tb;
}
function fillSelect(sel,opts,value){
  sel.replaceChildren(...opts.map(([v,l])=>{const o=document.createElement('option');o.value=v;o.textContent=l;return o}));
  sel.value=opts.some(o=>o[0]===value)?value:opts[0][0];
}
function renderTable(key){
  const spec=TBL[key];if(!spec)return;
  const host=$(spec.host);if(!host)return;
  const tb=ensureToolbar(spec);
  const s=tstate(key);
  const all=spec.items();
  tb.el.hidden=all.length===0;
  if(!all.length){const e=spec.empty;emptyState(host,e[0],e[1],e[2],e[3]);return}
  // controls
  const statuses=[...new Set(all.map(v=>String(spec.status?spec.status(v):'')).filter(Boolean))].sort();
  tb.st.hidden=!spec.status||statuses.length<2;
  fillSelect(tb.st,[['','All statuses'],...statuses.map(x=>[x,x])],s.status);s.status=tb.st.value;
  const sortable=spec.cols.filter(c=>c.sort);
  fillSelect(tb.so,[['','Default order'],...sortable.flatMap(c=>[[`${c.id}:asc`,`${c.label} ↑`],[`${c.id}:desc`,`${c.label} ↓`]])],s.sort?`${s.sort}:${s.dir<0?'desc':'asc'}`:'');
  const views=viewsAll()[key]||[];
  tb.vs.hidden=views.length===0;
  fillSelect(tb.vs,[['','Saved views'],...views.map(v=>[v.name,v.name])],spec.viewSel||'');
  tb.del.hidden=!tb.vs.value;
  if(tb.q.value!==s.q)tb.q.value=s.q;
  // filter + sort
  const needle=s.q.trim().toLowerCase();
  let rows=all.filter(v=>(!s.status||String(spec.status(v))===s.status)&&(!needle||spec.text(v).toLowerCase().includes(needle)));
  const col=spec.cols.find(c=>c.id===s.sort&&c.sort);
  if(col)rows=rows.slice().sort((a,b)=>{const x=col.sort(a),y=col.sort(b);return(typeof x==='number'&&typeof y==='number'?x-y:String(x).localeCompare(String(y),undefined,{numeric:true}))*s.dir});
  tb.count.textContent=rows.length===all.length?`${all.length} total`:`${rows.length} of ${all.length}`;
  if(!rows.length){
    const d=E('div','empty');d.append(E('b','','No matches'),E('span','hint','Nothing fits the current filter.'));
    const b=E('button','link-btn','Clear filters');b.type='button';b.onclick=()=>{s.q='';s.status='';s.sort='';s.dir=1;spec.viewSel='';renderTable(key)};d.append(b);
    host.replaceChildren(d);return;
  }
  const hasActs=!!spec.actions;
  const bulkOn=!!spec.bulk&&isAdmin();
  const idOf=spec.rowId||(v=>v.id);
  if(bulkOn){spec.sel=spec.sel||new Set();const live=new Set(all.map(idOf));[...spec.sel].forEach(k=>{if(!live.has(k))spec.sel.delete(k)})}
  const t=E('table','tbl');
  const cap=E('caption','sr',spec.label);t.append(cap);
  const hr=E('tr');
  let selAll=null;
  if(bulkOn){
    const th=E('th','sel');th.scope='col';
    selAll=E('input','rowsel');selAll.type='checkbox';selAll.setAttribute('aria-label',`Select all ${rows.length} shown ${spec.label}`);
    th.append(selAll);hr.append(th);
  }
  spec.cols.forEach(c=>{
    const th=E('th');th.scope='col';
    if(c.sort){
      const on=s.sort===c.id;
      th.setAttribute('aria-sort',on?(s.dir<0?'descending':'ascending'):'none');
      const b=E('button');b.type='button';b.append(document.createTextNode(c.label),icon('i-chevron'));
      b.onclick=()=>{if(s.sort===c.id){if(s.dir>0)s.dir=-1;else{s.sort='';s.dir=1}}else{s.sort=c.id;s.dir=1}renderTable(key)};
      th.append(b);
    }else th.textContent=c.label;
    hr.append(th);
  });
  if(hasActs){const th=E('th');th.scope='col';th.append(E('span','sr','Actions'));hr.append(th)}
  const thead=E('thead');thead.append(hr);t.append(thead);
  const tbody=E('tbody');
  rows.forEach(v=>{
    const tr=E('tr');
    if(bulkOn){
      const td=E('td','sel');const cb=E('input','rowsel');cb.type='checkbox';cb.dataset.id=idOf(v);
      cb.checked=spec.sel.has(idOf(v));cb.setAttribute('aria-label',`Select ${(spec.rowName||idOf)(v)}`);
      td.append(cb);tr.append(td);
    }
    spec.cols.forEach((c,i)=>{
      const td=E('td',(i===0?'cell-first':'')+(c.num?' num':''));td.dataset.label=c.label;
      const val=c.cell(v);
      if(val instanceof Node)td.append(val);else td.textContent=val==null||val===''?'—':String(val);
      tr.append(td);
    });
    if(hasActs){const td=E('td','acts');const a=spec.actions(v);if(a&&a.length)td.append(actionCell(a));tr.append(td)}
    tbody.append(tr);
  });
  t.append(tbody);
  if(!bulkOn){host.replaceChildren(t);return}
  const bar=E('div','bulk');bar.setAttribute('role','region');bar.setAttribute('aria-label','Bulk actions');
  const n=E('span','bulk-n');bar.append(n);
  const boxes=()=>[...t.querySelectorAll('tbody .rowsel')];
  const sync=()=>{
    const bs=boxes(),on=bs.filter(b=>b.checked).length;
    selAll.checked=on>0&&on===bs.length;selAll.indeterminate=on>0&&on<bs.length;
    const total=spec.sel.size;bar.hidden=total===0;n.textContent=`${total} selected`;
  };
  spec.bulk.forEach(a=>{
    const b=E('button','action',a.label);b.type='button';if(a.danger)b.classList.add('danger');
    b.onclick=async()=>{
      const picked=all.filter(v=>spec.sel.has(idOf(v)));if(!picked.length)return;
      if(a.confirm&&!await confirmDialog(a.confirm(picked.length)))return;
      b.disabled=true;
      let okN=0;const failed=[];
      for(const v of picked){try{await a.run(v);okN++;spec.sel.delete(idOf(v))}catch(e){failed.push(e.message||'failed')}}
      b.disabled=false;
      toast(failed.length?`${a.done} ${okN} of ${picked.length} · ${failed.length} failed (${failed[0]})`:`${a.done} ${okN} ${okN===1?'item':'items'}${demo?' (demo)':''}`);
      refresh();
    };
    bar.append(b);
  });
  const clr=E('button','link-btn','Clear');clr.type='button';clr.onclick=()=>{spec.sel.clear();boxes().forEach(b=>b.checked=false);sync()};bar.append(clr);
  selAll.onchange=()=>{boxes().forEach(b=>{b.checked=selAll.checked;if(b.checked)spec.sel.add(b.dataset.id);else spec.sel.delete(b.dataset.id)});sync()};
  boxes().forEach(b=>{b.onchange=()=>{if(b.checked)spec.sel.add(b.dataset.id);else spec.sel.delete(b.dataset.id);sync()}});
  sync();
  host.replaceChildren(bar,t);
}

/* ---------- table definitions (all call existing API endpoints) ---------- */
defineTable('sites',{host:'#sitesTable',label:'sites',items:()=>D.sites,empty:['No sites enrolled','Enroll an edge agent and it appears here with its heartbeat.','sites'],
  status:v=>v.status||'unknown',
  text:v=>`${v.name} ${v.id} ${v.status} ${v.version||''}`,
  cols:[
    {id:'name',label:'Site',sort:v=>v.name||'',cell:v=>cellMain(v.name,v.id)},
    {id:'status',label:'Status',sort:v=>v.status||'',cell:v=>statusEl(v.status)},
    {id:'version',label:'Version',sort:v=>v.version||'',cell:v=>v.version||'—'},
    {id:'seen',label:'Last seen · queue',sort:v=>v.last_seen?Date.parse(v.last_seen):0,cell:v=>`${ago(v.last_seen)} · ${v.metrics?.queue_depth??0} queued / ${bytes(v.metrics?.queue_bytes||0)}`},
  ],
  actions:v=>v.revoked?[]:[{label:'Revoke',admin:true,danger:true,click:async()=>{
    if(!await confirmDialog({title:`Revoke ${v.name||v.id}?`,body:'Its certificate stops being trusted and it can no longer sync. This cannot be undone from the console.',label:'Revoke site',danger:true}))return;
    mutate(()=>api(`/api/v1/sites/${encodeURIComponent(v.id)}/revoke`,{method:'POST',body:'{}'}),'Site revoked','Revoke failed');
  }}]});
defineTable('devices',{host:'#devicesTable',label:'devices',items:()=>D.devices,empty:['No devices registered','Devices register through their site agent.','devices'],
  status:v=>v.status||'unknown',text:v=>`${v.name} ${v.id} ${v.protocol} ${v.status} ${v.site_id||''}`,
  cols:[
    {id:'name',label:'Device',sort:v=>v.name||'',cell:v=>cellMain(v.name,v.id)},
    {id:'status',label:'Status',sort:v=>v.status||'',cell:v=>statusEl(v.status)},
    {id:'protocol',label:'Protocol',sort:v=>v.protocol||'',cell:v=>v.protocol||'—'},
    {id:'seen',label:'Last seen',sort:v=>v.last_seen?Date.parse(v.last_seen):0,cell:v=>ago(v.last_seen)},
  ]});
const twinState=v=>v.desired_version===v.reported_version?'healthy':'syncing';
defineTable('twins',{host:'#twinsTable',label:'twins',items:()=>D.twins,empty:['No device twins yet','Set a desired state to create one.','devices'],
  status:twinState,text:v=>`${v.device_id} ${v.site_id||''} ${twinState(v)}`,
  cols:[
    {id:'device',label:'Twin',sort:v=>v.device_id||'',cell:v=>cellMain(v.device_id,`desired v${v.desired_version||0} · reported v${v.reported_version||0}`)},
    {id:'status',label:'Sync',sort:twinState,cell:v=>statusEl(twinState(v))},
    {id:'keys',label:'Desired keys',sort:v=>Object.keys(v.desired||{}).length,num:true,cell:v=>`${Object.keys(v.desired||{}).length} keys`},
    {id:'updated',label:'Updated',sort:v=>v.updated_at?Date.parse(v.updated_at):0,cell:v=>ago(v.updated_at)},
  ],
  actions:v=>[{label:'Set desired',admin:true,click:()=>{
    const raw=prompt('Desired twin JSON',JSON.stringify(v.desired||{mode:'auto'},null,0));
    if(raw==null)return;
    let desired;try{desired=JSON.parse(raw)}catch{toast('Invalid JSON');return}
    mutate(()=>api(`/api/v1/twins/${encodeURIComponent(v.device_id)}/desired`,{method:'PUT',body:JSON.stringify({desired})}),'Desired state updated','Update failed');
  }}]});
defineTable('routes',{host:'#routesTable',label:'routes',items:()=>D.routes,empty:['No routes yet','Create a route to forward edge topics to a durable destination.','generic',['Add a route',()=>focusField('#routeName')]],
  status:v=>v.enabled?'active':'paused',text:v=>`${v.name} ${v.topic} ${v.target_url} ${v.method||''}`,
  cols:[
    {id:'name',label:'Route',sort:v=>v.name||'',cell:v=>cellMain(v.name,v.topic)},
    {id:'status',label:'Status',sort:v=>v.enabled?'active':'paused',cell:v=>statusEl(v.enabled?'active':'paused')},
    {id:'method',label:'Method',sort:v=>v.method||'',cell:v=>v.method||'POST'},
    {id:'host',label:'Destination',sort:v=>routeHost(v),cell:v=>routeHost(v)},
  ],
  actions:v=>[{label:'Delete',admin:true,danger:true,click:async()=>{
    if(!await confirmDialog({title:`Delete route ${v.name}?`,body:'Matching events stop being forwarded to its destination.',label:'Delete route',danger:true}))return;
    mutate(()=>api(`/api/v1/routes/${encodeURIComponent(v.id)}`,{method:'DELETE'}),'Route deleted','Delete failed');
  }}]});
function routeHost(v){try{return new URL(v.target_url).host}catch{return'invalid'}}
const depStatus=v=>v.status||v.actual_state||'unknown';
defineTable('deployments',{host:'#deploymentsTable',label:'applications',items:()=>D.deployments,empty:['No edge applications deployed','Use the form above to deploy a container to a site.','generic',['Deploy an application',()=>focusField('#depSite')]],
  status:depStatus,text:v=>`${v.name} ${v.image} ${v.version} ${v.site_id} ${depStatus(v)}`,
  cols:[
    {id:'name',label:'App',sort:v=>v.name||'',cell:v=>cellMain(v.name,v.image)},
    {id:'status',label:'Status',sort:depStatus,cell:v=>statusEl(depStatus(v))},
    {id:'version',label:'Version',sort:v=>v.version||'',cell:v=>`${v.version} · desired ${v.desired_state||'running'}`},
    {id:'site',label:'Site',sort:v=>v.site_id||'',cell:v=>v.site_id||'—'},
  ],
  actions:v=>[
    {label:v.desired_state==='stopped'?'Start':'Stop',admin:true,click:()=>{
      const next=v.desired_state==='stopped'?'running':'stopped';
      mutate(()=>api(`/api/v1/deployments/${encodeURIComponent(v.id)}`,{method:'PATCH',body:JSON.stringify({desired_state:next})}),`Desired ${next}`,'Update failed');
    }},
    {label:'Delete',admin:true,danger:true,click:async()=>{
      if(!await confirmDialog({title:`Delete ${v.name}?`,body:'The application is removed from its site.',label:'Delete application',danger:true}))return;
      mutate(()=>api(`/api/v1/deployments/${encodeURIComponent(v.id)}`,{method:'DELETE'}),'Deployment deleted','Delete failed');
    }}]});
defineTable('alerts',{host:'#alertsTable',label:'alerts',items:()=>D.alerts.filter(x=>!x.resolved).slice().reverse(),empty:['No open alerts','Everything is quiet.','generic'],
  status:v=>v.severity||'unknown',text:v=>`${v.type} ${v.message} ${v.site_id||''} ${v.severity}`,
  cols:[
    {id:'type',label:'Alert',sort:v=>v.type||'',cell:v=>cellMain(v.type,v.message)},
    {id:'severity',label:'Severity',sort:v=>v.severity||'',cell:v=>statusEl(v.severity)},
    {id:'site',label:'Site',sort:v=>v.site_id||'',cell:v=>v.site_id||'control plane'},
    {id:'raised',label:'Raised',sort:v=>v.created_at?Date.parse(v.created_at):0,cell:v=>ago(v.created_at)},
  ],
  actions:v=>[{label:'Resolve',admin:true,click:()=>mutate(()=>api(`/api/v1/alerts/${encodeURIComponent(v.id)}/resolve`,{method:'POST',body:'{}'}),'Alert resolved','Resolve failed')}]});
const dlqId=v=>(v.delivery||{}).id;
defineTable('dlq',{host:'#dlqTable',label:'dead letters',items:()=>D.dlq,rowId:dlqId,rowName:v=>(v.delivery||{}).topic||dlqId(v),
  bulk:[
    {label:'Replay selected',done:'Replayed',run:v=>api(`/api/v1/deadletters/${encodeURIComponent(dlqId(v))}/replay`,{method:'POST',body:'{}'})},
    {label:'Delete selected',danger:true,done:'Deleted',
      confirm:n=>({title:`Delete ${n} dead ${n===1?'letter':'letters'}?`,body:'Their payloads and retry history are removed. This cannot be undone.',label:`Delete ${n}`,danger:true}),
      run:v=>api(`/api/v1/deadletters/${encodeURIComponent(dlqId(v))}`,{method:'DELETE'})}],
empty:['No failed deliveries','That is exactly what you want.','dlq'],
  status:()=>'failed',text:v=>{const d=v.delivery||{};return`${d.topic} ${d.event_id} ${d.site_id||''} ${d.target_url||''} ${v.reason||d.last_error||''}`},
  cols:[
    {id:'topic',label:'Delivery',sort:v=>(v.delivery||{}).topic||'',cell:v=>{const d=v.delivery||{};return cellMain(d.topic,`${d.event_id} · ${v.reason||d.last_error||'failed'}`)}},
    {id:'status',label:'Status',cell:()=>statusEl('failed')},
    {id:'attempts',label:'Attempts',sort:v=>(v.delivery||{}).attempts||0,num:true,cell:v=>{const d=v.delivery||{};return`${d.attempts||0}/${d.max_attempts||0} attempts`}},
    {id:'failed',label:'Failed',sort:v=>v.failed_at?Date.parse(v.failed_at):0,cell:v=>ago(v.failed_at)},
  ],
  actions:v=>{
    const d=v.delivery||{};
    return[
      {label:'Inspect',click:()=>inspectDLQ(v)},
      {label:'Replay',admin:true,click:()=>mutate(()=>api(`/api/v1/deadletters/${encodeURIComponent(d.id)}/replay`,{method:'POST',body:'{}'}),'Delivery replayed','Replay failed')},
      {label:'Delete',admin:true,danger:true,click:async()=>{
        if(!await confirmDialog({title:'Delete this dead letter?',body:'Its payload and retry history are removed. This cannot be undone.',label:'Delete',danger:true}))return;
        mutate(()=>api(`/api/v1/deadletters/${encodeURIComponent(d.id)}`,{method:'DELETE'}),'Dead letter deleted','Delete failed');
      }}];
  }});

/* OTA campaigns: GET /api/v1/ota/campaigns, actions POST /api/v1/ota/campaigns/{id}/{start|promote|pause|resume|abort} */
function otaCounts(c){
  const n={committed:0,failed:0,active:0,waiting:0};
  asList(c.devices).forEach(d=>{
    const s=d.state||'';
    if(s==='committed')n.committed++;
    else if(['failed','rolled-back','rollback-pending','cancelled'].includes(s))n.failed++;
    else if(!s||s==='pending')n.waiting++;
    else n.active++;
  });
  return n;
}
function otaAction(c,act,label,confirmText){
  return{label,admin:true,danger:act==='abort',click:async()=>{
    if(confirmText&&!await confirmDialog({title:confirmText,label,danger:act==='abort'}))return;
    mutate(()=>api(`/api/v1/ota/campaigns/${encodeURIComponent(c.id)}/${act}`,{method:'POST',body:'{}'}),`Campaign ${act}`,`${label} failed`);
  }};
}
defineTable('ota',{host:'#otaTable',label:'campaigns',items:()=>D.ota,empty:['No OTA campaigns','Staged rollouts appear here once a campaign is created through the API.','ota'],
  status:v=>v.status||'unknown',text:v=>`${v.name} ${v.id} ${v.status} ${(v.manifest||{}).version||''}`,
  cols:[
    {id:'name',label:'Campaign',sort:v=>v.name||'',cell:v=>cellMain(v.name,(v.manifest&&(v.manifest.version||v.manifest.name))?`${v.id} · ${v.manifest.version||v.manifest.name}`:v.id)},
    {id:'status',label:'Status',sort:v=>v.status||'',cell:v=>statusEl(v.status)},
    {id:'stage',label:'Wave',sort:v=>v.current_stage??-1,cell:v=>{
      const st=asList(v.stages),cur=v.current_stage??-1;
      const w=E('div');const pips=E('div','stage');
      st.forEach((s,i)=>pips.append(E('i',i<cur||v.status==='completed'?'done':(i===cur?'cur':''))));
      const pct=cur>=0&&st[cur]?`${st[cur].canary_percent}%`:'not started';
      w.append(pips,E('small','',cur>=0?`wave ${cur+1} of ${st.length} · ${pct}`:`${st.length} waves planned`));return w}},
    {id:'devices',label:'Devices',sort:v=>asList(v.devices).length,num:true,cell:v=>{
      const n=otaCounts(v);const t=asList(v.target_device_ids).length||asList(v.devices).length;
      const w=E('div');w.append(E('b','',`${t} targeted`),E('small','',`${n.committed} committed · ${n.active} in flight · ${n.failed} failed`));return w}},
    {id:'updated',label:'Updated',sort:v=>v.updated_at?Date.parse(v.updated_at):0,cell:v=>ago(v.updated_at)},
  ],
  actions:v=>{
    switch(v.status){
      case'draft':return[otaAction(v,'start','Start',`Start campaign ${v.name}?`)];
      case'running':return[otaAction(v,'promote','Promote',`Promote ${v.name} to the next wave?`),otaAction(v,'pause','Pause'),otaAction(v,'abort','Abort',`Abort campaign ${v.name}? Devices already updated are not rolled back by this action.`)];
      case'paused':return[otaAction(v,'resume','Resume'),otaAction(v,'abort','Abort',`Abort campaign ${v.name}?`)];
      default:return[];
    }}});

/* WAL: aggregate backlog from /api/v1/overview, per-site spool from heartbeat metrics on /api/v1/sites */
function spoolRisk(m){
  m=m||{};
  const fill=typeof m.spool_fill_ratio==='number'?m.spool_fill_ratio:null;
  const ttf=typeof m.spool_time_to_full_seconds==='number'?m.spool_time_to_full_seconds:null;
  if(fill===null&&ttf===null&&m.queue_depth===undefined)return'no data';
  if((ttf!==null&&ttf>=0&&ttf<900)||(fill!==null&&fill>=.9))return'at risk';
  if((ttf!==null&&ttf>=0&&ttf<3600)||(fill!==null&&fill>=.7))return'watch';
  return'healthy';
}
defineTable('wal',{host:'#walTable',label:'spools',items:()=>D.sites.filter(s=>!s.revoked),empty:['No site spools reported','Sites report queue depth and spool fill in their heartbeat.','wal'],
  status:v=>spoolRisk(v.metrics),text:v=>`${v.name} ${v.id} ${spoolRisk(v.metrics)}`,
  cols:[
    {id:'name',label:'Site',sort:v=>v.name||'',cell:v=>cellMain(v.name,v.id)},
    {id:'risk',label:'Spool',sort:v=>spoolRisk(v.metrics),cell:v=>statusEl(spoolRisk(v.metrics))},
    {id:'depth',label:'Queued',sort:v=>v.metrics?.queue_depth??0,num:true,cell:v=>`${v.metrics?.queue_depth??0} items / ${bytes(v.metrics?.queue_bytes||0)}`},
    {id:'fill',label:'Spool fill',sort:v=>typeof v.metrics?.spool_fill_ratio==='number'?v.metrics.spool_fill_ratio:-1,cell:v=>{
      const f=v.metrics?.spool_fill_ratio;if(typeof f!=='number')return'—';
      const w=E('div');const bar=E('div','bar');const i=E('i',f>=.9?'bad':f>=.7?'warn':'ok');i.style.setProperty('--w',`${Math.round(f*100)}%`);bar.append(i);
      bar.setAttribute('role','img');bar.setAttribute('aria-label',`${Math.round(f*100)} percent full`);
      w.append(E('small','',`${Math.round(f*100)}% full`),bar);return w}},
    {id:'ttf',label:'Time to full',sort:v=>{const t=v.metrics?.spool_time_to_full_seconds;return typeof t==='number'?(t<0?Infinity:t):Infinity},cell:v=>{
      const t=v.metrics?.spool_time_to_full_seconds;if(typeof t!=='number')return'—';return t<0?'not growing':dur(t)}},
  ]});

/* ---------- dead letter inspector ---------- */
function inspectDLQ(v){
  const d=v.delivery||{};
  const dlg=$('#inspectDlg');
  $('#inspectTitle').textContent=d.topic||'Dead letter';
  const kv=$('#inspectMeta');kv.replaceChildren();
  [['Event',d.event_id],['Site',d.site_id],['Route',d.route_id],['Target',`${d.method||'POST'} ${d.target_url||''}`],['Attempts',`${d.attempts||0} of ${d.max_attempts||0}`],['Reason',v.reason||d.last_error],['Failed',v.failed_at?`${new Date(v.failed_at).toISOString()} (${ago(v.failed_at)})`:'']]
    .forEach(([k,val])=>{if(val){kv.append(E('dt','',k),E('dd','',val))}});
  let body='';
  try{body=JSON.stringify(d.payload,null,2)}catch{body=String(d.payload)}
  $('#inspectBody').textContent=body||'(empty payload)';
  if(typeof dlg.showModal==='function')dlg.showModal();else dlg.setAttribute('open','');
}
$('#inspectClose').addEventListener('click',()=>{const d=$('#inspectDlg');if(d.close)d.close();else d.removeAttribute('open')});

/* ---------- activity log ---------- */
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]))}
function fmtTS(t){try{const d=new Date(t);return d.toISOString().replace('T',' ').replace('Z','Z')}catch{return String(t||'')}}
function renderActivity(items,host,limit){
  const h=host||$('#activityLog');
  if(!h)return;
  items=asList(items).slice().reverse();
  if(limit)items=items.slice(0,limit);
  if(!items.length){h.innerHTML='<span class="muted">No activity yet. Start nodra-sim or wait for edge heartbeats.</span>';return}
  h.innerHTML=items.map(e=>{
    const lvl=esc(e.level||'info');
    const chap=e.chapter?`<span class="chap">[${esc(e.chapter)}]</span> `:'';
    const src=e.source?`<span class="detail">${esc(e.source)}</span> `:'';
    const act=e.action?`<span class="detail">${esc(e.action)}</span> · `:'';
    let detail='';
    if(e.detail&&typeof e.detail==='object'){
      try{detail=` <span class="detail">${esc(JSON.stringify(e.detail))}</span>`}catch{}
    }
    return `<span class="log-line"><span class="ts">${esc(fmtTS(e.time))}</span> <span class="lvl-${lvl}">${lvl.toUpperCase().padEnd(7)}</span> ${chap}${src}${act}<span class="msg">${esc(e.message||'')}</span>${detail}</span>`
  }).join('');
  h.scrollTop=h.scrollHeight
}

/* ---------- fleet + WAL summaries ---------- */
function tile(cls,ico,label,value,hint){
  const t=E('article',`tile ${cls||''}`);
  t.append(icon(ico),E('small','',label),E('strong','',value),E('span','',hint||''));
  return t;
}
function renderFleet(){
  const sites=D.sites;
  const online=sites.filter(s=>s.status==='online').length;
  const offline=sites.filter(s=>s.status==='offline').length;
  const revoked=sites.filter(s=>s.revoked||s.status==='revoked').length;
  const openAlerts=D.alerts.filter(a=>!a.resolved).length;
  const live=D.ota.filter(c=>c.status==='running'||c.status==='paused').length;
  $('#fleetTiles').replaceChildren(
    tile('ok','i-online','Online',online,`of ${sites.length} sites`),
    tile(offline?'warn':'','i-off','Offline',offline,'missed the 90 s heartbeat window'),
    tile(revoked?'bad':'','i-err','Revoked',revoked,'certificates no longer trusted'),
    tile(openAlerts?'warn':'ok','i-alert','Open alerts',openAlerts,'resolve them under Apps'),
    tile('info','i-sync','Active campaigns',live,`${D.ota.length} total`));
  const grid=$('#fleetGrid');
  if(!sites.length){emptyState(grid,'No sites enrolled','Enroll an edge agent and it appears here.','sites')}
  else{
    grid.replaceChildren(...sites.map(s=>{
      const m=STATUS[String(s.status||'').toLowerCase()]||['off','i-off'];
      const c=E('div',`site-card st-${m[0]}`);
      c.append(icon(m[1]),E('b','',s.name||s.id),E('small','',`${s.version||'unknown'} · ${ago(s.last_seen)}`));
      c.title=`${s.name||s.id}: ${s.status}`;
      return c;
    }));
  }
  const vb=$('#versionBars');
  const counts={};sites.forEach(s=>{const v=s.version||'unknown';counts[v]=(counts[v]||0)+1});
  const entries=Object.entries(counts).sort((a,b)=>b[1]-a[1]);
  if(!entries.length){emptyState(vb,'No version data','Versions come from agent heartbeats.','generic')}
  else{
    const max=Math.max(...entries.map(e=>e[1]));
    vb.replaceChildren(...entries.map(([v,n])=>{
      const r=E('div','bar-row');const bar=E('div','bar');const i=E('i');i.style.setProperty('--w',`${Math.round(n/max*100)}%`);bar.append(i);
      r.append(E('span','name',v),bar,E('span','',`${n} site${n===1?'':'s'}`));return r;
    }));
  }
  renderTable('ota');
}
function renderWAL(){
  const o=D.overview||{};
  const atRisk=D.sites.filter(s=>!s.revoked&&spoolRisk(s.metrics)==='at risk').length;
  const watch=D.sites.filter(s=>!s.revoked&&spoolRisk(s.metrics)==='watch').length;
  $('#walTiles').replaceChildren(
    tile('info','i-queue','Pending deliveries',o.pending_deliveries??'—','waiting in the durable queue'),
    tile('','i-queue','Queue size',bytes(o.delivery_queue_bytes),'bytes held on disk'),
    tile(o.dead_letters?'bad':'ok','i-dlq','Dead letters',o.dead_letters??'—','exhausted their retries'),
    tile(atRisk?'bad':(watch?'warn':'ok'),'i-warn','Spools at risk',atRisk,`${watch} on watch`));
  drawSpark($('#walSpark'));
  renderTable('wal');
}
function drawSpark(host){
  host.replaceChildren();
  if(walHist.length<2){host.append(E('p','note','Collecting samples (one every 5 seconds)…'));return}
  const W=300,H=80,max=Math.max(1,...walHist),n=walHist.length;
  const pts=walHist.map((v,i)=>[i/(n-1)*W,H-6-(v/max)*(H-14)]);
  const svg=document.createElementNS(SVGNS,'svg');svg.setAttribute('viewBox',`0 0 ${W} ${H}`);svg.setAttribute('preserveAspectRatio','none');svg.setAttribute('aria-hidden','true');
  const area=document.createElementNS(SVGNS,'path');area.setAttribute('class','area');area.setAttribute('d',`M0 ${H} L${pts.map(p=>p.join(' ')).join(' L')} L${W} ${H}z`);
  const line=document.createElementNS(SVGNS,'path');line.setAttribute('class','stroke');line.setAttribute('d',`M${pts.map(p=>p.join(' ')).join(' L')}`);line.setAttribute('vector-effect','non-scaling-stroke');
  svg.append(area,line);host.append(svg);
  host.setAttribute('aria-label',`Pending deliveries over the last ${n} samples, now ${walHist[n-1]}, peak ${max}`);
}

/* ---------- connection indicator ---------- */
let lastOk=0,failing=false;
function paintLive(){
  const c=$('#liveChip'),t=$('#liveText');if(!c||!t)return;
  const secs=lastOk?Math.max(0,Math.round((Date.now()-lastOk)/1000)):0;
  let cls='',txt;
  if(demo){cls='ok';txt='Demo data'}
  else if(failing){cls='bad';txt=lastOk?`Connection lost · last update ${ago(new Date(lastOk))}`:'Connection lost · retrying'}
  else if(!lastOk){txt='Connecting…'}
  else if(document.hidden){cls='warn';txt='Paused while tab is hidden'}
  else if(secs>20){cls='warn';txt=`Stale · updated ${secs}s ago`}
  else{cls='ok';txt=`Live · updated ${secs}s ago`}
  c.className=`live ${cls}`;t.textContent=txt;
}
setInterval(paintLive,1000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!$('#appShell').hidden)refresh();paintLive()});

function fillDepSites(){
  const sel=$('#depSite');if(!sel)return;
  const cur=sel.value;
  const sites=D.sites.filter(s=>!s.revoked&&s.status!=='revoked');
  sel.replaceChildren(...[['',sites.length?'Select a site':'No sites enrolled'],...sites.map(s=>[s.id,`${s.name||s.id} · ${s.id}`])].map(([v,l])=>{const o=document.createElement('option');o.value=v;o.textContent=l;return o}));
  sel.value=sites.some(s=>s.id===cur)?cur:'';
}
/* ---------- refresh ---------- */
async function refresh(){
  if(!token&&!demo)return;
  try{
    const [o,s,d,t,r,p,a,q,act,ota]=await Promise.all([
      api('/api/v1/overview'),api('/api/v1/sites'),api('/api/v1/devices'),api('/api/v1/twins'),
      api('/api/v1/routes'),api('/api/v1/deployments'),api('/api/v1/alerts'),api('/api/v1/deadletters'),
      api('/api/v1/activity?limit=300'),
      api('/api/v1/ota/campaigns').catch(()=>[])
    ]);
    D.overview=o||{};D.sites=asList(s);D.devices=asList(d);D.twins=asList(t);D.routes=asList(r);D.deployments=asList(p);D.alerts=asList(a);D.dlq=asList(q);D.ota=asList(ota);
    if(!demo)serverDemo=D.sites.some(x=>x.metadata&&(x.metadata.sim==='true'||x.metadata.demo==='true'));
    updateDemoUI();
    fillDepSites();
    $('#sitesCount').textContent=o.sites;$('#onlineCount').textContent=o.online_sites;$('#queueCount').textContent=o.pending_deliveries;$('#dlqCount').textContent=o.dead_letters;$('#queueBytes').textContent=`${bytes(o.delivery_queue_bytes)} durable WAL`;$('#siteHint').textContent=`${o.devices} devices · ${o.twins} twins`;
    walHist.push(Number(o.pending_deliveries)||0);if(walHist.length>60)walHist.shift();
    ['sites','devices','twins','routes','deployments','alerts','dlq'].forEach(renderTable);
    renderFleet();renderWAL();
    renderActivity(act,$('#activityLog'));
    renderActivity(act,$('#liveLogPreview'),14);
    $('#fleetState').textContent=demo?'Demo data':'Connected';$('#fleetState').classList.add('ok');
    applyRoleUI();
    lastOk=Date.now();failing=false;paintLive();
  }catch(e){
    $('#fleetState').textContent='Disconnected';$('#fleetState').classList.remove('ok');
    const wasFailing=failing;failing=true;paintLive();
    if((token||demo)&&!wasFailing)toast(e instanceof TypeError?'Cannot reach the control plane. Retrying…':(e.message||'Could not load control plane'))
  }
}
let pollStarted=false;
function startPolling(){
  if(pollStarted)return;pollStarted=true;
  setInterval(()=>{if(!$('#appShell').hidden&&!document.hidden)refresh()},5000);
  setInterval(()=>{ensureFreshToken().catch(()=>{})},60*1000);
}

/* ---------- navigation ---------- */
function page(name){
  if(!PAGES.includes(name))name='overview';
  $$('[data-page]').forEach(p=>p.hidden=p.dataset.page!==name);
  $$('#navTabs button').forEach(b=>{const on=b.dataset.tab===name;b.classList.toggle('active',on);if(on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});
  history.replaceState(null,'',`${location.search}#${name}`);
  const tab=$(`#navTabs [data-tab="${name}"]`);
  document.title=name==='overview'||!tab?'Nodra — Edge runtime':`${tab.textContent.trim()} · Nodra`;
}
$$('#navTabs button').forEach(b=>b.onclick=()=>page(b.dataset.tab));
$('#signOutBtn').onclick=()=>signOut(true);
$('#refreshBtn').onclick=refresh;
const refreshLogsBtn=$('#refreshLogsBtn'); if(refreshLogsBtn) refreshLogsBtn.onclick=refresh;
$('#walToDlq').onclick=()=>page('dlq');
const seedRouteBtn=$('#seedRouteBtn');
if(seedRouteBtn) seedRouteBtn.onclick=()=>mutate(()=>api('/api/v1/routes',{method:'POST',body:JSON.stringify({name:'Telemetry webhook',topic:'factory/+/telemetry',target_url:'http://example.invalid/events',method:'POST',enabled:false,retry_max:5,timeout_seconds:5})}),'Demo route created','Could not create route');

const routeForm=$('#routeForm');
if(routeForm)routeForm.addEventListener('submit',async e=>{
  e.preventDefault();
  if(!isAdmin())return;
  try{
    await api('/api/v1/routes',{method:'POST',body:JSON.stringify({
      name:$('#routeName').value.trim(),topic:$('#routeTopic').value.trim(),target_url:$('#routeTarget').value.trim(),
      method:'POST',enabled:true,retry_max:5,timeout_seconds:10
    })});
    routeForm.reset();
    toast('Route created');
    refresh();
  }catch(ex){toast(ex.message||'Create failed')}
});

const depForm=$('#depForm');
if(depForm)depForm.addEventListener('submit',async e=>{
  e.preventDefault();
  if(!isAdmin())return;
  try{
    await api('/api/v1/deployments',{method:'POST',body:JSON.stringify({
      site_id:$('#depSite').value.trim(),name:$('#depName').value.trim(),version:$('#depVersion').value.trim(),image:$('#depImage').value.trim(),
      desired_state:$('#depDesired').value||'running'
    })});
    depForm.reset();
    toast('Deployment created');
    refresh();
  }catch(ex){toast(ex.message||'Create failed')}
});

/* ---------- global search: press / to focus; results jump to the page with its filter applied ---------- */
const SEARCH_KINDS=[
  ['Site','sites','sites',()=>D.sites,v=>[v.name,v.id],v=>v.status],
  ['Device','devices','devices',()=>D.devices,v=>[v.name,v.id],v=>v.protocol],
  ['Twin','devices','twins',()=>D.twins,v=>[v.device_id,''],v=>twinState(v)],
  ['Route','streams','routes',()=>D.routes,v=>[v.name,v.topic],v=>routeHost(v)],
  ['App','apps','deployments',()=>D.deployments,v=>[v.name,v.image],v=>v.site_id],
  ['Alert','apps','alerts',()=>D.alerts.filter(a=>!a.resolved),v=>[v.type,v.message],v=>v.severity],
  ['Campaign','fleet','ota',()=>D.ota,v=>[v.name,v.id],v=>v.status],
  ['Dead letter','dlq','dlq',()=>D.dlq,v=>{const d=v.delivery||{};return[d.topic,d.event_id]},v=>v.reason||''],
];
const sInput=$('#globalSearch'), sList=$('#searchResults');
let sHits=[], sIdx=-1;
function searchHits(q){
  const needle=q.trim().toLowerCase();if(!needle)return[];
  const out=[];
  SEARCH_KINDS.forEach(([kind,pg,tbl,items,label,sub])=>{
    items().forEach(v=>{
      const [a,b]=label(v);
      const hay=`${a||''} ${b||''} ${sub(v)||''}`.toLowerCase();
      if(needle.split(/\s+/).every(t=>hay.includes(t)))out.push({kind,pg,tbl,label:a||b||'(unnamed)',sub:String(sub(v)||b||'')});
    });
  });
  return out;
}
function renderSearch(){
  const q=sInput.value;
  sHits=searchHits(q).slice(0,12);sIdx=sHits.length?0:-1;
  sList.replaceChildren();
  if(!q.trim()){sList.hidden=true;sInput.setAttribute('aria-expanded','false');sInput.removeAttribute('aria-activedescendant');return}
  if(!sHits.length){const li=E('li','none','No matches');li.setAttribute('role','option');sList.append(li)}
  sHits.forEach((h,i)=>{
    const li=E('li');li.id=`sr-${i}`;li.setAttribute('role','option');li.setAttribute('aria-selected',String(i===sIdx));
    li.append(E('span','kind',h.kind),E('span','',h.label),E('span','sub',h.sub));
    li.addEventListener('mousedown',e=>{e.preventDefault();pickHit(i)});
    sList.append(li);
  });
  sList.hidden=false;sInput.setAttribute('aria-expanded','true');
  if(sIdx>=0)sInput.setAttribute('aria-activedescendant','sr-0');
}
function moveHit(d){
  if(!sHits.length)return;
  sIdx=(sIdx+d+sHits.length)%sHits.length;
  [...sList.children].forEach((li,i)=>li.setAttribute('aria-selected',String(i===sIdx)));
  sInput.setAttribute('aria-activedescendant',`sr-${sIdx}`);
  sList.children[sIdx].scrollIntoView({block:'nearest'});
}
function pickHit(i){
  const h=sHits[i];if(!h)return;
  page(h.pg);
  const s=tstate(h.tbl);s.q=h.label;s.status='';
  renderTable(h.tbl);
  sInput.value='';renderSearch();sInput.blur();
  const host=$(TBL[h.tbl].host);if(host)host.scrollIntoView({block:'center',behavior:'smooth'});
}
sInput.addEventListener('input',renderSearch);
sInput.addEventListener('focus',()=>{if(sInput.value)renderSearch()});
sInput.addEventListener('blur',()=>{sList.hidden=true;sInput.setAttribute('aria-expanded','false')});
sInput.addEventListener('keydown',e=>{
  if(e.key==='ArrowDown'){e.preventDefault();moveHit(1)}
  else if(e.key==='ArrowUp'){e.preventDefault();moveHit(-1)}
  else if(e.key==='Enter'){e.preventDefault();pickHit(sIdx)}
  else if(e.key==='Escape'){sInput.value='';renderSearch();sInput.blur()}
});
document.addEventListener('keydown',e=>{
  if(e.key!=='/'||e.ctrlKey||e.metaKey||e.altKey)return;
  const t=e.target,tag=(t&&t.tagName)||'';
  if(tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT'||(t&&t.isContentEditable))return;
  if($('#appShell').hidden)return;
  e.preventDefault();sInput.focus();sInput.select();
});

/* ---------- first-run tour ---------- */
const TOUR=[
  {t:'Everything at a glance',b:'Overview shows sites, heartbeats, the delivery queue and live activity. It refreshes every few seconds.',page:'overview',sel:'.stat-grid'},
  {t:'Fleet and WAL',b:'Fleet shows site health, version spread and staged OTA campaigns. WAL shows what is queued, how fast spools fill, and when they would run out.',page:'fleet',sel:'#navTabs [data-tab="fleet"]'},
  {t:'Search and filters',b:'Press / to search every table at once. Each table has its own filter, status menu, sortable columns and saved views.',page:'fleet',sel:'.search'},
  {t:'Theme and demo data',b:'Switch between light, dark and system themes here. The Demo data switch loads fixtures in this browser without touching the control plane.',page:'overview',sel:'.nav-tools .theme-toggle'},
];
let tourIdx=0, tourFocus=null;
function clearTourFocus(){if(tourFocus){tourFocus.classList.remove('tour-focus');tourFocus=null}}
function showTourStep(i){
  tourIdx=Math.max(0,Math.min(TOUR.length-1,i));
  const s=TOUR[tourIdx];
  page(s.page);clearTourFocus();
  const el=$(s.sel);if(el){el.classList.add('tour-focus');tourFocus=el}
  $('#tourStep').textContent=`Step ${tourIdx+1} of ${TOUR.length}`;
  $('#tourTitle').textContent=s.t;$('#tourBody').textContent=s.b;
  $('#tourBack').disabled=tourIdx===0;
  $('#tourNext').textContent=tourIdx===TOUR.length-1?'Done':'Next';
  $('#tour').hidden=false;
}
function hideTour(remember=true){
  clearTourFocus();
  const t=$('#tour');if(t)t.hidden=true;
  if(remember)LS.set('nodra_tour_done','1');
}
function maybeStartTour(){
  if(LS.get('nodra_tour_done')==='1'||!$('#tour').hidden)return;
  if(new URLSearchParams(location.search).get('notour')==='1')return;
  setTimeout(()=>{if(!$('#appShell').hidden&&LS.get('nodra_tour_done')!=='1')showTourStep(0)},700);
}
$('#tourNext').addEventListener('click',()=>{tourIdx>=TOUR.length-1?hideTour():showTourStep(tourIdx+1)});
$('#tourBack').addEventListener('click',()=>showTourStep(tourIdx-1));
$('#tourSkip').addEventListener('click',()=>hideTour());
$('#tourBtn').addEventListener('click',()=>showTourStep(0));
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#tour').hidden&&document.activeElement!==sInput)hideTour()});

/* ---------- OIDC redirect ---------- */
function consumeOIDCRedirect(){
  const hash=location.hash;
  if(!hash.includes('oidc_token='))return;
  const params=new URLSearchParams(hash.slice(1));
  const t=params.get('oidc_token');
  if(t){
    persistSession(t,params.get('role')||'admin',params.get('expires_at')||'');
  }
  history.replaceState(null,'',location.pathname+location.search);
}

/* ---------- demo fixtures and fake API (client-side only) ---------- */
let DEMO=null;
function demoReset(){
  const now=Date.now(), iso=ms=>new Date(now-ms).toISOString(), min=60e3, hr=3600e3;
  const names=['Alpha Foundry','Bravo Cold Chain','Charlie Mine','Delta Grid','Echo Port','Foxtrot Plant','Golf Cannery','Hotel Depot'];
  const vers=['0.2.2','0.2.2','0.2.2','0.2.1','0.2.2','0.2.1','0.2.0','0.2.2'];
  const sites=names.map((n,i)=>{
    const off=i===6, rev=i===7;
    const fill=[.12,.31,.84,.22,.05,.93,.4,0][i], ttf=[-1,-1,2400,-1,-1,420,-1,undefined][i];
    return{id:`site-demo-${i+1}`,name:n,status:rev?'revoked':off?'offline':'online',version:vers[i],last_seen:iso(rev?9*hr:off?26*min:(i+1)*4e3),created_at:iso(30*24*hr),revoked:rev,
      metadata:{demo:'true'},metrics:rev?{}:{queue_depth:[2,14,188,5,0,964,41,0][i],queue_bytes:[2048,21e3,310e3,7e3,0,1.9e6,64e3,0][i],spool_fill_ratio:fill,spool_time_to_full_seconds:ttf}};
  });
  const protos=['mqtt','modbus','opcua','mqtt','sparkplug','modbus'];
  const devices=Array.from({length:14},(_,i)=>({id:`dev-demo-${i+1}`,site_id:sites[i%6].id,name:['PLC','Chiller','Gateway','Press','Pump','Meter','Valve'][i%7]+` ${String.fromCharCode(65+i)}`,protocol:protos[i%6],status:i===9?'offline':'online',last_seen:iso(i===9?40*min:(i+2)*5e3)}));
  const twins=devices.slice(0,10).map((d,i)=>({device_id:d.id,site_id:d.site_id,desired:{mode:'auto',setpoint:40+i},reported:{mode:'auto'},desired_version:i%4===0?5:4,reported_version:4,updated_at:iso(i*3*min)}));
  const routes=[['MES telemetry','factory/+/telemetry','https://mes.example.com/events',true],['Alarm bridge','site/+/alarm','https://alerts.example.com/hook',true],['AI features','plant/+/features','https://ai.example.com/ingest',true],['Archive (paused)','archive/#','https://archive.example.com/put',false]]
    .map((r,i)=>({id:`route-demo-${i+1}`,name:r[0],topic:r[1],target_url:r[2],enabled:r[3],method:'POST',retry_max:5,timeout_seconds:10,created_at:iso(9*hr)}));
  const deployments=[['vision-qc','ghcr.io/example/vision:1.4.2','1.4.2',0,'running'],['opc-bridge','ghcr.io/example/opc-bridge:2.0.1','2.0.1',1,'running'],['anomaly-detect','ghcr.io/example/anomaly:0.9.0','0.9.0',2,'syncing'],['historian','ghcr.io/example/historian:3.1.0','3.1.0',3,'running'],['label-print','ghcr.io/example/label:1.0.0','1.0.0',5,'failed'],['demo-app-h','ghcr.io/example/demo:1.0','1.0.0',6,'stopped']]
    .map((d,i)=>({id:`dep-demo-${i+1}`,site_id:sites[d[3]].id,name:d[0],image:d[1],version:d[2],status:d[4],desired_state:d[4]==='stopped'?'stopped':'running',actual_state:d[4],created_at:iso(8*hr),updated_at:iso(i*min)}));
  const alerts=[['spool_filling','Spool at 93% and growing on Foxtrot Plant','high',5,12],['site_offline','Golf Cannery missed heartbeats for 26 minutes','medium',6,26],['cert_expiring','Site certificate expires in 12 days','low',2,180],['deployment_failed','label-print failed health checks','high',5,50]]
    .map((a,i)=>({id:`alert-demo-${i+1}`,type:a[0],message:a[1],severity:a[2],site_id:sites[a[3]].id,resolved:false,created_at:iso(a[4]*min)}));
  const dlq=[['factory/line1/telemetry','HTTP 503 from target'],['site/echo/alarm','connection refused'],['plant/f/features','timeout after 10s'],['factory/line4/telemetry','HTTP 502 from target'],['archive/foxtrot','TLS handshake failed']]
    .map((r,i)=>({failed_at:iso((i+1)*17*min),reason:r[1],delivery:{id:`del-demo-${i+1}`,route_id:routes[i%3].id,event_id:`evt-${1000+i*37}`,site_id:sites[i%6].id,topic:r[0],target_url:routes[i%3].target_url,method:'POST',attempts:5,max_attempts:5,last_error:r[1],payload:{device:devices[i].id,temperature:20+i*1.7,unit:'C',ts:iso((i+1)*17*min)},headers:{'content-type':'application/json'}}}));
  const camp=(id,name,status,cur,devs)=>({id,name,status,current_stage:cur,stages:[{canary_percent:10},{canary_percent:50},{canary_percent:100}],manifest:{version:'0.2.3'},failure_threshold_percent:20,target_device_ids:devs.map(d=>d[0]),devices:devs.map(d=>({device_id:d[0],site_id:'site-demo-1',stage:d[2]||0,state:d[1]})),created_at:iso(5*hr),updated_at:iso(10*min)});
  const ota=[
    camp('ota-demo-1','Runtime 0.2.3 canary','running',1,[['dev-demo-1','committed'],['dev-demo-2','committed'],['dev-demo-3','downloading'],['dev-demo-4','verifying'],['dev-demo-5','pending'],['dev-demo-6','pending'],['dev-demo-7','failed']]),
    camp('ota-demo-2','Gateway firmware 5.1','draft',-1,[['dev-demo-8',''],['dev-demo-9','']]),
    camp('ota-demo-3','Runtime 0.2.2','completed',2,[['dev-demo-1','committed'],['dev-demo-2','committed'],['dev-demo-3','committed']]),
  ];
  const lines=['heartbeat','telemetry','twin sync','route delivered','enroll'];
  const activity=Array.from({length:30},(_,i)=>({time:iso((30-i)*7e3),level:i%11===0?'warn':i%7===0?'ok':'info',chapter:['A','B','C','D','E','F'][i%6],source:'nodra-sim',action:lines[i%5],message:`${sites[i%6].name}: ${lines[i%5]} accepted`,detail:i%3===0?{queue:i%5}:undefined}));
  DEMO={sites,devices,twins,routes,deployments,alerts,dlq,ota,activity,pending:23};
}
function demoOverview(){
  const s=DEMO.sites;
  return{sites:s.length,online_sites:s.filter(x=>x.status==='online').length,devices:DEMO.devices.length,twins:DEMO.twins.length,routes:DEMO.routes.length,deployments:DEMO.deployments.length,open_alerts:DEMO.alerts.filter(a=>!a.resolved).length,pending_deliveries:DEMO.pending,delivery_queue_bytes:DEMO.pending*5120,dead_letters:DEMO.dlq.length,events:48210};
}
async function demoApi(path,opt={}){
  if(!DEMO)demoReset();
  const m=(opt.method||'GET').toUpperCase();
  let body={};try{body=opt.body?JSON.parse(opt.body):{}}catch{}
  const p=path.split('?')[0].replace(/^\/api\/v1\//,'');
  const seg=p.split('/').map(decodeURIComponent);
  if(m==='GET'){
    switch(seg[0]){
      case'overview':DEMO.pending=Math.max(0,DEMO.pending+Math.round((Math.random()-.45)*4));return demoOverview();
      case'sites':return DEMO.sites;case'devices':return DEMO.devices;case'twins':return DEMO.twins;case'routes':return DEMO.routes;
      case'deployments':return DEMO.deployments;case'alerts':return DEMO.alerts;case'deadletters':return DEMO.dlq;
      case'activity':return DEMO.activity;
      case'ota':return DEMO.ota;
      case'auth':return{authenticated:true,user:{role:'admin'}};
    }
    return[];
  }
  const find=(list,key,id)=>list.find(x=>(key?key(x):x.id)===id);
  if(seg[0]==='sites'&&seg[2]==='revoke'){const s=find(DEMO.sites,0,seg[1]);if(s){s.revoked=true;s.status='revoked'}}
  else if(seg[0]==='twins'&&seg[2]==='desired'){const t=find(DEMO.twins,x=>x.device_id,seg[1]);if(t){t.desired=body.desired||{};t.desired_version++;t.updated_at=new Date().toISOString()}}
  else if(seg[0]==='routes'){
    if(m==='DELETE')DEMO.routes=DEMO.routes.filter(x=>x.id!==seg[1]);
    else DEMO.routes.push({id:`route-demo-${Date.now()}`,created_at:new Date().toISOString(),...body});
  }
  else if(seg[0]==='deployments'){
    if(m==='DELETE')DEMO.deployments=DEMO.deployments.filter(x=>x.id!==seg[1]);
    else if(m==='PATCH'){const d=find(DEMO.deployments,0,seg[1]);if(d){d.desired_state=body.desired_state;d.status=body.desired_state==='stopped'?'stopped':'running'}}
    else DEMO.deployments.push({id:`dep-demo-${Date.now()}`,status:'syncing',created_at:new Date().toISOString(),updated_at:new Date().toISOString(),...body});
  }
  else if(seg[0]==='alerts'&&seg[2]==='resolve'){const a=find(DEMO.alerts,0,seg[1]);if(a)a.resolved=true}
  else if(seg[0]==='deadletters'){
    const was=DEMO.dlq.length;DEMO.dlq=DEMO.dlq.filter(x=>x.delivery.id!==seg[1]);
    if(seg[2]==='replay'&&DEMO.dlq.length<was)DEMO.pending++;
  }
  else if(seg[0]==='ota'&&seg[1]==='campaigns'){
    const c=find(DEMO.ota,0,seg[2]);
    if(c){
      const act=seg[3];
      if(act==='start'){c.status='running';c.current_stage=0}
      else if(act==='promote'&&c.current_stage<c.stages.length-1)c.current_stage++;
      else if(act==='pause')c.status='paused';
      else if(act==='resume')c.status='running';
      else if(act==='abort')c.status='aborted';
      c.updated_at=new Date().toISOString();
    }
  }
  return{};
}

/* ---------- boot ---------- */
(async()=>{
  consumeOIDCRedirect();
  if(demo)demoReset();
  const ok=await ensureSession();
  if(!ok)fillLoginContext();
  const initial=location.hash.slice(1);
  if(PAGES.includes(initial))page(initial);
  if(ok)await refresh();
})();
