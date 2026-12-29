/* ShopVoice v5 — front-end prototype. No API keys or secrets are stored in the browser. */
'use strict';

const DEFAULT_PRODUCTS = [
[1,'Black Kurti','Kurti','black','M',4,'B',12,1299,20],[2,'Black Kurti','Kurti','black','L',4,'B',5,1299,8],
[3,'Red Kurti','Kurti','red','M',4,'A',3,1399,0],[4,'White Shirt','Shirt','white','L',2,'A',9,999,15],
[5,'White Shirt','Shirt','white','M',2,'A',0,999,12],[6,'Blue Jeans','Jeans','blue','32',3,'C',7,1799,10],
[7,'Black Jeans','Jeans','black','30',3,'C',4,1899,6],[8,'Nike Air Shoes','Shoes','white','9',5,'B',6,4999,4],
[9,'Nike Air Shoes','Shoes','black','10',5,'B',2,4999,0],[10,'Red Saree','Saree','red','Free',6,'A',8,2999,9],
[11,'Green Saree','Saree','green','Free',6,'A',1,2799,3],[12,'iPhone Charger','Accessories','white','1m',1,'C',25,1499,50],
[13,'Wireless Headphones','Electronics','black','Free',1,'B',11,1999,20],[14,'Water Bottle 1L','Accessories','blue','1L',1,'A',30,499,100],
[15,'Backpack','Bags','black','Free',5,'C',14,1599,18],[16,'T-Shirt','T-Shirt','white','M',2,'B',18,599,30],
[17,'T-Shirt','T-Shirt','black','L',2,'B',10,599,22],[18,'Formal Shirt','Shirt','blue','L',2,'A',6,1199,7],
[19,'Running Shoes','Shoes','blue','9',5,'A',5,3499,5],[20,'Denim Jacket','Jacket','blue','M',3,'A',2,2499,2],
[21,'Pink Kurti','Kurti','pink','S',4,'C',9,1199,11],[22,'Yellow Kurti','Kurti','yellow','M',4,'C',0,1199,5],
[23,'USB-C Cable','Accessories','black','1m',1,'C',40,299,80],[24,'Cap','Accessories','black','Free',5,'C',16,399,25],
[25,'Puma Shoes','Shoes','black','9',5,'A',7,3299,6],[26,'Puma Shoes','Shoes','white','10',5,'A',3,3299,4],
[27,'Adidas Shoes','Shoes','white','9',5,'B',5,3999,5],[28,'Blue Saree','Saree','blue','Free',6,'B',6,2899,7],
[29,'Black Saree','Saree','black','Free',6,'B',4,3199,3]
].map(([id,name,category,colour,size,aisle,shelf,stock,price,backroom])=>({id,name,category,colour,size,aisle,shelf,stock,price,backroom}));

