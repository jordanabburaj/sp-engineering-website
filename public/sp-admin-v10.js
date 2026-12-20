// SP Engineering admin V10. The server owns authentication, authorisation and review state.
(() => {
'use strict';
const $ = id => document.getElementById(id);
const api = '/admin/api/reviews';
const loginPage = '/admin-login.html';
const deskPage = '/admin-reviews.html';
const navigate = url => location.replace(url);
const transport = (url, options) => fetch(url, options);
let leaving = false;
function leave(url) {
  leaving = true;
  if ($('desk')) {
    $('desk').hidden = true;
    $('reviewList').replaceChildren();
    $('confirm').close();
    $('notice').hidden = true;
  }
  navigate(url);
}
async function request(url,method='GET',body) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(),20000);
  try {
    const options={method,credentials:'same-origin',cache:'no-store',signal:controller.signal};
    if(body){options.headers={'Content-Type':'application/json'};options.body=JSON.stringify(body)}
    const res = await transport(url,options);
    if(res.status===401 && url!=='/admin/login'){
      leave(loginPage);
      throw new Error('Please sign in again.');
    }
    let data;
    try { data = await res.json() } catch { throw new Error('The server did not return a valid response. Please try again.') }
    if(!res.ok || !data?.success){
      const fallback=res.status===429?'Too many attempts. Please try again later.':'Request failed. Please try again.';
      throw new Error(typeof data?.error==='string' ? data.error : fallback);
    }
    return data;
  } catch(error) {
    if(error.name==='AbortError' || error instanceof TypeError)throw new Error('Could not reach the server. Check your connection.');
    throw error;
  } finally {clearTimeout(timer)}
}

if($('adminLoginForm')){
  const button=$('loginButton'), error=$('loginError'), password=$('password'), toggle=$('passwordToggle');
  function showPassword(visible){
    password.type=visible?'text':'password';
    toggle.setAttribute('aria-pressed',String(visible));
    toggle.setAttribute('aria-label',visible?'Hide password':'Show password');
  }
  toggle.addEventListener('click',()=>showPassword(password.type==='password'));
  window.addEventListener('pagehide',()=>{password.value='';showPassword(false)});
  window.addEventListener('pageshow',event=>{if(event.persisted)location.reload()});
  $('adminLoginForm').addEventListener('submit',async event=>{
    event.preventDefault();
    if(button.disabled || leaving)return;
    error.hidden=true;button.disabled=true;
    button.querySelector('span').textContent='Signing in…';
    try{
      await request('/admin/login','POST',{username:$('username').value,password:password.value});
      password.value='';showPassword(false);leave(deskPage);
    }catch(e){
      error.textContent=e.message;error.hidden=false;showPassword(false);
      button.disabled=false;button.querySelector('span').textContent='Sign in';
      password.focus();
    }
  });
  return;
}

