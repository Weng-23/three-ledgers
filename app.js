(()=>{
'use strict';
const C=BookCore,$=s=>document.getElementById(s),KEY='three-ledgers-ntd-v1',labels={personal:'個人記帳',stall:'攤販記帳',stocks:'股票紀錄',backup:'備份與說明'};
const fmt=new Intl.NumberFormat('zh-TW',{style:'currency',currency:'TWD',minimumFractionDigits:0,maximumFractionDigits:2});
const val=n=>fmt.format(n/100).replace(/^\$/,'NT$'), num=n=>new Intl.NumberFormat('zh-TW',{maximumFractionDigits:2}).format(n);
const H=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const dl=(n,d,t)=>{const url=URL.createObjectURL(new Blob([d],{type:t})),a=document.createElement('a');a.href=url;a.download=n;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),20000)};
const moneyInput=(n)=>n===undefined?'':(n/100).toFixed(2).replace(/\.00$/,'');
const css=(x,stock=false)=>x<0?(stock?'good':'bad'):x>0?(stock?'bad':'good'):'';
const metric=(name,v,t='')=>'<div class="stat"><span>'+name+'</span><b class="'+t+'">'+v+'</b></div>';
let db=C.empty(),tab='personal',stockBook='stocks',months={personal:today().slice(0,7),stall:today().slice(0,7),stocks:today().slice(0,7),jointStocks:today().slice(0,7)},edit=null,offline=false,badStorage=false,recovery=false,tt;
try{const raw=localStorage.getItem(KEY);if(raw)try{db=C.validate(JSON.parse(raw))}catch{recovery=true;badStorage=true}}catch{badStorage=true}
function flash(text){const e=$('notice');e.className='toast';e.textContent=text;clearTimeout(tt);tt=setTimeout(()=>{e.className='';e.textContent=''},3300)}
function save(candidate,allowRecovery=false){
 if(recovery&&!allowRecovery)throw Error('原本的資料無法讀取。請先到「備份」匯出原始資料，或用有效備份還原。');
 const clean=C.validate(candidate);
 try{localStorage.setItem(KEY,JSON.stringify(clean));}catch{badStorage=true;status();throw Error('手機未能儲存紀錄。請先匯出備份，再檢查瀏覽器儲存空間。')}
 db=clean;recovery=false;badStorage=false;status();
}
function status(){$('state').textContent=badStorage?'儲存異常':offline?'離線已就緒':'本機記錄'}
const top=(style,label,n,desc)=>'<section class="hero '+style+'"><p>'+label+'</p><strong>'+n+'</strong><small>'+desc+'</small></section>';
const monthKey=()=>tab==='stocks'?stockBook:tab;
const monthbar=()=>'<div class="month"><button type="button" class="plain" data-m="-1" aria-label="上個月">‹</button><input aria-label="顯示月份" id="month" type="month" min="1900-01" max="9998-12" value="'+H(months[monthKey()])+'"><button type="button" class="plain" data-m="1" aria-label="下個月">›</button><button type="button" class="plain" data-now>本月</button></div>';
const action=(s,a)=>'<button type="button" class="primary" data-add="'+a+'">'+s+'</button>';
const row=(title,detail,amount,id,cls='')=>'<button class="entry" type="button" data-edit="'+H(id)+'"><div><b>'+title+'</b><small>'+detail+'</small></div><span class="'+cls+'">'+amount+'</span></button>';
function cashView(){
 const x=C.cash(db[tab],months[monthKey()]), business=tab==='stall';
 const rows=x.rows.map(e=>row(H(e.cat),H(e.date)+(e.note?'　'+H(e.note):''),(e.type==='out'?'−':'+')+val(e.amount),e.id,e.type==='out'?'bad':'good')).join('');
 return monthbar()+top(business?'stall':'',business?'本月營業淨利':'本月結餘',val(x.net),business?'營業收入減營業支出，不含個人花費':'個人收入減個人支出，不含攤販與股票')+
 '<div class="stats">'+metric(business?'營業收入':'個人收入',val(x.income))+metric(business?'營業支出':'個人支出',val(x.out))+'</div>'+
 '<div class="between">'+action(business?'＋ 記營收':'＋ 記收入','in')+action(business?'＋ 記成本':'＋ 記支出','out')+'</div>'+
 '<section class="panel"><div class="between"><h2>'+ (business?'營業紀錄':'收支紀錄') +'</h2><span class="tag">'+(business?x.days+' 個銷售日 · ':'')+x.rows.length+' 筆</span></div>'+
 (rows||'<p class="empty">這個月還沒記帳。用上方按鈕記第一筆。</p>')+'</section>'+
 (x.categories.length?'<section class="panel"><h2>支出按類別</h2><div class="stats">'+x.categories.map(([n,v])=>metric(H(n),val(v))).join('')+'</div></section>':'');
}
function stocksView(){
 const month=months[stockBook],p=C.portfolio(db[stockBook],month),rows=db[stockBook].filter(e=>e.date.slice(0,7)===month).sort((a,b)=>C.cmp(b,a));
 const total=p.realized+p.unrealized+p.dividend;
 return stockTabs()+monthbar()+(stockBook==='jointStocks'?jointPanel(month):'')+top('stocks','目前持股市值'+(p.missing?'（已填價）':''),p.holdings.length===0?val(0):p.missing===p.holdings.length?'未填市價':val(p.assets),p.missing?p.missing+' 檔未填市價，未列入估值。':'依手動更新的市價估算，不含交割帳戶現金。')+
 '<div class="stats">'+metric('本月已實現損益',val(p.monthRealized),css(p.monthRealized,true))+metric('本月入帳股息',val(p.monthDividend))+metric('累計已實現損益',val(p.realized),css(p.realized,true))+metric('累計入帳股息',val(p.dividend))+metric('未實現損益'+(p.missing?'（部分）':''),p.holdings.length&&p.missing===p.holdings.length?'—':val(p.unrealized),css(p.unrealized,true))+metric(p.missing?'累計損益＋股息（不完整）':'累計損益＋股息',p.missing===p.holdings.length&&p.holdings.length?'—':val(total),css(total,true))+'</div>'+
 '<div class="twocol">'+action('＋ 買進','buy')+action('＋ 賣出','sell')+action('＋ 股息','div')+action('更新市價','quote')+'</div>'+
 '<section class="panel"><div class="between"><h2>目前持股</h2><span class="tag">'+p.holdings.length+' 檔</span></div>'+
 (p.holdings.map(e=>'<button class="entry" type="button" data-quote="'+H(e.code)+'"><div><b>'+H(e.name||e.code)+(e.name?' <small class="muted">'+H(e.code)+'</small>':'')+'</b><small>'+num(e.shares)+' 股 · 平均成本 '+val(e.cost/e.shares)+'</small><small>'+(e.quoteDate?'市價 '+val(e.price)+' · '+H(e.quoteDate):'點選以填入市價')+'</small></div><span>'+(e.price===null?'未估值':val(e.value))+'</span></button>').join('')||'<p class="empty">還沒有持股。可先記買進，或用一筆買進補入期初持股。</p>')+'</section>'+
 '<section class="panel"><div class="between"><h2>本月交易與市價紀錄</h2><span class="tag">'+rows.length+' 筆</span></div>'+
 (rows.map(e=>row(H(e.name||e.code)+' · '+C.trades[e.type],H(e.date)+(e.qty?'　'+num(e.qty)+' 股':'')+(e.note?'　'+H(e.note):''),e.type==='div'?val(e.amount):val(e.price)+(e.qty?'／股':''),e.id)).join('')||'<p class="empty">本月尚無交易。</p>')+
 '<p class="hint">交易以股數記錄，採移動平均成本。買進費用計入成本，賣出費稅從收入扣除。股息填實際入帳總額，不是每股金額。股價要手動輸入，不是即時報價。</p></section>';
}
function stockTabs(){
 return '<div class="stocktabs" aria-label="選擇股票帳本"><button type="button" class="plain" data-stock="stocks" aria-pressed="'+(stockBook==='stocks')+'">個人持股</button><button type="button" class="plain" data-stock="jointStocks" aria-pressed="'+(stockBook==='jointStocks')+'">合資投資</button></div>';
}
function jointPanel(month){
 const j=C.jointMonth(db.jointStocks,db.funding,month);
 const f=db.funding.filter(e=>e.date.slice(0,7)===month).sort((a,b)=>C.cmp(b,a));
 const members=j.split.map(p=>'<div class="entry"><div><b>'+H(p.partner)+'</b><small>月底淨出資 '+val(p.net)+' · '+num(p.ratio*100)+'%</small></div><span class="'+css(p.allocation,true)+'">'+val(p.allocation)+'</span></div>').join('');
 return '<section class="panel"><div class="between"><h2>合資分潤試算</h2><span class="tag">'+H(month)+'</span></div><div class="stats">'+metric('本月底淨出資',val(j.capital))+metric('本月已實現盈虧＋股息',val(j.amount),css(j.amount,true))+'</div>'+
 (members||'<p class="empty">先新增合資人的投入本金，才會顯示各自分攤。</p>')+
 '<p class="hint">用當月底淨出資比例試算，未賣出漲跌不分。若月中有人增減出資，或另有約定，請依實際協議結算；這裡不會自動付款，也不記錄已分配金額。</p></section>'+
 '<section class="panel"><div class="between"><h2>出資紀錄</h2><button type="button" class="primary" data-fund>＋ 記本金</button></div>'+
 (f.map(e=>row(H(e.partner)+' · '+C.fundingTypes[e.type],H(e.date)+(e.note?'　'+H(e.note):''),(e.type==='take'?'−':'+')+val(e.amount),e.id)).join('')||'<p class="empty">本月沒有本金異動。</p>')+'</section>';
}
function backupView(){
 return top('','資料留在本機','備份三本帳','不需綁銀行、券商或匯入舊試算表。')+
 '<section class="panel"><h2>整本帶走</h2><p class="hint note">JSON 備份包含個人、攤販、個人股票和合資的資料，換手機或重新安裝前請先匯出。不要公開分享備份。</p><button type="button" class="primary full" data-export>匯出備份（JSON）</button><button type="button" class="plain full" data-import>用備份還原</button><input type="file" class="hide" id="file" accept=".json,application/json" aria-label="選擇三本帳備份"></section>'+
 '<section class="panel"><h2>先試幾筆假資料</h2><p class="hint">試用時可用假資料，點一筆紀錄即可編輯或刪除。正式網址若改變，本機資料不會自動搬移，請先匯出再還原。</p><p class="hint">清除瀏覽器資料、移除 App 或更換手機可能遺失紀錄；試用版沒有跨裝置同步。</p></section>'+
 (recovery?'<section class="panel"><h2>偵測到舊資料無法讀取</h2><p>原始資料仍在裝置內，未被覆蓋。</p><button type="button" class="plain full" data-raw>下載原始資料</button></section>':'');
}
function render(){
 $('heading').textContent=labels[tab];
 $('main').innerHTML=tab==='backup'?backupView():tab==='stocks'?stocksView():cashView();
 document.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-current',String(b.dataset.tab===tab)));status();
}
const inp=(title,id,type,value,attrs='')=>'<label>'+title+'<input id="'+id+'" type="'+type+'" value="'+H(value??'')+'" '+attrs+'></label>';
const sel=(title,id,list,value)=>'<label>'+title+'<select id="'+id+'">'+list.map(([k,s])=>'<option value="'+H(k)+'" '+(k===value?'selected':'')+'>'+H(s)+'</option>').join('')+'</select></label>';
const cashOpts=(k,t)=>C.kinds[k][t].map(n=>[n,n]);
const dollars='inputmode="decimal" pattern="[0-9]+([.][0-9]{1,2})?"';
function openForm(type,id=null,code='',date=null){
 const key=type==='put'||type==='take'||(tab==='stocks'&&stockBook==='jointStocks'&&db.funding.some(e=>e.id===id))?'funding':tab==='stocks'?stockBook:tab;
 const old=id?db[key].find(e=>e.id===id):null;if(id&&!old)return;
 type=old?.type??type; const same=code?db[key].filter(e=>e.code===code&&e.name).sort((a,b)=>C.cmp(b,a))[0]:null;
 edit={key,id,type};
 let fields=inp('日期','date','date',old?.date??date??(months[monthKey()]===today().slice(0,7)?today():months[monthKey()]+'-01'),'required');
 if(key==='funding'){
  const names=[...new Set(db.funding.map(x=>x.partner))];
  fields+=sel('本金異動','type',Object.entries(C.fundingTypes),type)+inp('合資人暱稱','partner','text',old?.partner??'','list="partners" placeholder="例如：我" maxlength="28" required')+
   '<datalist id="partners">'+names.map(name=>'<option value="'+H(name)+'"></option>').join('')+'</datalist>'+
   inp('本金金額（新台幣）','amount','text',moneyInput(old?.amount),dollars+' required')+'<p class="hint">只記投入或退回的本金，不要把股息或分潤當本金填入。同一人請使用同一個暱稱。</p>';
 }else if(tab==='stocks'){
  fields+=sel('記錄類型','type',Object.entries(C.trades),type);
  fields+='<div class="twocol">'+inp('台股代號','code','text',old?.code??code,'placeholder="例如 0050" autocomplete="off" maxlength="12" required')+inp('中文名稱（選填）','stockname','text',old?.name??same?.name??'','placeholder="例如 元大台灣50" maxlength="40"')+'</div>';
  fields+='<div id="tradeQty">'+inp('股數（不是張數）','qty','number',old?.qty??'','min="1" step="1"')+'</div>';
  fields+='<div id="tradePrice">'+inp('每股價格','price','text',moneyInput(old?.price),dollars)+'</div>';
  fields+='<div id="tradeFee">'+inp('費用與交易稅合計','fee','text',moneyInput(old?.fee??0),dollars)+'</div>';
  fields+='<div id="tradeDiv">'+inp('實際入帳股息總額','amount','text',moneyInput(old?.amount),dollars)+'</div>';
 }else{
  fields+=sel('類型','type',[['in',tab==='stall'?'營業收入':'收入'],['out',tab==='stall'?'營業支出':'支出']],type)+sel('分類','cat',cashOpts(tab,type),old?.cat)+inp('金額（新台幣）','amount','text',moneyInput(old?.amount),dollars+' required');
 }
 fields+=inp('備註（選填）','entrynote','text',old?.note??'','maxlength="240"');
 $('edit-title').textContent=id?'編輯紀錄':key==='funding'?'新增本金紀錄':tab==='stocks'?C.trades[type]:type==='in'?'新增收入':'新增支出';
 $('fields').innerHTML=fields;$('form-error').textContent='';$('remove').classList.toggle('hide',!id);
 if(tab==='stocks'&&key!=='funding')tradeFields();
 $('edit').showModal();
}
function tradeFields(){
 const type=$('type').value,trade=['buy','sell'].includes(type);
 for(const [n,on] of [['Qty',trade],['Price',type!=='div'],['Fee',trade],['Div',type==='div']]){
  const g=$('trade'+n);g.classList.toggle('hide',!on);g.querySelector('input').disabled=!on;
 }
}
$('fields').addEventListener('change',e=>{if(e.target.id!=='type')return;if(['stocks','jointStocks'].includes(edit.key))tradeFields();else if(edit.key!=='funding')$('cat').innerHTML=cashOpts(edit.key,e.target.value).map(([v,n])=>'<option value="'+H(v)+'">'+H(n)+'</option>').join('')});
function confirmAction(question,btn){
 $('confirm-text').textContent=question;$('confirm-go').textContent=btn;
 const d=$('confirm');d.returnValue='';return new Promise(r=>{d.addEventListener('close',()=>r(d.returnValue==='yes'),{once:true});d.showModal()});
}
$('entry').addEventListener('submit',e=>{
 e.preventDefault();const old=db[edit.key].find(r=>r.id===edit.id), type=$('type').value;
 const seq=old?.seq??Object.values(db).filter(Array.isArray).flat().reduce((a,r)=>Math.max(a,r.seq),0)+1;
 const r={id:old?.id??Date.now().toString(36)+'-'+seq.toString(36)+'-'+Math.random().toString(36).slice(2,8),seq,date:$('date').value,note:$('entrynote').value.trim(),type};
 try{
  if(edit.key==='funding'){r.partner=$('partner').value.trim();r.amount=C.money($('amount').value);}
  else if(['stocks','jointStocks'].includes(edit.key)){
   r.code=$('code').value.trim().toUpperCase();r.name=$('stockname').value.trim();
   if(type==='div')r.amount=C.money($('amount').value);
   else {r.price=C.money($('price').value);if(type!=='quote'){r.qty=Number($('qty').value);r.fee=C.money($('fee').value||'0');}}
  }else{r.cat=$('cat').value;r.amount=C.money($('amount').value)}
  const rowList=old?db[edit.key].map(x=>x.id===old.id?r:x):[...db[edit.key],r];
  save({...db,[edit.key]:rowList});months[edit.key==='funding'?'jointStocks':edit.key]=r.date.slice(0,7);$('edit').close();render();flash('已儲存在本機');
 }catch(err){$('form-error').textContent=err.message}
});
$('cancel').onclick=()=>$('edit').close();
$('remove').onclick=async()=>{
 const x={...edit};if(!await confirmAction('刪除這筆紀錄？這個動作不能復原。','刪除紀錄'))return;
 try{save({...db,[x.key]:db[x.key].filter(r=>r.id!==x.id)});$('edit').close();render();flash('已刪除')}catch(err){$('form-error').textContent=err.message}
};
$('main').addEventListener('change',async e=>{
 if(e.target.id==='month'){if(/^\d{4}-(0[1-9]|1[0-2])$/.test(e.target.value)){months[monthKey()]=e.target.value;render()}return;}
 if(e.target.id!=='file')return;
 const f=e.target.files?.[0];e.target.value='';if(!f)return;
 try{if(f.size>12000000)throw Error('檔案過大。');const newDb=C.validate(JSON.parse(await f.text()));
  const count=Object.values(newDb).filter(Array.isArray).reduce((n,x)=>n+x.length,0);
  if(!await confirmAction('這份備份有 '+count+' 筆，還原會取代目前所有帳本及合資紀錄。請先確認已備份現有資料。','取代並還原'))return;
  save(newDb,true);render();flash('備份已還原');}catch(err){flash('還原失敗：'+err.message);}
});
$('main').addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.m){const d=new Date(months[monthKey()]+'-01T00:00:00Z');d.setUTCMonth(d.getUTCMonth()+Number(b.dataset.m));if(d.getUTCFullYear()>=1900&&d.getUTCFullYear()<=9998){months[monthKey()]=d.toISOString().slice(0,7);render()}return;}
 if(Object.hasOwn(b.dataset,'now')){months[monthKey()]=today().slice(0,7);render()}
 if(b.dataset.stock){stockBook=b.dataset.stock;render();return;}
 if(Object.hasOwn(b.dataset,'fund'))openForm('put');
 if(b.dataset.add)openForm(b.dataset.add);
 if(b.dataset.edit)openForm('',b.dataset.edit);
 if(b.dataset.quote)openForm('quote',null,b.dataset.quote,today());
 if(Object.hasOwn(b.dataset,'export'))dl('三本帳_備份_'+today()+'.json',JSON.stringify(db,null,2),'application/json');
 if(Object.hasOwn(b.dataset,'import'))$('file').click();
 if(Object.hasOwn(b.dataset,'raw'))try{dl('三本帳_原始資料_'+today()+'.json',localStorage.getItem(KEY)||'','application/json')}catch{flash('讀取原始資料失敗')}
});
document.querySelector('.nav').addEventListener('click',e=>{const b=e.target.closest('[data-tab]');if(!b)return;tab=b.dataset.tab;render();window.scrollTo(0,0)});
render();
if('serviceWorker' in navigator&&location.protocol!=='file:'){
 navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(()=>navigator.serviceWorker.ready).then(()=>{offline=true;status()}).catch(()=>{});
}

})();