const STORAGE = { products:'shopvoice_v5_products', searches:'shopvoice_v5_searches', sound:'shopvoice_v5_sound' };
const $ = id => document.getElementById(id);
const safeRead = (key,fallback) => { try { const v=localStorage.getItem(key); return v===null?fallback:JSON.parse(v); } catch { return fallback; } };
let products = safeRead(STORAGE.products, null);
if (!Array.isArray(products)) products = structuredClone(DEFAULT_PRODUCTS);
let searches = safeRead(STORAGE.searches, []);
if (!Array.isArray(searches)) searches=[];
let soundOn = safeRead(STORAGE.sound, true) !== false;
let recognition = null, listening = false, toastTimer = null, pendingConfirm = null;
const language = () => $('language').value;
const save = () => { try { localStorage.setItem(STORAGE.products,JSON.stringify(products));localStorage.setItem(STORAGE.searches,JSON.stringify(searches));localStorage.setItem(STORAGE.sound,JSON.stringify(soundOn)); } catch { showToast('Browser storage is full. Export your inventory before continuing.'); } };
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = value => new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0}).format(Number(value)||0);
function showToast(message){const el=$('toast');el.textContent=message;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2600);}
function norm(value){return String(value||'').toLocaleLowerCase().normalize('NFKC').replace(/[.,!?;:()[\]{}]/g,' ').replace(/\s+/g,' ').trim();}
const wordMap={
 'sari':'saree','saris':'saree','sneaker':'shoes','sneakers':'shoes','shoe':'shoes','footwear':'shoes','kurta':'kurti','tees':'t-shirt','tee':'t-shirt','tshirt':'t-shirt','denim':'jeans','bag':'backpack','earphone':'headphones','earphones':'headphones','cable':'charger','charging':'charger',
 'kala':'black','kaala':'black','laal':'red','lal':'red','safed':'white','neela':'blue','nila':'blue','hara':'green','gulabi':'pink','peela':'yellow',
 'काला':'black','काली':'black','लाल':'red','सफेद':'white','नीला':'blue','हरा':'green','गुलाबी':'pink','पीला':'yellow','कुर्ती':'kurti','कुर्ता':'kurti','साड़ी':'saree','जूते':'shoes','शर्ट':'shirt','जींस':'jeans','चार्जर':'charger',
 'ಕಪ್ಪು':'black','ಕೆಂಪು':'red','ಬಿಳಿ':'white','ನೀಲಿ':'blue','ಹಸಿರು':'green','ಹಳದಿ':'yellow','ಕುರ್ತಿ':'kurti','ಸೀರೆ':'saree','ಶೂಸ್':'shoes','ಶರ್ಟ್':'shirt','ಜೀನ್ಸ್':'jeans','ಚಾರ್ಜರ್':'charger',
 'medium':'m','large':'l','small':'s'
};
const groups={saree:['saree'],shoes:['shoes'],kurti:['kurti'],shirt:['shirt'],jeans:['jeans'],charger:['charger','usb-c cable'],accessories:['accessories'],headphones:['headphones'],bottle:['bottle','water bottle'],bag:['backpack','bags'],jacket:['jacket'],cap:['cap']};
function normaliseQuery(q){return norm(q).split(' ').map(w=>wordMap[w]||w).join(' ');}
function scoreProduct(product, query){
 const q=normaliseQuery(query);const tokens=q.split(' ').filter(Boolean);
 const fields=[product.name,product.category,product.colour,product.size,`aisle ${product.aisle}`,`shelf ${product.shelf}`].map(norm);
 const hay=fields.join(' ');
 let score=0;
 for(const token of tokens){
   if(hay.includes(token)) score+= token.length<=2?2:4;
   else if(token.length>=4 && hay.split(' ').some(w=>w.startsWith(token.slice(0,Math.max(3,token.length-1))))) score+=1;
 }
 if(tokens.some(t=>t===norm(product.category))) score+=8;
 if(tokens.some(t=>t===norm(product.colour))) score+=5;
 if(tokens.some(t=>t===norm(product.size))) score+=5;
 if(tokens.some(t=>['in','stock','available','have','show','find','want','need','please','the','a','an','for','do','you','got'].includes(t))) score-=1;
 return score;
}
function searchProducts(query){
 const q=normaliseQuery(query);if(!q)return [];
 const tokens=q.split(' ').filter(Boolean);
 // For a broad category query, return all products in that category.
 const categoryAliases={shoes:'Shoes',saree:'Saree',kurti:'Kurti',shirt:'Shirt',jeans:'Jeans',charger:'Accessories'};
 const categoryToken=tokens.find(t=>categoryAliases[t]);
 const fillerOnly=tokens.every(t=>[categoryToken,'in','stock','available','have','show','find','want','need','please','the','a','an','for','do','you','got'].includes(t));
 if(categoryToken && fillerOnly){
   const cat=categoryAliases[categoryToken];
   const broad=categoryToken==='charger'
     ? products.filter(p=>/charger|cable/i.test(p.name))
     : products.filter(p=>p.category===cat);
   if(broad.length)return broad.sort((a,b)=>b.stock-a.stock);
 }
 return products.map(p=>({p,score:scoreProduct(p,query)})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score || b.p.stock-a.p.stock).map(x=>x.p);
}
function stockLabel(p){if(p.stock===0)return ['Out of stock','out'];if(p.stock<=3)return [`Low stock · ${p.stock} left`,'low'];return [`${p.stock} in stock`,''];}
function productCard(p,showActions=false){
 const [label,cls]=stockLabel(p);
 return `<article class="product-card"><div class="product-top"><span class="product-category">${escapeHTML(p.category)}</span><span class="stock-badge ${cls}">${label}</span></div><h3>${escapeHTML(p.colour)} ${escapeHTML(p.name)}</h3><div class="product-variant">Variant: ${escapeHTML(p.size||'Standard')}</div><div class="product-meta"><span>⌖ Aisle ${escapeHTML(p.aisle)} · Shelf ${escapeHTML(p.shelf)}</span><b class="product-price">${money(p.price)}</b></div>${showActions?`<div class="card-actions"><button data-edit="${p.id}">Edit details</button><button data-restock="${p.id}">＋ Restock</button><button data-remove="${p.id}">Remove</button></div>`:''}</article>`;
}
function renderInventory(){
 const query=$('inventorySearch').value;const category=$('categoryFilter').value;const stock=$('stockFilter').value;
 let list=products.filter(p=>(!query||searchProducts(query).some(x=>x.id===p.id))&&(!category||p.category===category)&&(!stock||(stock==='available'&&p.stock>3)||(stock==='low'&&p.stock>0&&p.stock<=3)||(stock==='out'&&p.stock===0)));
 $('inventoryGrid').innerHTML=list.length?list.map(p=>productCard(p,true)).join(''):'<div class="no-results">No products match those filters. Try another search.</div>';
 $('inventoryCount').textContent=`${list.length} item${list.length===1?'':'s'}`;
 $('navInventoryCount').textContent=products.length;
}
function renderDashboard(){
 const units=products.reduce((n,p)=>n+p.stock,0),low=products.filter(p=>p.stock<=3&&p.stock>0),out=products.filter(p=>p.stock===0);
 $('metricProducts').textContent=products.length;$('metricUnits').textContent=units.toLocaleString('en-IN');$('metricLow').textContent=low.length+out.length;$('metricSearches').textContent=searches.length;
 const attention=[...low,...out].sort((a,b)=>a.stock-b.stock).slice(0,7);
 $('lowStockList').innerHTML=attention.length?attention.map(p=>`<div class="attention-item"><div><b>${escapeHTML(p.colour)} ${escapeHTML(p.name)}</b><small>Aisle ${p.aisle} · Shelf ${escapeHTML(p.shelf)}</small></div><span class="attention-count">${p.stock===0?'Out of stock':`${p.stock} left`}</span></div>`).join(''):'<p class="intro-copy">Everything looks healthy. No low-stock items.</p>';
 const counts={};searches.forEach(s=>{const key=normaliseQuery(s.query);if(key)counts[key]=(counts[key]||0)+1;});
 const top=Object.entries(counts).sort((a,b)=>b[1]-a[1]).slice(0,6);
 $('popularSearches').innerHTML=top.length?top.map(([q,n])=>`<li>${escapeHTML(q)} <small>· ${n} search${n===1?'':'es'}</small></li>`).join(''):'<li>No searches yet.</li>';
}
function refresh(){renderInventory();renderDashboard();}
function setView(name){
 document.querySelectorAll('.view').forEach(v=>v.classList.toggle('active',v.id===`view-${name}`));
 document.querySelectorAll('.nav-item').forEach(b=>b.classList.toggle('active',b.dataset.view===name));
 const names={search:'Find a product',inventory:'Inventory',manager:'Overview',guide:'How it works'};
 $('pageName').textContent=names[name]||'ShopVoice';$('sidebar').classList.remove('open');
 if(name==='inventory')renderInventory();if(name==='manager')renderDashboard();
}
function spokenText(p){
 const l=language();
 const where=`Aisle ${p.aisle}, shelf ${p.shelf}.`;
 if(l==='kn-IN')return `${p.colour} ${p.name}. ${where} ಅಂಗಡಿಯಲ್ಲಿ ${p.stock} ಇವೆ. ಬೆಲೆ ${p.price} ರೂಪಾಯಿ.`;
 if(l==='hi-IN')return `${p.colour} ${p.name}. ${where} स्टोर में ${p.stock} उपलब्ध हैं। कीमत ${p.price} रुपये है।`;
 if(l==='ta-IN')return `${p.colour} ${p.name}. ${where} கடையில் ${p.stock} உள்ளன. விலை ${p.price} ரூபாய்.`;
 if(l==='te-IN')return `${p.colour} ${p.name}. ${where} స్టోర్‌లో ${p.stock} ఉన్నాయి. ధర ${p.price} రూపాయలు.`;
 if(l==='ml-IN')return `${p.colour} ${p.name}. ${where} സ്റ്റോറിൽ ${p.stock} ഉണ്ട്. വില ${p.price} രൂപ.`;
 return `${p.colour} ${p.name}, size ${p.size}. ${where} ${p.stock} in store. Price ${p.price} rupees.`;
}
function speak(text){
 if(!soundOn||!('speechSynthesis'in window))return;
 speechSynthesis.cancel();const utterance=new SpeechSynthesisUtterance(text);utterance.lang=language();utterance.rate=.94;speechSynthesis.speak(utterance);
}
function renderResults(query,results){
 const root=$('searchResults');
 if(!results.length){root.innerHTML=`<div class="empty-state"><div class="empty-icon">⌕</div><h3>No exact match found</h3><p>Try a shorter product name, a colour or a category such as “shoes”, “kurti” or “saree”.</p></div>`;speak(language()==='kn-IN'?'ಕ್ಷಮಿಸಿ, ಉತ್ಪನ್ನ ಸಿಗಲಿಲ್ಲ.':'Sorry, no matching product was found.');return;}
 const best=results[0], [label,cls]=stockLabel(best);
 const message=best.stock>0?spokenText(best):`${best.name} is currently out of stock. ${best.backroom>0?`${best.backroom} units are available in the backroom.`:'No backroom stock is listed.'} Price ${best.price} rupees.`;
 root.innerHTML=`<div class="results-header"><div><p class="eyebrow">SEARCH RESULTS</p><h2>${results.length} matching item${results.length===1?'':'s'}</h2><p class="intro-copy">Best match for “${escapeHTML(query)}”</p></div><span class="status-pill"><i></i> Catalogue match</span></div><div class="best-result"><div class="best-copy"><span class="best-tag">BEST MATCH</span><h3>${escapeHTML(best.colour)} ${escapeHTML(best.name)}</h3><p>${escapeHTML(best.category)} · Size ${escapeHTML(best.size)}</p><div class="location-line">⌖ <b>Aisle ${best.aisle}</b><span>·</span><b>Shelf ${escapeHTML(best.shelf)}</b></div><div class="stock-line"><span class="stock-badge ${cls}">${label}</span>${best.backroom?`<span class="backroom-label">${best.backroom} in backroom</span>`:''}</div></div><div class="best-price"><small>STORE PRICE</small><b>${money(best.price)}</b><span>per item</span></div></div><div class="other-results"><h3>Other matching products</h3><div class="product-grid">${results.slice(1).map(p=>productCard(p)).join('')||'<p class="intro-copy">This is the only matching product.</p>'}</div></div><div class="feedback-row"><span>Did this result help?</span><button data-feedback="yes">Yes, helpful</button><button data-feedback="no">Not quite</button></div>`;
 speak(message);
}
function renderRagResult(query, data){
 const root=$('searchResults');
 const sources=Array.isArray(data.sources)?data.sources:[];
 const sourceMarkup=sources.length?`<div class="other-results"><h3>Inventory records used</h3><div class="product-grid">${sources.map(p=>productCard(p)).join('')}</div></div>`:'<p class="intro-copy">No inventory records were retrieved for this question.</p>';
 root.innerHTML=`<div class="rag-answer-card"><div class="rag-answer-head"><div><p class="eyebrow">SHOPVOICE RESPONSE</p><h2>Here's what I found</h2></div><span class="rag-badge">✓ Retrieved answer</span></div><p class="rag-answer-text">${escapeHTML(data.answer||'I could not generate an answer.')}</p><div class="rag-method">Retrieved from ${escapeHTML(data.retrieval||'local inventory matching')} · Generated with ${escapeHTML(data.generation||'grounded response templates')}</div></div>${sourceMarkup}<div class="feedback-row"><span>Did this answer help?</span><button data-feedback="yes">Yes, helpful</button><button data-feedback="no">Not quite</button></div>`;
 speak(data.answer||'I could not generate an answer.');
}
async function runSearch(raw){
 const query=String(raw||'').trim();if(!query){showToast('Enter a product name or use voice search.');$('queryInput').focus();return;}
 $('queryInput').value=query;searches.push({query,at:Date.now()});if(searches.length>300)searches=searches.slice(-300);save();renderDashboard();
 const root=$('searchResults');
 root.innerHTML='<div class="rag-loading"><span class="loading-spinner"></span><div><b>Searching store inventory…</b><p>Matching your request against the latest inventory records.</p></div></div>';
 $('searchButton').disabled=true;
 try{
   const response=await fetch('/api/ask',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query,language:language(),products})});
   const data=await response.json().catch(()=>({}));
   if(!response.ok)throw new Error(data.error||`Request failed (${response.status})`);
   renderRagResult(query,data);
 }catch(error){
   const local=searchProducts(query);
   const notice=`<div class="rag-error"><b>Inventory assistant is temporarily unavailable</b><p>${escapeHTML(error.message||'Could not connect to the local inventory service.')}</p><small>You can still try the browser's basic catalogue search below. Check that the ShopVoice server is running.</small></div>`;
   if(local.length){renderResults(query,local);root.insertAdjacentHTML('afterbegin',notice);}
   else root.innerHTML=notice;
 }
 finally{$('searchButton').disabled=false;}
}
function stopSpeech(){if(recognition&&listening){try{recognition.stop();}catch{}}}
function startVoice(){
 const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!SR){$('voiceStatus').hidden=false;$('voiceStatus').textContent='Voice search is not supported in this browser. Try the latest Chrome or type your search.';return;}
 if(listening){stopSpeech();return;}
 recognition=new SR();recognition.lang=language();recognition.interimResults=true;recognition.continuous=false;recognition.maxAlternatives=1;
 let finalTranscript='';listening=true;$('voiceButton').classList.add('listening');$('voiceLabel').textContent='Listening… tap to stop';$('voiceStatus').hidden=false;$('voiceStatus').textContent='Listening. Speak clearly, then pause.';
 recognition.onresult=e=>{let interim='';for(let i=e.resultIndex;i<e.results.length;i++){const part=e.results[i][0].transcript;if(e.results[i].isFinal)finalTranscript+=part;else interim+=part;}$('queryInput').value=(finalTranscript+' '+interim).trim();};
 recognition.onerror=e=>{$('voiceStatus').textContent=e.error==='not-allowed'?'Microphone permission was blocked. Allow microphone access in your browser settings.':`Voice search error: ${e.error}. You can type your search instead.`;};
 recognition.onend=()=>{listening=false;$('voiceButton').classList.remove('listening');$('voiceLabel').textContent='Search by voice';const text=finalTranscript.trim()||$('queryInput').value.trim();if(text){$('voiceStatus').textContent=`Heard: “${text}”`;runSearch(text);}else if($('voiceStatus').textContent.startsWith('Listening'))$('voiceStatus').textContent='No speech detected. Try again or type your search.';};
 try{recognition.start();}catch{$('voiceStatus').textContent='Could not start voice search. Try again or type your search.';listening=false;}
}
function populateCategories(){const select=$('categoryFilter');const current=select.value;const cats=[...new Set(products.map(p=>p.category))].sort();select.innerHTML='<option value="">All categories</option>'+cats.map(c=>`<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`).join('');select.value=cats.includes(current)?current:'';}
function clearForm(){ $('productForm').reset();$('editId').value='';$('formTitle').textContent='Add a product';$('saveProduct').textContent='Add product';$('cancelEdit').hidden=true;$('formMessage').textContent='';}
function editProduct(id){const p=products.find(x=>x.id===Number(id));if(!p)return;setView('manager');$('editId').value=p.id;$('fName').value=p.name;$('fColour').value=p.colour;$('fCategory').value=p.category;$('fSize').value=p.size;$('fAisle').value=p.aisle;$('fShelf').value=p.shelf;$('fStock').value=p.stock;$('fPrice').value=p.price;$('fBackroom').value=p.backroom;$('formTitle').textContent='Edit product';$('saveProduct').textContent='Save changes';$('cancelEdit').hidden=false;$('productFormCard').scrollIntoView({behavior:'smooth',block:'center'});}
function saveProduct(e){
 e.preventDefault();const id=$('editId').value;const item={id:id?Number(id):Date.now(),name:$('fName').value.trim(),colour:$('fColour').value.trim().toLowerCase(),category:$('fCategory').value.trim(),size:$('fSize').value.trim()||'Standard',aisle:Number($('fAisle').value),shelf:$('fShelf').value.trim().toUpperCase(),stock:Number($('fStock').value),price:Number($('fPrice').value),backroom:Number($('fBackroom').value||0)};
 if(!item.name||!item.colour||!item.category||!item.shelf||!Number.isInteger(item.aisle)||item.aisle<1||![item.stock,item.price,item.backroom].every(n=>Number.isFinite(n)&&n>=0)){ $('formMessage').textContent='Please check all required fields and numeric values.';return;}
 if(id){products=products.map(p=>p.id===item.id?item:p);showToast('Product details updated.');}else{products.unshift(item);showToast('Product added to inventory.');}
 save();clearForm();populateCategories();refresh();
}
function confirmAction(title,message,action){$('confirmTitle').textContent=title;$('confirmText').textContent=message;pendingConfirm=action;$('confirmDialog').showModal();}
function exportCSV(){
 const headers=['id','name','category','colour','size','aisle','shelf','store_stock','price_inr','backroom_stock'];
 const rows=products.map(p=>headers.map(h=>{const key={store_stock:'stock',price_inr:'price',backroom_stock:'backroom'}[h]||h;return '"'+String(p[key]??'').replace(/"/g,'""')+'"';}).join(','));
 const blob=new Blob([[headers.join(','),...rows].join('\n')],{type:'text/csv;charset=utf-8;'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='shopvoice-inventory.csv';a.click();URL.revokeObjectURL(url);showToast('Inventory CSV exported.');
}
function resetDemo(){confirmAction('Reset demo inventory?','This restores the original sample products and clears the saved search history in this browser.',()=>{products=structuredClone(DEFAULT_PRODUCTS);searches=[];save();clearForm();populateCategories();refresh();showToast('Demo inventory restored.');});}

document.querySelectorAll('.nav-item').forEach(b=>b.addEventListener('click',()=>setView(b.dataset.view)));
document.querySelectorAll('[data-goto]').forEach(b=>b.addEventListener('click',()=>setView(b.dataset.goto)));
$('mobileMenu').addEventListener('click',()=>$('sidebar').classList.toggle('open'));
$('searchButton').addEventListener('click',()=>runSearch($('queryInput').value));
$('queryInput').addEventListener('keydown',e=>{if(e.key==='Enter')runSearch(e.target.value);});
$('clearSearch').addEventListener('click',()=>{$('queryInput').value='';$('queryInput').focus();});
document.querySelectorAll('[data-query]').forEach(b=>b.addEventListener('click',()=>runSearch(b.dataset.query)));
$('voiceButton').addEventListener('click',startVoice);
$('language').addEventListener('change',()=>{if(listening)stopSpeech();$('voiceHint').textContent=`${$('language').selectedOptions[0].textContent} voice input`;});
$('soundToggle').addEventListener('click',()=>{soundOn=!soundOn;$('soundToggle').setAttribute('aria-pressed',String(soundOn));$('soundToggle').textContent=soundOn?'♫':'♪';if(!soundOn&&'speechSynthesis'in window)speechSynthesis.cancel();save();showToast(soundOn?'Spoken answers enabled.':'Spoken answers muted.');});
$('inventorySearch').addEventListener('input',renderInventory);$('categoryFilter').addEventListener('change',renderInventory);$('stockFilter').addEventListener('change',renderInventory);
$('addFromInventory').addEventListener('click',()=>{setView('manager');clearForm();$('productFormCard').scrollIntoView({behavior:'smooth',block:'center'});$('fName').focus();});
$('productForm').addEventListener('submit',saveProduct);$('cancelEdit').addEventListener('click',clearForm);$('exportCsv').addEventListener('click',exportCSV);$('resetDemo').addEventListener('click',resetDemo);
$('confirmDialog').addEventListener('close',()=>{if($('confirmDialog').returnValue==='confirm'&&pendingConfirm)pendingConfirm();pendingConfirm=null;});
document.addEventListener('click',e=>{
 const edit=e.target.closest('[data-edit]');if(edit){editProduct(edit.dataset.edit);return;}
 const restock=e.target.closest('[data-restock]');if(restock){const p=products.find(x=>x.id===Number(restock.dataset.restock));if(p){p.stock+=5;save();refresh();showToast(`${p.name}: added 5 units to store stock.`);}return;}
 const remove=e.target.closest('[data-remove]');if(remove){const p=products.find(x=>x.id===Number(remove.dataset.remove));if(p)confirmAction(`Remove ${p.name}?`,'This product will be removed from this browser’s demo inventory.',()=>{products=products.filter(x=>x.id!==p.id);save();populateCategories();refresh();showToast('Product removed.');});return;}
 const feedback=e.target.closest('[data-feedback]');if(feedback){showToast(feedback.dataset.feedback==='yes'?'Thanks — feedback noted for this demo.':'Thanks — this demo uses catalogue matching, so try a more specific product query.');}
});
populateCategories();$('soundToggle').setAttribute('aria-pressed',String(soundOn));$('soundToggle').textContent=soundOn?'♫':'♪';refresh();