const statuses=['all','pending','approved','rejected'];
const labels={pending:'Pending',approved:'Approved',rejected:'Rejected'};
const decisions={
  approve:['Approve','This review will appear on the public website.'],
  reject:['Reject','This review will stay off the website and move to Rejected.'],
  delete:['Delete','This permanently removes the review. You cannot undo this action.']
};
const pageSize=8;
const statusButtons=[...$('stats').querySelectorAll('button')];
const dateFormat=new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Kolkata'});
const list=$('reviewList'), dialog=$('confirm'), search=$('query'), rating=$('rating'), sort=$('sort');
let records=[], selected='all', page=1, busy=false, decision=null, noticeTimer, loaded=false;
function lock(value) {
  busy=value;
  $('refresh').disabled=$('logoutButton').disabled=value;
  for(const field of [...statusButtons,search,rating,sort])field.disabled=!loaded;
  list.setAttribute('aria-busy',String(value));
  list.querySelectorAll('button').forEach(b=>b.disabled=value);
}
function message(text) {
  clearTimeout(noticeTimer);
  $('notice').textContent=text;$('notice').hidden=false;
  noticeTimer=setTimeout(()=>$('notice').hidden=true,3400);
}
function focusResults() {
  $('results').tabIndex=-1;
  $('results').focus({preventScroll:true});
  $('results').scrollIntoView({block:'nearest'});
}
function makeCard(r) {
  const card=$('review').content.firstElementChild.cloneNode(true);
  const find=s=>card.querySelector(s);
  const names=r.name.trim().split(/\s+/);
  find('.avatar').textContent=(Array.from(names[0])[0]||'')+(names.length>1?Array.from(names.at(-1))[0]||'':'');
  find('.avatar').textContent=find('.avatar').textContent.toLocaleUpperCase();
  find('h2').textContent=r.name;
  const date=new Date(r.createdAt);
  const time=find('time');
  if(Number.isFinite(date.getTime())){time.dateTime=date.toISOString();time.textContent=dateFormat.format(date)}
  else time.textContent='Date unavailable';
  find('.stars').textContent='★'.repeat(r.rating)+'☆'.repeat(5-r.rating);
  find('.stars').setAttribute('aria-label',r.rating+' out of 5 stars');
  find('.badge').textContent=labels[r.status];find('.badge').classList.add(r.status);
  find('.feedback').textContent=r.feedback;
  card.querySelectorAll('[data-action]').forEach(b=>{
    const action=b.dataset.action;
    b.hidden=action!=='delete' && r.status!=='pending';
    b.disabled=busy;
    b.setAttribute('aria-label',decisions[action][0]+' review by '+r.name);
    b.addEventListener('click',()=>ask(r,action));
  });
  return card;
}
function filterReviews(rows,status,query,stars,order){
  const term=query.trim().toLocaleLowerCase();
  const matches=rows.filter(r=>(status==='all'||r.status===status) &&
    (!stars||r.rating===Number(stars)) &&
    (!term || r.name.toLocaleLowerCase().includes(term) || r.feedback.toLocaleLowerCase().includes(term)));
  return matches.sort((a,b)=>{
    const delta=(Date.parse(b.createdAt)||0)-(Date.parse(a.createdAt)||0);
    if(order==='high')return b.rating-a.rating||delta;
    if(order==='low')return a.rating-b.rating||delta;
    return order==='old'?-delta:delta;
  });
}
function render() {
  if(!loaded){
    list.replaceChildren();
    $('paging').hidden=$('clear').hidden=true;
    $('average').textContent='';
    for(const status of statuses)$(status+'Count').textContent='—';
    $('results').textContent='Unable to load reviews';
    return;
  }
  for(const button of statusButtons){
    const status=button.dataset.filter;
    button.setAttribute('aria-pressed',String(selected===status));
    $(status+'Count').textContent=String(status==='all'?records.length:records.filter(r=>r.status===status).length);
  }
  const matches=filterReviews(records,selected,search.value,rating.value,sort.value);
  const n=matches.length, last=Math.max(1,Math.ceil(n/pageSize));
  page=Math.min(page,last);
  const start=(page-1)*pageSize;
  $('results').textContent=n>pageSize?(start+1)+'–'+Math.min(start+pageSize,n)+' of '+n+' reviews':n+(n===1?' review':' reviews');
  $('average').textContent=n?(matches.reduce((sum,r)=>sum+r.rating,0)/n).toFixed(1)+' / 5 average':'';
  $('clear').hidden=selected==='all'&&!search.value&&!rating.value&&sort.value==='new';
  $('paging').hidden=last===1;
  $('prev').disabled=page===1;$('next').disabled=page===last;
  $('pageNumber').textContent=page+' of '+last;
  list.replaceChildren(...matches.slice(start,start+pageSize).map(makeCard));
  if(!n){
    const empty=document.createElement('div'), title=document.createElement('strong');
    empty.className='empty';
    title.textContent=records.length?'No matching reviews':'No reviews yet';
    empty.append(title,records.length?'Try another search or clear your filters.':'New submissions will appear here for approval.');
    list.append(empty);
  }
}
function resetPage(){page=1;render()}
for(const button of statusButtons)button.addEventListener('click',()=>{selected=button.dataset.filter;resetPage()});
search.addEventListener('input',resetPage);
for(const field of [rating,sort])field.addEventListener('change',resetPage);
$('clear').addEventListener('click',()=>{search.value=rating.value='';sort.value='new';selected='all';resetPage();search.focus()});
$('prev').addEventListener('click',()=>{if(page>1){page--;render();focusResults()}});
$('next').addEventListener('click',()=>{page++;render();focusResults()});
function showFailure(text){
  $('failure').hidden=false;$('failure').textContent=text;
  $('failure').scrollIntoView({block:'nearest'});
}
function validateRows(rows){
  if(!Array.isArray(rows)||rows.some(r=>!r || typeof r._id!=='string' || !r._id ||
    typeof r.name!=='string'||typeof r.feedback!=='string'||!Object.hasOwn(labels,r.status) ||
    !Number.isInteger(r.rating)||r.rating<1||r.rating>5))throw new Error('Unexpected review data. Refresh to try again.');
  return rows;
}
async function refresh(){
  if(busy||leaving)return;
  lock(true);$('failure').hidden=true;
  $('updated').textContent='Refreshing…';
  try{
    const data=await request(api);
    records=validateRows(data.reviews);loaded=true;
    render();
    $('updated').textContent='Updated '+new Date().toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit'});
  }catch(e){
    if(leaving)return;
    records=[];loaded=false;render();
    $('updated').textContent='';
    showFailure(e.message+' Select Refresh to retry.');
  }finally{
    if(!leaving){$('loading').hidden=true;$('desk').hidden=false;lock(false)}
  }
}
function ask(r,action){
  if(busy||dialog.open||!Object.hasOwn(decisions,action)||(r.status!=='pending'&&action!=='delete'))return;
  decision={r,action};
  const [verb,description]=decisions[action];
  $('question').textContent=verb+' this review?';
  $('effect').textContent=description;
  $('who').textContent=r.name+' · '+r.rating+'/5';
  $('quote').textContent=r.feedback;
  $('proceed').textContent=verb+' review';
  $('proceed').classList.toggle('danger',action!=='approve');
  dialog.showModal();$('cancel').focus();
}
$('cancel').addEventListener('click',()=>{decision=null;dialog.close()});
dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();else decision=null});
$('proceed').addEventListener('click',async()=>{
  if(busy||!decision||!dialog.open)return;
  const {r,action}=decision;
  decision=null;lock(true);
  $('cancel').disabled=$('proceed').disabled=true;
  $('proceed').textContent='Saving…';
  $('failure').hidden=true;
  const deleting=action==='delete';
  const url=api+'/'+encodeURIComponent(r._id)+(deleting?'':'/'+action);
  let failure='';
  try{
    await request(url,deleting?'DELETE':'PATCH');
    message('Review '+({approve:'approved',reject:'rejected',delete:'deleted'})[action]+'.');
  }catch(e){failure=e.message}
  finally{
    dialog.close();
    $('cancel').disabled=$('proceed').disabled=false;
    lock(false);
  }
  if(leaving)return;
  await refresh();
  if(leaving)return;
  if(failure)showFailure('Change could not be confirmed. '+failure+' Check the current status before retrying.');
  else focusResults();
});
$('refresh').addEventListener('click',refresh);
$('logoutButton').addEventListener('click',async()=>{
  if(busy||leaving)return;
  lock(true);
  try{await request('/admin/logout','POST');leave(loginPage)}
  catch(e){if(!leaving){lock(false);showFailure('Sign out failed. '+e.message)}}
});
window.addEventListener('pagehide',()=>{
  $('desk').hidden=true;list.replaceChildren();records=[];
  dialog.close();$('who').textContent=$('quote').textContent='';search.value='';
});
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload()});
refresh();
})();
