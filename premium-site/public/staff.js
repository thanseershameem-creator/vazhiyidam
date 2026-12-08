const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const escape = value => String(value ?? '').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = amount => '₹' + (amount/100).toLocaleString('en-IN');
const names = {requested:'Awaiting acceptance',accepted:'Accepted',preparing:'Preparing',ready:'Ready for pickup',out_for_delivery:'Out for delivery',completed:'Completed',cancelled:'Cancelled'};
const nextStates = {requested:['accepted','cancelled'],accepted:['preparing','cancelled'],preparing:['ready','out_for_delivery','cancelled'],ready:['completed','cancelled'],out_for_delivery:['completed','cancelled'],completed:[],cancelled:[]};
let view = 'active';
let rows = [];
let cursor = null;
let catalog;
let signedIn = false;
let loading = false;
let busy = false;
async function api(path, options={}) {
 const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),10000);
 try {
  const response=await fetch('/api/'+path,{...options,signal:controller.signal,headers:{'Content-Type':'application/json'},credentials:'same-origin'});
  const result=await response.json().catch(()=>({}));
  if(!response.ok) { const error=new Error(result.error||'The service could not be reached.');error.status=response.status;throw error; }
  return result;
 } catch(error) {
  if(error.name==='AbortError') throw new Error('The connection timed out. Refresh to check the saved order before retrying.');
  throw error;
 } finally { clearTimeout(timer); }
}
function showError(message='') { $('#staff-error').textContent=message;$('#staff-error').hidden=!message; }
function auth(value) {
 signedIn=value;$('#staff-login').hidden=value;$('#staff-dashboard').hidden=!value;$('#staff-logout').hidden=!value;
}
function renderOrders() {
 $('#order-queue').innerHTML=rows.map(order=>{
  const closed=['completed','cancelled'].includes(order.status);
  const choices=nextStates[order.status].filter(status=>!(status==='ready'&&order.fulfillment==='delivery')&&!(status==='out_for_delivery'&&order.fulfillment!=='delivery'));
  return `<article class="desk-order"><div class="desk-order-head"><span class="order-status">${escape(names[order.status])}</span><h2>${escape(order.reference)}</h2><small>${new Date(order.created_at).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'})} IST</small></div><div class="desk-order-body"><p><strong>${escape(order.name)}</strong> · ${escape(order.fulfillment)}</p><p><a href="tel:${escape(order.phone)}">${escape(order.phone)}</a></p>${order.address?`<p>${escape(order.address)}</p>`:''}<ul>${order.items.map(item=>`<li>${item.quantity} × ${escape(item.name)} · ${money(item.price*item.quantity)}</li>`).join('')}</ul>${order.notes?`<p>Customer note: ${escape(order.notes)}</p>`:''}<p><strong>Total ${money(order.total ?? order.subtotal-order.discount)}</strong>${order.delivery_fee==null?' + delivery fee to confirm':''}</p>${order.discount?`<p>Rewards discount ${money(order.discount)} (${order.redeemed_points} points)</p>`:''}<p>${order.paid?'Payment confirmed':'Payment pending'} · ${escape(order.payment.toUpperCase())}</p>${order.estimate?`<p>Timing: ${escape(order.estimate)}</p>`:''}${closed?'':`<form data-order-form="${order.id}"><label class="field">Order status<select name="status">${[order.status,...choices].map(status=>`<option value="${status}">${escape(names[status])}</option>`).join('')}</select></label>${order.fulfillment==='delivery'&&order.status==='requested'?'<label class="choice-label"><input name="areaConfirmed" type="checkbox" required> Address verified within 5 km</label>':''}<label class="field">Expected timing for the customer<input name="estimate" maxlength="100" value="${escape(order.estimate)}" placeholder="e.g. ready in 20 minutes"></label><label class="choice-label"><input name="paid" type="checkbox" ${order.paid?'checked disabled':''}> Payment received and verified</label><button class="button gold" type="submit">Save order update</button></form>`}</div></article>`;
 }).join('') || '<p class="empty-state">There are no orders in this view.</p>';
 $('#more-orders').hidden=!cursor;
}
async function queue(append=false) {
 if(loading || busy || view==='menu') return;
 loading=true;
 try {
  const data=await api('staff/orders?view='+view+(append&&cursor?'&cursor='+encodeURIComponent(cursor):''));
  rows=append?[...rows,...data.orders]:data.orders;cursor=data.cursor;auth(true);renderOrders();
  $('#staff-live').textContent='Showing '+rows.length+' '+(view==='active'?'active orders':'saved orders')+(cursor?' · more available':'')+' · updated '+new Date().toLocaleTimeString('en-IN');
  showError();
 } catch(error) { if(error.status===401) auth(false);showError(error.message); }
 finally { loading=false; }
}
function renderMenu() {
 $('#menu-editor').innerHTML=catalog.items.map(item=>`<form class="menu-editor-row" data-menu-form="${item.id}"><div><h3>${escape(item.name)}</h3><small>${escape(item.ml)}</small></div><label class="field">Price (₹)<input name="price" type="number" min="0" max="100000" step="0.01" value="${item.price==null?'':item.price/100}" placeholder="Price on request"></label><label><input name="available" type="checkbox" ${item.available?'checked':''}> Available today</label><button class="button outline" type="submit">Save</button></form>`).join('');
}
$('#login-form').addEventListener('submit',async event=>{
 event.preventDefault();const form=event.currentTarget;const button=form.querySelector('button');button.disabled=true;showError();
 try { await api('staff/login',{method:'POST',body:JSON.stringify({password:form.elements.password.value})});form.reset();auth(true);await queue(); }
 catch(error){showError(error.message);}finally{button.disabled=false;}
});
$('#staff-logout').addEventListener('click',async()=>{
 try {await api('staff/logout',{method:'POST',body:'{}'});auth(false);rows=[];$('#order-queue').replaceChildren();showError();}catch(error){showError(error.message);}
});
$('#refresh-queue').addEventListener('click',()=>queue());
$('#more-orders').addEventListener('click',()=>queue(true));
$('.desk-tabs').addEventListener('click',async event=>{
 const button=event.target.closest('[data-view]');if(!button)return;
 view=button.dataset.view;$$('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
 $('#staff-menu').hidden=view!=='menu';$('#order-queue').hidden=view==='menu';$('#more-orders').hidden=true;
 if(view==='menu'){
  try{catalog=await api('catalog');renderMenu();$('#staff-live').textContent='Menu availability and prices';showError();}catch(error){showError(error.message);}
 }else queue();
});
$('#order-queue').addEventListener('submit',async event=>{
 const form=event.target.closest('[data-order-form]');if(!form)return;event.preventDefault();
 const order=rows.find(order=>order.id===form.dataset.orderForm);const button=form.querySelector('button');button.disabled=true;busy=true;showError();
 const data={version:order.version,status:form.elements.status.value,paid:Boolean(form.elements.paid.checked),estimate:form.elements.estimate.value,areaConfirmed:Boolean(form.elements.areaConfirmed?.checked)};
 try{await api('staff/orders/'+order.id,{method:'PATCH',body:JSON.stringify(data)});busy=false;await queue();}
 catch(error){showError(error.message);}finally{button.disabled=false;busy=false;}
});
$('#menu-editor').addEventListener('submit',async event=>{
 const form=event.target.closest('[data-menu-form]');if(!form)return;event.preventDefault();const button=form.querySelector('button');button.disabled=true;showError();
 const price=form.elements.price.value===''?null:Math.round(Number(form.elements.price.value)*100);
 try{await api('staff/menu',{method:'PATCH',body:JSON.stringify({id:form.dataset.menuForm,available:form.elements.available.checked,price})});button.textContent='Saved';}
 catch(error){showError(error.message);}finally{button.disabled=false;setTimeout(()=>button.textContent='Save',1500);}
});
setInterval(()=>{if(signedIn&&rows.length<=100&&!document.hidden&&!$('#order-queue').contains(document.activeElement)&&!busy)queue();},4000);
queue();
