(()=>{
'use strict';
const C=BookCore,$=s=>document.getElementById(s),KEY='three-ledgers-ntd-v1',labels={overview:'月結總覽',backup:'備份與匯出',personal:'個人記帳',stall:'攤販記帳',stocks:'股票紀錄',shift:'班表'};
const fmt=new Intl.NumberFormat('zh-TW',{style:'currency',currency:'TWD',minimumFractionDigits:0,maximumFractionDigits:2});
const val=n=>fmt.format(n/100).replace(/^\$/,'NT$'), num=n=>new Intl.NumberFormat('zh-TW',{maximumFractionDigits:2}).format(n);
// Round overview amounts for display only; keep exact cents in records and formulas.
const wholeFmt=new Intl.NumberFormat('zh-TW',{maximumFractionDigits:0});
const wholeStockVal=cents=>{
 const n=BigInt(cents),dollars=((n<0n?-n:n)+50n)/100n;
 return (n<0n&&dollars>0n?'−':'')+'NT$'+wholeFmt.format(dollars);
};
const H=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const dl=(n,d,t)=>{const url=URL.createObjectURL(new Blob([d],{type:t})),a=document.createElement('a');a.href=url;a.download=n;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),20000)};
const moneyInput=(n)=>n===undefined?'':(n/100).toFixed(2).replace(/\.00$/,'');
const idFor=n=>Date.now().toString(36)+'-'+n.toString(36)+'-'+Math.random().toString(36).slice(2,8);
const nextSeq=()=>Object.values(db).filter(Array.isArray).flat().reduce((a,r)=>Math.max(a,r.seq??0),0)+1;
const sheetLabels={personal:'個人收支',stall:'攤販收支',stallDaily:'攤販日常支出',stocks:'個人股票',jointStocks:'合資股票',funding:'合資本金',payments:'合資結算'};
const css=(x,stock=false)=>x<0?(stock?'good':'bad'):x>0?(stock?'bad':'good'):'';
function travelNote(e){
 if(!e.travel)return '';
 const t=e.travel;
 return '　'+H(t.currency)+' '+num(t.foreign/100)+(t.trip?'　'+H(t.trip):'')+(t.actual!==null?' · 實扣':' · 換算');
}
function travelPanel(rows){
 const list=rows.filter(e=>e.travel),sums=new Map();
 let total=0;for(const x of list){total+=x.amount;const k=x.travel.trip||'未填旅遊名稱';sums.set(k,(sums.get(k)||0)+x.amount)}
 const trips=[...sums].sort((a,b)=>b[1]-a[1]);
 return '<section class="panel"><div class="between"><h2>國外旅遊支出</h2><button type="button" class="primary" data-travel>換算／記旅費</button></div><p class="hint">本月旅費 '+val(total)+'，已包含在個人支出。匯率手動輸入，離線也能換算。</p>'+
 (trips.length?'<div class="stats">'+trips.map(([k,v])=>metric(H(k),val(v))).join('')+'</div>':'')+'</section>';
}
const metric=(name,v,t='')=>'<div class="stat"><span>'+name+'</span><b class="'+t+'">'+v+'</b></div>';
let overviewMode='month',overviewYear=today().slice(0,4);
let db=C.empty(),tab='overview',stockBook='investment',months={investment:today().slice(0,7),overview:today().slice(0,7),backup:today().slice(0,7),personal:today().slice(0,7),stall:today().slice(0,7),stocks:today().slice(0,7),jointStocks:today().slice(0,7)},edit=null,offline=false,badStorage=false,recovery=false,tt;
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
function billsPanel(month){
 const entries=C.billsFor(db,month),hidden=entries.filter(b=>b.skips?.includes(month));
 const list=entries.filter(b=>!b.skips?.includes(month)),done=list.filter(x=>x.complete).length;
 return '<section class="panel bills-panel"><div class="between"><h2>個人帳單清單</h2><span class="tag">'+done+'／'+list.length+' 已完成</span></div>'+
 '<p class="hint bill-guide">點左邊的圈勾選；記支出、編輯或移除在「⋯」。</p>'+
 '<div class="twocol"><button class="primary" type="button" data-bill-new>＋ 新增項目</button><button class="plain" type="button" data-bill-import>批次貼上</button></div>'+
 (list.length?list.map(b=>{
  const name=H(b.name),id=H(b.id),status=b.complete?'已完成':'待完成';
  const cls='bill-status'+(b.complete?' is-done':''),mark=b.complete?'✓':'';
  const check=b.entry?'<span class="'+cls+'" role="img" aria-label="'+status+'">'+mark+'</span>':
   '<button class="'+cls+'" type="button" data-bill-toggle="'+id+'" aria-pressed="'+b.complete+'" aria-label="'+name+'：'+(b.complete?'取消完成':'標為完成')+'">'+mark+'</button>';
  const amt=b.actual??b.amount;
  return '<article class="bill-row">'+check+'<h3 title="'+name+'">'+name+'</h3><span class="bill-amount" title="'+(b.actual!==null?'實際支出':amt===null?'金額未填':'預計金額')+'">'+(amt===null?'—':val(amt))+'</span>'+
  '<button class="plain bill-more" type="button" data-bill-menu="'+id+'" aria-label="'+name+'：更多操作" aria-haspopup="dialog">⋯</button></article>';
 }).join(''):'<p class="empty">這個月還沒有帳單項目。</p>')+
 (hidden.length?'<details class="bill-hidden"><summary>本月已移除（'+hidden.length+'）</summary>'+hidden.map(b=>'<div class="entry"><b>'+H(b.name)+'</b><button class="plain" type="button" data-bill-restore="'+H(b.id)+'">加回本月</button></div>').join('')+'</details>':'')+'</section>';
}
function billMonth(){return tab==='overview'?months.overview:months.personal;}
function stallDailyRows(rows){
 const stat=(label,cents,style='')=>'<div><dt>'+label+'</dt><dd class="'+style+'">'+val(cents)+'</dd></div>';
 return C.cashDays(rows).map(day=>
  '<section class="stall-day" aria-labelledby="stall-day-'+day.date+'"><header class="stall-day-head"><div class="between"><h3 id="stall-day-'+day.date+'"><time datetime="'+day.date+'">'+day.date+'</time></h3><span class="tag">'+day.rows.length+' 筆</span></div>'+
  '<dl class="stall-day-totals">'+stat('當日收入',day.income)+stat('當日支出',day.out)+stat('當日淨利',day.net,css(day.net))+'</dl></header>'+
  day.rows.map(e=>row(H(e.cat),(e.type==='in'?(C.stallShifts[e.shift]??'未分班'):'支出')+(e.note?'　'+H(e.note):''),(e.type==='out'?'−':'+')+val(e.amount),e.id,e.type==='out'?'bad':'good')).join('')+'</section>'
 ).join('');
}
function stallHero(net,extra){
 return '<div class="stall-hero-pair">'+top('stall','本月營業淨利',val(net),'營業收入減營業支出')+
 '<section class="hero stall-daily-hero"><p>本月日常支出</p><strong>'+val(extra.total)+'</strong><small>不扣營業淨利</small>'+
 '<button type="button" class="plain" data-stall-daily-new>＋ 記日常支出</button></section></div>';
}
function cashView(){
 const x=C.cash(db[tab],months[monthKey()]), business=tab==='stall',daily=business?C.stallDailyMonth(db.stallDaily,months.stall):null;
 const rows=business?stallDailyRows(x.rows):x.rows.map(e=>row(H(C.cashCategory(db,e.cat)),H(e.date)+(e.note?'　'+H(e.note):'')+travelNote(e),(e.type==='out'?'−':'+')+val(e.amount),e.id,e.type==='out'?'bad':'good')).join('');
 return monthbar()+(business?stallHero(x.net,daily):top('','本月結餘',val(x.net),'個人收入＋'+H(C.secondaryName(db))+'收入，扣除個人支出，不含攤販與股票'))+
 (business?'<div class="stats">'+metric('營業收入',val(x.income))+metric('營業支出',val(x.out))+
 metric('早班營收',val(x.shiftIncome.early))+metric('晚班營收',val(x.shiftIncome.late))+'</div>'+
 (x.shiftIncome.unassigned?'<p class="hint">營業收入含未分班 '+val(x.shiftIncome.unassigned)+'。可點舊紀錄補選班別。</p>':''):
 '<div class="stats personal-income-stats">'+metric('個人收入',val(x.income-x.secondaryIncome))+metric(H(C.secondaryName(db))+'收入',val(x.secondaryIncome))+metric('個人支出',val(x.out))+'</div>'+
 '<div class="income-name-settings"><button type="button" class="plain" data-income-name>設定收入名稱</button></div>')+
 '<div class="between">'+action(business?'＋ 記營收':'＋ 記收入','in')+action(business?'＋ 記成本':'＋ 記支出','out')+'</div>'+(business?'':billsPanel(months.personal)+travelPanel(x.rows))+
 '<section class="panel"><div class="between"><h2>'+ (business?'營業紀錄':'收支紀錄') +'</h2><span class="tag">'+(business?x.days+' 個銷售日 · ':'')+x.rows.length+' 筆</span></div>'+
 (rows||'<p class="empty">這個月還沒記帳。用上方按鈕記第一筆。</p>')+'</section>'+
 (x.categories.length?'<section class="panel"><h2>支出按類別</h2><div class="stats">'+x.categories.map(([n,v])=>metric(H(n),val(v))).join('')+'</div></section>':'');
}
function holdingGain(e){
 const gain=e.price!==null?e.value-e.cost:null;
 return {gain,pct:gain!==null&&e.cost>0?(gain/e.cost*100):null};
}
const holdingWhole=n=>wholeStockVal(n).replace('NT$','');
function holdingCard(e){
 const priced=e.price!==null,{gain,pct}=holdingGain(e),name=H(e.name||e.code),code=H(e.code);
 const signed=(gain>0?'+':'')+holdingWhole(gain??0);
 const pctText=pct===null?'': '（'+(pct>0?'+':'')+pct.toFixed(2)+'%）';
 return '<article class="holding holding-compact"><div class="holding-head"><h3 title="'+name+'"><span>'+name+'</span>'+(e.name&&e.name!==e.code?' <small>'+code+'</small>':'')+'</h3>'+
 '<strong class="holding-gain '+(priced?css(gain,true):'muted')+'" title="未實現損益與報酬率">'+(priced?signed+pctText:'未估值')+'</strong></div>'+
 '<div class="holding-lines"><p class="holding-line"><span>'+num(e.shares)+'股</span><span>均價 '+num(e.cost/e.shares/100)+'</span><span>市價 '+(priced?num(e.price/100):'—')+'</span></p>'+
 '<p class="holding-line holding-totals"><span>成本 <b>'+holdingWhole(e.cost)+'</b></span><span>市值 <b>'+(priced?holdingWhole(e.value):'—')+'</b></span></p>'+
 '<button type="button" class="plain holding-more" data-holding-menu="'+code+'" aria-label="'+name+'：完整明細與買賣／市價" aria-haspopup="dialog">⋯</button></div></article>';
}
function openHoldingMenu(code){
 const portfolio=C.portfolio(db[stockBook].filter(e=>e.date<=today()),months[stockBook]),e=portfolio.holdings.find(x=>x.code===code);
 if(!e)return;
 const priced=e.price!==null,{gain,pct}=holdingGain(e),field=(label,value,cls='')=>'<div><dt>'+label+'</dt><dd class="'+cls+'">'+value+'</dd></div>';
 $('holding-menu-title').textContent=(e.name||e.code)+(e.name&&e.name!==e.code?' '+e.code:'');
 $('holding-menu-detail').innerHTML='<dl class="holding-detail">'+field('股數',num(e.shares)+' 股')+field('平均成本',val(e.cost/e.shares)+'／股')+field('市價',priced?val(e.price)+'／股':'尚未填入')+field('市價更新日期',priced?H(e.quoteDate):'—')+field('總成本',val(e.cost))+field('目前市值',priced?val(e.value):'未估值')+field('未實現損益',priced?(gain>0?'+':'')+val(gain):'—',priced?css(gain,true):'')+field('未實現報酬率',pct===null?'—':(pct>0?'+':'')+pct.toFixed(2)+'%',pct===null?'':css(pct,true))+'</dl>';
 $('holding-menu-trade').dataset.code=code;
 $('holding-menu').showModal();
}
$('holding-menu-close').addEventListener('click',()=>$('holding-menu').close());
$('holding-menu-trade').addEventListener('click',()=>{const code=$('holding-menu-trade').dataset.code;$('holding-menu').close();openForm('quote',null,code,today());});
function stockRecords(title,rows,empty,description,grouped=false){
 const amount=e=>['div','open'].includes(e.type)?val(e.amount):val(e.price)+'／股';
 const quoteLine=e=>{
  const name=e.name&&e.name!==e.code?e.name:'';
  const label=[name,e.code,e.date,amount(e),e.note].filter(Boolean).join('，');
  return '<button class="trade-row quote-row" type="button" data-edit="'+H(e.id)+'" aria-label="'+H(label)+'" title="'+H(label)+'">'+
   '<b class="trade-name">'+H(name||e.code)+(name?' <small>'+H(e.code)+'</small>':'')+'</b>'+
   '<time datetime="'+H(e.date)+'">'+H(e.date.slice(5).replace('-','/'))+'</time>'+
   '<strong class="trade-price">'+amount(e)+'</strong></button>';
 };
 const compact=(e,name,code)=>{
  const qty=e.qty?num(e.qty)+' 股':'';
  const label=[name,code,C.trades[e.type],e.date,qty,amount(e),e.note].filter(Boolean).join('，');
  return '<button class="trade-row" type="button" data-edit="'+H(e.id)+'" aria-label="'+H(label)+'" title="'+H(label)+'">'+
   '<b class="trade-name">'+H(name||code)+(name?' <small>'+H(code)+'</small>':'')+'</b>'+
   '<span class="trade-kind">'+C.trades[e.type]+'</span><time datetime="'+H(e.date)+'">'+H(e.date.slice(5).replace('-','/'))+'</time>'+
   (qty?'<span class="trade-qty">'+qty+'</span>':'<span class="trade-qty" aria-hidden="true"></span>')+
   '<strong class="trade-price">'+amount(e)+'</strong></button>';
 };
 let content='';
 if(grouped){
  const byCode=new Map();
  for(const e of rows){if(!byCode.has(e.code))byCode.set(e.code,[]);byCode.get(e.code).push(e)}
  content=[...byCode].map(([code,group])=>{
   const name=group.find(e=>e.name&&e.name!==code)?.name;
   return '<div class="trade-group" role="group" aria-label="'+H(name?name+' '+code:code)+'">'+group.map(e=>compact(e,name,code)).join('')+'</div>';
  }).join('');
 }else if(rows.length) content='<div class="quote-list">'+rows.map(quoteLine).join('')+'</div>';
 return '<section class="panel"><div class="between"><h2>'+title+'</h2><span class="tag">'+rows.length+' 筆</span></div>'+
 (content||'<p class="empty">'+empty+'</p>')+'<p class="hint">'+description+'</p></section>';
}
function stockValueHero(portfolio,market){
 const cost=portfolio.holdings.reduce((sum,p)=>sum+BigInt(p.cost),0n);
 const field=(label,value)=>'<div><p>'+label+'</p><strong>'+value+'</strong></div>';
 return '<section class="hero stocks stock-value-hero"><div class="stock-value-grid">'+
  field(market.label,market.amount)+field('目前持股總成本',wholeStockVal(cost))+'</div>'+
  '<small>'+(portfolio.missing?portfolio.missing+' 檔未填市價，未列入市值；總成本仍包含這些股票。':'市值依手動更新的市價估算，不含交割帳戶現金。總成本含買進手續費。')+' 摘要金額顯示至整元。</small></section>';
}
function stocksView(){
 const month=months[stockBook],all=db[stockBook],asOf=today(),p=C.portfolio(all.filter(e=>e.date<=asOf),month),rows=all.filter(e=>e.date.slice(0,7)===month).sort((a,b)=>C.cmp(b,a));
 const report=rows.some(e=>e.date>asOf&&['sell','div'].includes(e.type))?C.portfolio(all.filter(e=>e.date.slice(0,7)<=month),month):p;
 const total=p.realized+p.unrealized+p.dividend,market=marketValue(p,wholeStockVal);
 return stockTabs()+monthbar()+(stockBook==='jointStocks'?jointPanel(month):'')+stockValueHero(p,market)+
 '<div class="stats">'+metric('本月已實現損益',wholeStockVal(report.monthRealized),css(report.monthRealized,true))+metric('本月入帳股息',wholeStockVal(report.monthDividend))+metric('累計已實現損益',wholeStockVal(p.realized),css(p.realized,true))+metric('累計入帳股息',wholeStockVal(p.dividend))+metric('未實現損益'+(p.missing?'（部分）':''),p.holdings.length&&p.missing===p.holdings.length?'—':wholeStockVal(p.unrealized),css(p.unrealized,true))+metric(p.missing?'累計損益＋股息（不完整）':'累計損益＋股息',p.missing===p.holdings.length&&p.holdings.length?'—':wholeStockVal(total),css(total,true))+'</div>'+
 '<div class="twocol trade-actions">'+action('＋ 記買賣','trade')+action('＋ 股息','div')+action('更新市價','quote')+'</div>'+
 '<section class="panel"><div class="between"><h2>目前持股</h2><span class="tag">'+p.holdings.length+' 檔</span></div>'+
 (p.holdings.length?'<p class="hint holdings-guide">台幣 · 右上為未實現損益與報酬率 · 點 ⋯ 看明細</p>'+p.holdings.map(holdingCard).join(''):'<p class="empty">還沒有持股。可以記買進，或到「備份」匯入原有的期初持股。</p>')+'<button class="plain opening-action" type="button" data-add="open">記期初持股</button></section>'+
 stockRecords('本月交易紀錄',rows.filter(e=>e.type!=='quote'),'本月尚無交易或股息。','交易以股數記錄，採移動平均成本。買進費用計入成本，賣出費稅從收入扣除。股息填實際入帳總額，不是每股金額。',true)+
 stockRecords('本月市價更新',rows.filter(e=>e.type==='quote'),'本月尚無市價更新。','手動市價只用來估值，不會改變持股數或成本，也不是即時報價。');
}
function stockTabs(){
 const tabs=[['jointStocks','合資投資'],['stocks','個人持股'],['investment','投資總覽']];
 return '<div class="stocktabs" aria-label="選擇投資頁面">'+tabs.map(([key,name])=>'<button type="button" class="plain" data-stock="'+key+'" aria-pressed="'+(stockBook===key)+'">'+name+'</button>').join('')+'</div>';
}
function jointPanel(month){
 const j=C.jointMonth(db.jointStocks,db.funding,month);
 const f=db.funding.filter(e=>e.date.slice(0,7)===month).sort((a,b)=>C.cmp(b,a));
 const members=j.split.map(p=>'<div class="entry"><div><b>'+H(p.partner)+'</b><small>月底淨出資 '+val(p.net)+' · '+num(p.ratio*100)+'%</small></div><span class="'+css(p.allocation,true)+'">'+val(p.allocation)+'</span></div>').join('');
 return '<section class="panel"><div class="between"><h2>合資分潤試算</h2><span class="tag">'+H(month)+'</span></div><div class="stats">'+metric('本月底淨出資',val(j.capital))+metric('本月已實現盈虧＋股息',val(j.amount),css(j.amount,true))+'</div>'+
 (members||'<p class="empty">先新增合資人的投入本金，才會顯示各自分攤。</p>')+
 '<p class="hint">用當月底淨出資比例試算，未賣出漲跌不分。若月中有人增減出資，請依實際協議調整。實際分配請到下方「月結對帳」。</p></section>'+settlePanel(month,j)+
 '<section class="panel"><div class="between"><h2>出資紀錄</h2><button type="button" class="primary" data-fund>＋ 記本金</button></div>'+
 (f.map(e=>row(H(e.partner)+' · '+C.fundingTypes[e.type],H(e.date)+(e.note?'　'+H(e.note):''),(e.type==='take'?'−':'+')+val(e.amount),e.id)).join('')||'<p class="empty">本月沒有本金異動。</p>')+'</section>';
}
function settlePanel(month,j){
 const st=C.settlement(db,month);const canClose=month<today().slice(0,7);
 if(!st)return '<section class="panel"><div class="between"><h2>合資月結對帳</h2><span class="tag">尚未結算</span></div><p class="hint">'+(canClose?'確認各人應分或應補的金額後，即可記實際分款或收回。':'月份結束後可確認結算金額並記錄實分，不會影響目前的試算。')+'</p>'+(canClose&&j.split.length?'<button type="button" class="primary full" data-closemonth>確認這個月的結算</button>':'')+'</section>';
 const lines=st.members.map(p=>'<div class="entry"><div><b>'+H(p.partner)+'</b><small>'+ (p.expected<0?'應補 ':'應分 ')+val(Math.abs(p.expected))+' · '+ (p.expected<0?'已補 ':'已分 ')+val(Math.abs(p.paid))+'</small><small>'+(p.due===0?'已結清':(p.due<0?'待補 ':'待分 ')+val(Math.abs(p.due)))+'</small></div>'+(p.due?'<button type="button" class="plain" data-pay="'+H(p.partner)+'">'+(p.due<0?'記補款':'記實分')+'</button>':'')+'</div>').join('');
 const pay=st.payments.map(p=>row(H(p.partner)+' · '+(st.members.find(r=>r.partner===p.partner).expected<0?'補款':'實分'),H(p.date)+(p.note?'　'+H(p.note):''),val(p.amount),p.id)).join('');
 return '<section class="panel"><div class="between"><h2>合資月結對帳</h2><span class="tag">已確認 '+H(st.closing.date)+'</span></div><div class="stats">'+metric('合計待分',val(st.dueOut))+metric('合計待補',val(st.dueIn))+'</div>'+
 (st.closing.total!==j.amount?'<p class="err">交易已變動，這份結算仍保留原本確認的金額，請核對差額。</p>':'')+lines+
 (pay?'<h2 class="group">實際付款、收款紀錄</h2>'+pay:'<p class="hint">尚未記錄實際分款或補款。</p><button type="button" class="plain full" data-unclose>取消本月結算確認</button>')+
 '<p class="hint">只記帳，不會真的轉帳。實分或補款不會再次算進股息與損益。</p></section>';
}
function marketValue(p,display=val){
 const label='目前持股市值'+(p.missing&&p.missing<p.holdings.length?'（部分）':'');
 const amount=p.holdings.length&&p.missing===p.holdings.length?'未填市價':display(p.assets);
 const missing=p.missing?'<p class="hint">'+p.missing+' 檔未填市價，未列入估值。</p>':'';
 return {label,amount,missing};
}
function investmentSummary(month,detail){
 const asOf=today(),keys=['stocks','jointStocks'],[personal,joint]=keys.map(key=>C.portfolio(db[key].filter(e=>e.date<=asOf),month));
 const [p,j]=keys.map(key=>C.portfolio(db[key].filter(e=>e.date.slice(0,7)<=month),month));
 const set=C.settlement(db,month),count=personal.holdings.length+joint.holdings.length,missing=personal.missing+joint.missing;
 const cents=BigInt(personal.assets)+BigInt(joint.assets);
 const whole=fmt.format(cents/100n).replace(/^\$/,'NT$');
 const total=whole+(cents%100n?'.'+String(cents%100n).padStart(2,'0').replace(/0$/,''):'');
 const combined=count&&count===missing?'未填市價':total;
 const combinedLabel='兩帳持股市值合計'+(missing&&missing<count?'（部分）':'');
 const book=(key,title,transactions,portfolio,extra='')=>{
  const m=marketValue(portfolio);
  const list=detail?'<details class="invest-holdings"><summary>目前持股（'+portfolio.holdings.length+' 檔）</summary>'+
   (portfolio.holdings.map(e=>'<div class="entry"><div><b>'+H(e.name||e.code)+'</b><small>'+H(e.code)+' · '+num(e.shares)+' 股</small></div><span>'+(e.price===null?'未估值':val(e.value))+'</span></div>').join('')||'<p class="empty">目前沒有持股。</p>')+'</details>':'';
  return '<section class="panel"><div class="between"><h2>'+title+'</h2><button class="plain" type="button" data-jump="'+key+'" aria-label="'+title+'：看明細">看明細</button></div><div class="stats">'+metric('已實現損益',val(transactions.monthRealized),css(transactions.monthRealized,true))+metric('現金股息',val(transactions.monthDividend))+metric(m.label,m.amount)+(key==='jointStocks'&&set?metric('待分配',val(set.dueOut))+metric('待補回',val(set.dueIn)):'')+'</div>'+m.missing+extra+list+'</section>';
 };
 return '<section class="panel invest-summary"><div class="between"><h2>投資總覽</h2><span class="tag">'+H(month)+'</span></div><div class="stats">'+metric(combinedLabel,combined)+'</div>'+
 '<p class="hint">合計包含整個合資帳的股票，不等於你的個人資產，不含現金或出資本金。</p>'+
 (missing?'<p class="hint">兩帳共有 '+missing+' 筆持股未填市價，未列入估值。</p>':'')+
 '<p class="hint">市值採最後手動輸入的價格，不隨月份切換。已實現損益、股息與合資結算依所選月份。</p></section>'+
 book('stocks','個人股票',p,personal)+book('jointStocks','合資股票',j,joint,'<p class="hint">'+(set?'本月已確認結算。':'本月尚未確認結算。')+'</p>');
}
function investmentView(){return stockTabs()+monthbar()+investmentSummary(months.investment,true);}
function overviewTabs(){
 return '<div class="period-tabs" aria-label="統計期間">'+[['month','月結'],['year','年度統計']].map(([k,name])=>
 '<button type="button" class="plain" data-period="'+k+'" aria-pressed="'+(overviewMode===k)+'">'+name+'</button>').join('')+'</div>';
}
function annualView(){
 const years=new Set([today().slice(0,4),overviewYear]);
 for(const key of ['stocks','jointStocks','funding'])for(const row of db[key])years.add(row.date.slice(0,4));
 for(const row of db.closings)years.add(row.month.slice(0,4));
 const y=overviewYear,a=C.annual(db,y);
 const panel=(title,stats,note='')=>'<section class="panel"><h2>'+title+'</h2><div class="stats">'+stats+'</div>'+(note?'<p class="hint">'+note+'</p>':'')+'</section>';
 const stockKPIs=x=>metric('已實現損益',val(x.realized),css(x.realized,true))+metric('現金股息',val(x.dividend));
 const brief=(label,n,cl)=>'<div><dt>'+label+'</dt><dd class="'+cl+'">'+val(n)+'</dd></div>';
 return '<div class="annual-picker">'+sel('統計年度','overview-year',[...years].sort().reverse().map(v=>[v,v+' 年']),y)+'</div>'+
 top('','各帳各算',H(y)+' 年度','依紀錄日期加總，個人股票與合資股票分開看。')+
 panel('個人股票',stockKPIs(a.stocks),'只計當年賣出損益及入帳股息，不含未實現漲跌。')+
 panel('合資股票',stockKPIs(a.jointStocks)+metric('投入本金',val(a.put))+metric('退回本金',val(a.take))+metric('已確認結算',num(a.closed)+' 個月'),'這是整個合資帳的數字；本金不是收入，也不計入損益。')+
 '<section class="panel"><h2>逐月統計</h2><p class="hint">股票欄為已實現損益加現金股息；點月份可回到該月月結。</p><div class="annual-months">'+
 a.months.map((r,i)=>'<article><button class="plain" type="button" data-annual-month="'+r.month+'" aria-label="'+(i+1)+' 月月結">'+(i+1)+' 月</button><dl>'+
 brief('個人股票',r.stocks.realized+r.stocks.dividend,css(r.stocks.realized+r.stocks.dividend,true))+
 brief('合資股票',r.jointStocks.realized+r.jointStocks.dividend,css(r.jointStocks.realized+r.jointStocks.dividend,true))+'</dl></article>').join('')+'</div></section>';
}
function overviewView(){
 if(overviewMode==='year')return overviewTabs()+annualView();
 const month=months.overview,c=C.cash(db.personal,month),s=C.cash(db.stall,month);
 const cashPanel=(key,title,x)=>'<section class="panel"><div class="between"><h2>'+title+'</h2><button class="plain" type="button" data-jump="'+key+'">看明細</button></div><div class="stats">'+metric(key==='personal'?'收入合計':'收入',val(x.income))+metric('支出',val(x.out))+metric(key==='stall'?'營業淨利':'結餘',val(x.net),css(x.net))+(key==='stall'?metric('銷售日',num(x.days)+' 天'):'')+'</div></section>';
 return overviewTabs()+monthbar()+top('','各帳各算',H(month),'不把股票買進列為生活支出，也不把合資資產算成個人持股。')+
 cashPanel('personal','個人收支',c)+cashPanel('stall','攤販營運',s)+investmentSummary(month,false);
}
function backupView(){
 return top('','資料留在本機','備份三本帳','不需綁銀行、券商或匯入舊試算表。')+
 '<section class="panel"><h2>整本帶走</h2><p class="hint note">JSON 備份包含個人、攤販（含日常支出）、個人股票和合資的資料，換手機或重新安裝前請先匯出。不要公開分享備份。</p><button type="button" class="primary full" data-export>匯出備份（JSON）</button><button type="button" class="plain full" data-import>用備份還原</button><input type="file" class="hide" id="file" accept=".json,application/json" aria-label="選擇三本帳備份"></section>'+
 '<section class="panel"><h2>匯入出國小幫手旅費</h2><p class="hint">先在出國小幫手的「外幣預算」選「匯出給三本帳（JSON）」。這裡只新增到個人國外旅遊，不會覆蓋舊帳。若已手動記過同一筆，請先比對。</p><button type="button" class="plain full" data-trip-pocket>選旅費檔並預覽</button><input class="hide" type="file" id="trip-pocket-file" accept=".json,application/json" aria-label="選擇旅費檔"></section>'+
 '<section class="panel"><h2>分帳匯出 CSV</h2><p class="hint">選月份和帳本，可在試算表開啟，不需上傳到雲端。</p>'+monthbar()+sel('匯出帳本','export-key',Object.entries(sheetLabels),'personal')+'<button type="button" class="plain full" data-csv>匯出該月 CSV</button></section>'+
 '<section class="panel"><h2>匯入期初持股</h2><p class="hint">先下載範本，可在試算表填寫股票代號、實有股數和總成本，存成 UTF-8 CSV。代號欄請用文字格式保留前導零。只匯入期初持股，不會匯入歷史交易或覆蓋舊資料。</p>'+
 sel('匯入到','opening-key',[['stocks','個人股票'],['jointStocks','合資股票']],'stocks')+inp('未填日期時使用','opening-date','date',today())+
 '<button type="button" class="plain full" data-template>下載期初持股 CSV 範本</button><button type="button" class="primary full" data-opening>選 CSV 並預覽</button><input class="hide" type="file" id="opening-file" accept=".csv,text/csv" aria-label="選擇期初持股 CSV"></section>'+
 '<section class="panel"><h2>先試幾筆假資料</h2><p class="hint">試用時可用假資料，點一筆紀錄即可編輯或刪除。正式網址若改變，本機資料不會自動搬移，請先匯出再還原。</p><p class="hint">清除瀏覽器資料、移除 App 或更換手機可能遺失紀錄；試用版沒有跨裝置同步。</p></section>'+
 (recovery?'<section class="panel"><h2>偵測到舊資料無法讀取</h2><p>原始資料仍在裝置內，未被覆蓋。</p><button type="button" class="plain full" data-raw>下載原始資料</button></section>':'');
}
const SC=typeof ShiftCalendar==='undefined'?null:ShiftCalendar;
let shiftDb=SC?.empty(),shiftMonth=today().slice(0,7),shiftEdit='',shiftSettings=false,shiftError=false,shiftImport=false;
if(SC)try{const raw=localStorage.getItem(SC.KEY);if(raw)shiftDb=SC.parse(JSON.parse(raw));}catch{shiftError=true}
function shiftSave(candidate,allowRestore=false){
 if(shiftError&&!allowRestore)throw Error('原班表無法讀取，請用有效的班表備份還原。');
 const clean=SC.parse(candidate);
 try{localStorage.setItem(SC.KEY,JSON.stringify(clean));}catch{throw Error('無法儲存班表，請檢查裝置的儲存空間。')}
 shiftDb=clean;shiftError=false;
}
const shiftButton=(title,action,detail='',css='plain')=>'<button type="button" class="'+css+'" data-shift="'+action+'"'+detail+'>'+title+'</button>';
const shiftReminderName='三本帳班表提醒';
function shiftReminderTitle(date,memo,shift){
 return '班表 '+date+'｜'+(memo.trim().replace(/\s+/g,' ')||(shift==='未設定'?'班表備忘':shift));
}
function shiftReminderURL(title){
 const params=new URLSearchParams({name:shiftReminderName,input:'text',text:title});
 return 'shortcuts://run-shortcut?'+params.toString().replace(/\+/g,'%20');
}
function shiftView(){
 if(!SC)return '<section class="panel">班表尚未載入，請連網後重新開啟。</section>';
 const asof=today(),ds=SC.monthDates(+shiftMonth.slice(0,4),+shiftMonth.slice(5)),year=+shiftMonth.slice(0,4),configured=!!shiftDb.settings.anchor;
 const options=SC.types.map(x=>[x,x]),date=shiftEdit;
 const editor=date?'<section class="panel"><h2>'+H(date)+' 班別</h2>'+(SC.holiday(date,shiftDb)?'<p class="hint">'+H(SC.holiday(date,shiftDb))+'</p>':'')+sel('當日班別','shift-override',[['','依輪班規則'],...options],shiftDb.days[date]?.shift||'')+
 '<label>備忘錄（選填）<textarea id="shift-memo" rows="3" maxlength="300" placeholder="例如：交接事項、要帶的東西">'+H(shiftDb.memos[date]||'')+'</textarea></label>'+
 '<p class="hint">清空文字再儲存即可移除備忘。</p>'+
 '<div class="twocol">'+shiftButton('取消','close-day')+shiftButton('儲存','save-day','','primary')+'</div>'+
 shiftButton('用 iPhone 設提醒','reminder','','plain full')+
 '<details class="tight"><summary>第一次使用？設定 iPhone 捷徑</summary><p class="hint">在「捷徑」新增一個捷徑，命名為「三本帳班表提醒」。加入「新增提醒事項」，把標題選為「捷徑輸入」，通知選「在某個時間」，日期與時間選「每次都詢問」。回到這裡再點「用 iPhone 設提醒」。</p><p class="hint">班表的日期和備忘會帶進提醒標題。通知日期與時間在捷徑內選擇；更新備忘不會同步改動已建立的提醒。</p>'+
 '<a href="shortcuts://create-shortcut">打開捷徑新增</a>'+shiftButton('複製提醒文字','copy-reminder','','plain full')+'</details></section>':'';
 const cal='<div class="shift-grid">'+['日','一','二','三','四','五','六'].map(s=>'<div class="shift-week">'+s+'</div>').join('')+
 '<div aria-hidden="true"></div>'.repeat(SC.date(ds[0]).getUTCDay())+ds.map(d=>{
   const s=SC.shift(d,shiftDb),h=SC.holiday(d,shiftDb),memo=!!shiftDb.memos[d];
   const c=s==='早班'?'early':s==='晚班'?'late':s==='未設定'?'unset':'rest';
   return shiftButton('<b>'+Number(d.slice(-2))+'</b><span>'+s+'</span>'+(memo?'<i class="shift-memo-dot" aria-hidden="true"></i>':''),'day',' data-shift-day="'+d+'" aria-label="'+H(d+' '+s+(h?' '+h:'')+(memo?' 有備忘':''))+'"'+(d===asof?' aria-current="date"':''),'shift-cell '+c);
 }).join('')+'</div>';
 const setup=shiftSettings||!configured||shiftError?'<section class="panel"><h2>輪班設定</h2>'+
 inp('起始日期','shift-anchor','date',shiftDb.settings.anchor,'min="1900-01-01" max="9999-12-31"')+
 sel('起始週班別','shift-first',[['','請選擇'],...options.slice(0,2)],shiftDb.settings.first)+
 '<p class="hint">沿用「我的輪班」規則：每週一換班，國定假日和週末預設休假，假期不會打斷換班週期。</p>'+
 shiftButton('儲存班制','save-settings','','primary full')+
 '<h3>移轉或備份班表</h3><p class="hint">先到「我的輪班 → 設定」匯出 JSON，再到這裡匯入。舊「我的輪班」備份只帶入班制、手動班別與自訂假日。從這裡匯出的三本帳班表備份包含每日備忘，與帳務備份分開。</p>'+
 '<div class="twocol">'+shiftButton('匯入班表','import')+shiftButton('匯出班表','export')+'</div>'+
 '<input class="hide" type="file" id="shift-file" accept=".json,application/json" aria-label="選擇班表備份"></section>':'';
 return '<section class="panel shift-panel"><div class="between"><h2>月曆班表</h2>'+shiftButton('班表設定','settings',' aria-expanded="'+(shiftSettings||!configured||shiftError)+'"')+'</div>'+
 '<div class="month">'+shiftButton('‹','prev',' aria-label="上個月"')+'<input id="shift-month" aria-label="顯示班表月份" type="month" min="1900-01" max="9999-12" value="'+shiftMonth+'">'+shiftButton('›','next',' aria-label="下個月"')+shiftButton('本月','now')+'</div>'+
 '<p class="hint">'+(configured?'點日期可查看、改班或寫備忘；有圓點表示有備忘。':'可先匯入原 App 備份，或在下方設定班制。')+'</p>'+
 (year!==2027&&!shiftDb.confirmedYears.includes(year)?'<p class="hint">本年度未內建完整假日，班表請以公司公告為準。</p>':'')+
 (shiftError?'<p class="hint" role="alert">無法讀取原班表，請用班表備份還原。</p>':'')+cal+'</section>'+editor+setup;
}
async function shiftFile(file){
 if(!file||shiftImport||!SC)return;
 shiftImport=true;
 try{
  if(file.size>10000000)throw Error('班表備份檔案過大。');
  const next=SC.parse(JSON.parse(await file.text())),count=Object.keys(next.days).length,memos=Object.keys(next.memos).length;
  if(tab!=='shift'||!await confirmAction('將匯入輪班設定與 '+count+' 天手動班別及 '+memos+' 則備忘，取代目前的班表和備忘，不會更動三本帳的帳務。','匯入班表'))return;
  shiftSave(next,true);shiftEdit='';shiftSettings=false;
  shiftMonth=next.settings.anchor?.slice(0,7)||today().slice(0,7);
  render();flash('已匯入班表');
 }catch(err){flash('未匯入班表：'+(err instanceof SyntaxError?'請選擇有效的 JSON 備份。':err.message));}
 finally{shiftImport=false}
}
function shiftClick(b){
 const a=b.dataset.shift;
 if(a==='reminder'||a==='copy-reminder'){
  if(!SC.dateOk(shiftEdit))return;
  const title=shiftReminderTitle(shiftEdit,$('shift-memo').value,SC.shift(shiftEdit,shiftDb));
  if(a==='reminder'){location.href=shiftReminderURL(title);return;}
  if(!navigator.clipboard?.writeText){flash('無法使用剪貼簿，可長按備忘文字自行複製。');return;}
  navigator.clipboard.writeText(title).then(()=>flash('已複製，可貼到 iPhone 提醒事項。')).catch(()=>flash('無法複製，可長按備忘文字自行複製。'));
  return;
 }
 if(a==='import'){$('shift-file').click();return;}
 if(a==='export'){dl('三本帳_班表備份_'+today()+'.json',JSON.stringify(shiftDb,null,2),'application/json');return;}
 if(a==='settings'){
  if(!shiftDb.settings.anchor||shiftError){$('shift-anchor')?.focus();return;}
  shiftSettings=!shiftSettings;render();if(shiftSettings)$('shift-anchor')?.focus();else document.querySelector('[data-shift="settings"]')?.focus();return;
 }
 if(a==='day'){
  if(!SC.dateOk(b.dataset.shiftDay))return;
  shiftEdit=b.dataset.shiftDay;render();$('shift-override')?.focus();return;
 }
 const prevEdit=shiftEdit;
 if(a==='close-day')shiftEdit='';
 if(a==='prev'||a==='next'||a==='now'){shiftMonth=a==='now'?today().slice(0,7):SC.move(shiftMonth,a==='prev'?-1:1);shiftEdit=''}
 if(a==='save-settings'){
  const anchor=$('shift-anchor').value,first=$('shift-first').value;
  if(!SC.dateOk(anchor)||!SC.types.slice(0,2).includes(first))throw Error('請選擇有效的起始日期和早班／晚班。');
  shiftSave({...shiftDb,settings:{anchor,first}});shiftSettings=false;shiftMonth=anchor.slice(0,7);shiftEdit='';flash('已儲存班制');
 }
 if(a==='save-day'){
  if(!SC.dateOk(shiftEdit))return;
  const s=$('shift-override').value,days={...shiftDb.days},memos={...shiftDb.memos},memo=$('shift-memo').value.trim();
  if(s)days[shiftEdit]={shift:s};else delete days[shiftEdit];
  if(memo)memos[shiftEdit]=memo;else delete memos[shiftEdit];
  shiftSave({...shiftDb,days,memos});shiftEdit='';flash('已儲存');
 }
 render();
 if((a==='close-day'||a==='save-day')&&prevEdit)document.querySelector('[data-shift-day="'+prevEdit+'"]')?.focus();
}

function render(){
 $('heading').textContent=tab==='overview'&&overviewMode==='year'?'年度統計':labels[tab];
 $('main').innerHTML=tab==='overview'?overviewView():tab==='backup'?backupView():tab==='shift'?shiftView():tab==='stocks'?(stockBook==='investment'?investmentView():stocksView()):cashView();
 document.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-current',String(b.dataset.tab===tab)));status();
}
const inp=(title,id,type,value,attrs='')=>'<label>'+title+'<input id="'+id+'" type="'+type+'" value="'+H(value??'')+'" '+attrs+'></label>';
const sel=(title,id,list,value)=>'<label>'+title+'<select id="'+id+'">'+list.map(([k,s])=>'<option value="'+H(k)+'" '+(k===value?'selected':'')+'>'+H(s)+'</option>').join('')+'</select></label>';
const cashOpts=(k,t)=>C.kinds[k][t].map(n=>[n,C.cashCategory(db,n)]);
const tripOpts=Object.entries(C.currencies).map(([code,label])=>[code,label+' '+code]);
const dollars='inputmode="decimal" pattern="[0-9]+([.][0-9]{1,2})?"';
const feeSettingsKey=key=>KEY+'-broker-fee-'+key;
function savedFeeConfig(key){
 try{
  const v=JSON.parse(localStorage.getItem(feeSettingsKey(key)));
  if(!v||!Number.isSafeInteger(v.minimum)||v.minimum<0||v.minimum>1e12)return null;
  C.brokerRate(v.rate);return v;
 }catch{return null}
}
const entryType=()=>$('type')?.value??$('fields').querySelector('[name="trade-choice"]:checked')?.value;
function tradePicker(options,current){
 return '<fieldset class="trade-picker"><legend>選擇操作</legend><div class="trade-options">'+options.map(([value,label])=>'<label><input type="radio" name="trade-choice" value="'+value+'"'+(current===value?' checked':'')+'><span>'+label+'</span></label>').join('')+'</div></fieldset>';
}
function openForm(type,id=null,code='',date=null,category=null){
 const newTrade=!id&&type==='trade',quickMarket=!id&&type==='quote',quick=newTrade||quickMarket;
 if(newTrade)type='buy';
 const key=type==='put'||type==='take'||(tab==='stocks'&&stockBook==='jointStocks'&&db.funding.some(e=>e.id===id))?'funding':tab==='stocks'?stockBook:tab;
 const old=id?db[key].find(e=>e.id===id):null;if(id&&!old)return;
 type=old?.type??type; const same=code?db[key].filter(e=>e.code===code&&e.name).sort((a,b)=>C.cmp(b,a))[0]:null;
 edit={key,id,type,allowUnassigned:key==='stall'&&old?.type==='in'&&!old.shift,legacySell:old?.type==='sell'&&old.tax===undefined};
 let fields=inp('日期','date','date',old?.date??date??(months[monthKey()]===today().slice(0,7)?today():months[monthKey()]+'-01'),'required');
 if(key==='funding'){
  const names=[...new Set(db.funding.map(x=>x.partner))];
  fields+=sel('本金異動','type',Object.entries(C.fundingTypes),type)+inp('合資人暱稱','partner','text',old?.partner??'','list="partners" placeholder="例如：我" maxlength="28" required')+
   '<datalist id="partners">'+names.map(name=>'<option value="'+H(name)+'"></option>').join('')+'</datalist>'+
   inp('本金金額（新台幣）','amount','text',moneyInput(old?.amount),dollars+' required')+'<p class="hint">只記投入或退回的本金，不要把股息或分潤當本金填入。同一人請使用同一個暱稱。</p>';
 }else if(tab==='stocks'){
  fields+=quick?tradePicker([['buy','買進'],['sell','賣出'],...(quickMarket?[['quote','更新市價']]:[])],type):sel('記錄類型','type',Object.entries(C.trades),type);
  fields+='<div class="twocol">'+inp('台股代號','code','text',old?.code??code,'placeholder="例如 0050" autocomplete="off" maxlength="12" required')+inp('中文名稱（選填）','stockname','text',old?.name??same?.name??'','placeholder="例如 元大台灣50" maxlength="40"')+'</div>';
  fields+='<div id="tradeQty">'+inp('股數（不是張數）','qty','number',old?.qty??'','min="1" step="1"')+'</div>';
  fields+='<div id="tradePrice">'+inp('每股價格','price','text',moneyInput(old?.price),dollars)+'</div>';
  const config=savedFeeConfig(key);
  fields+='<div id="tradeFee"><label><span id="fee-label">券商手續費</span><input id="fee" type="text" value="'+H(moneyInput(old?.fee===undefined?undefined:old.fee-(old.tax??0)))+'" '+dollars+'></label>'+
   '<p class="hint" id="broker-fee-result" aria-live="polite"></p><details id="fee-settings"><summary>設定手續費試算</summary><div class="twocol">'+
   inp('折扣後費率（%）','fee-rate','text',config?.rate??'','inputmode="decimal" pattern="[0-9]{1,2}([.][0-9]{1,6})?" placeholder="例如 0.1425"')+
   inp('最低手續費（台幣）','fee-min','text',moneyInput(config?.minimum),dollars+' placeholder="無低消填 0"')+
   '</div><button type="button" class="plain" id="save-fee-settings">設為本帳本預設</button><p class="hint" id="fee-settings-note" aria-live="polite">請依券商及整股／零股條件填寫。清空兩欄再按儲存預設，就可取消。</p></details></div>';
  fields+='<div id="tradeTax">'+sel('賣出證交稅類型','tax-kind',[['','請選類型／手動填稅額'],['stock','一般股票 0.3%'],['etf','一般 ETF 0.1%'],['day','符合優惠的現股當沖 0.15%']],C.knownTaxKind(old?.code??code))+
   inp('實際證交稅（選填，可覆蓋試算）','tax-actual','text',moneyInput(old?.tax),dollars+' placeholder="留空用試算；免稅可填 0"')+
   '<p class="hint" id="trade-tax-result" aria-live="polite"></p><p class="hint">試算以單筆成交額計，實扣以券商對帳單為準。債券 ETF、部分當沖或多筆合併請填對帳單稅額。</p></div>'+
   '<p class="hint" id="legacy-fees">這是舊紀錄，原本的手續費與證交稅合計保留，不再加一次稅。</p>';
  fields+='<div id="tradeDiv">'+inp('實際入帳股息總額','amount','text',moneyInput(old?.type==='div'?old.amount:undefined),dollars)+'</div>';
  if(quick)fields+='<p class="hint" id="trade-mode-hint" aria-live="polite"></p>';
  fields+='<div id="tradeOpen">'+inp('期初持股總成本','open-total','text',moneyInput(old?.type==='open'?old.amount:undefined),dollars)+'</div>';
 }else{
  fields+=sel('類型','type',[['in',tab==='stall'?'營業收入':'收入'],['out',tab==='stall'?'營業支出':'支出']],type)+sel('分類','cat',cashOpts(tab,type),old?.cat??category)+'<div id="base-cash">'+
  (key==='stall'?stallMathField(old?.amount):inp('金額（新台幣）','amount','text',moneyInput(old?.travel?undefined:old?.amount),dollars+' required'))+'</div>';
  if(key==='stall'){
   fields+='<div id="stall-shift-wrap">'+sel('營收班別','stall-shift',[['',edit.allowUnassigned?'未分班（舊紀錄）':'請選擇班別'],...Object.entries(C.stallShifts)],old?.shift??'')+'</div>';
  }
  if(key==='personal'){
   const t=old?.travel;
   fields+='<div id="fx-fields" class="hide">'+inp('旅遊名稱（選填）','fx-trip','text',t?.trip??'','placeholder="例如：韓國旅行" maxlength="36"')+
    sel('原幣幣別','fx-currency',tripOpts,t?.currency??'KRW')+inp('原幣金額','fx-amount','text',moneyInput(t?.foreign),dollars)+
    '<div id="fx-rate-wrap">'+inp('匯率：1 單位外幣等於幾元台幣','fx-rate','text',t?.rate??'','inputmode="decimal" placeholder="例如 0.024（僅示意）"')+'</div>'+
    inp('實際扣款台幣（選填）','fx-actual','text',moneyInput(t?.actual??undefined),dollars)+
    '<p id="fx-result" class="hint" aria-live="polite">填原幣金額，再輸入匯率或實扣台幣。</p><p class="hint">如果還沒入帳，先用匯率試算；入帳後可編輯同一筆填實扣，不用再新增。</p></div>';
  }
 }
 fields+=inp('備註（選填）','entrynote','text',old?.note??'','maxlength="240"');
 $('edit-title').textContent=id?'編輯紀錄':category==='國外旅遊'?'國外旅遊支出':key==='funding'?'新增本金紀錄':tab==='stocks'?(newTrade?'記買賣':quickMarket?'買賣／市價':C.trades[type]):type==='in'?'新增收入':'新增支出';
 $('fields').innerHTML=fields;$('form-error').textContent='';$('remove').classList.toggle('hide',!id);
 if(tab==='stocks'&&key!=='funding')tradeFields();
 if(key==='personal')travelFields();
 if(key==='stall'){stallShiftFields();stallMathPreview();}
 $('edit').showModal();
}
function stallMathField(amount){
 return inp('金額（新台幣）','amount','text',moneyInput(amount),'inputmode="decimal" autocomplete="off" maxlength="160" placeholder="例如 120＋80－30" aria-describedby="stall-math-result" required')+
  '<div class="row stall-math-actions"><button type="button" class="plain" data-math-op="+" aria-label="插入加號">＋</button><button type="button" class="plain" data-math-op="-" aria-label="插入減號">－</button><p id="stall-math-result" class="hint" aria-live="polite"></p></div>';
}
function openStallDaily(){
 const month=months.stall,asOf=today();
 edit={key:'stallDaily',date:asOf.startsWith(month)?asOf:month+'-01'};
 showEdit('記日常支出','<p class="hint">加到 '+H(month)+' 的日常支出，不扣營業淨利。</p>'+stallMathField());
 stallMathPreview();
}
function stallMathPreview(){
 const out=$('stall-math-result'),field=$('amount');if(!out||!field)return;
 if(!field.value.trim()){out.textContent='可直接輸入金額或加減算式。';return;}
 try{out.textContent='將入帳 '+val(C.moneySum(field.value));}
 catch(err){out.textContent=/[+＋－−-]\s*$/.test(field.value)?'請接著輸入下一個金額。':err.message;}
}
$('fields').addEventListener('pointerdown',e=>{
 if(e.target.closest('[data-math-op]')&&document.activeElement===$('amount'))e.preventDefault();
});
$('fields').addEventListener('click',e=>{
 const b=e.target.closest('[data-math-op]'),field=$('amount');if(!b||!field)return;
 const op=b.dataset.mathOp;if(op!=='+'&&op!=='-')return;
 let start=field.selectionStart??field.value.length,end=field.selectionEnd??start;
 if(start===end&&end===field.value.length&&/[+＋－−-]$/.test(field.value))start--;
 if(field.value.length-end+start+1>160)return;
 field.setRangeText(op,start,end,'end');field.focus({preventScroll:true});stallMathPreview();
});
function stallShiftFields(){
 const select=$('stall-shift'),wrap=$('stall-shift-wrap');if(!select||!wrap)return;
 const on=entryType()==='in';
 wrap.classList.toggle('hide',!on);select.disabled=!on;select.required=on&&!edit.allowUnassigned;
}
function tradeFields(){
 const type=entryType(),trade=['buy','sell'].includes(type);
 for(const [n,on] of [['Qty',trade||type==='open'],['Price',trade||type==='quote'],['Fee',trade],['Div',type==='div'],['Open',type==='open']]){
  const g=$('trade'+n);g.classList.toggle('hide',!on);g.querySelector('input').disabled=!on;
 }
 const hint=$('trade-mode-hint');
 if(hint)hint.textContent=type==='quote'?'填最新每股市價，只更新估值，不會改股數。':'填實際成交的股數和價格。';
 const legacy=type==='sell'&&edit.legacySell;
 $('fee-settings').classList.toggle('hide',legacy);
 $('fee-settings').querySelectorAll('input').forEach(e=>e.disabled=!trade||legacy);
 $('broker-fee-result').classList.toggle('hide',legacy);
 const tax=type==='sell'&&!edit.legacySell;
 $('tradeTax').classList.toggle('hide',!tax);
 $('tradeTax').querySelectorAll('input,select').forEach(e=>e.disabled=!tax);
 $('legacy-fees').classList.toggle('hide',type!=='sell'||!edit.legacySell);
 $('fee-label').textContent=type==='sell'&&edit.legacySell?'原費用與交易稅合計':'券商手續費';
 previewBrokerFee();if(tax)previewSaleTax();
}
function feeConfig(){
 const rate=$('fee-rate').value.trim(),min=$('fee-min').value.trim();
 if(!rate&&!min)return null;
 if(!rate||!min)throw Error('請填手續費率及最低手續費，沒有低消請填 0。');
 C.brokerRate(rate);
 return {rate,minimum:C.money(min)};
}
function currentBrokerFee(){
 const actual=$('fee').value.trim();
 if(actual||entryType()==='sell'&&edit.legacySell)return C.money(actual||'0');
 const cfg=feeConfig();
 return cfg?C.brokerFee(Number($('qty').value),C.money($('price').value),cfg.rate,cfg.minimum):0;
}
function previewBrokerFee(){
 const out=$('broker-fee-result'),type=entryType();
 if(!out||!['buy','sell'].includes(type)||type==='sell'&&edit.legacySell)return;
 const actual=$('fee').value.trim();
 $('fee').placeholder='填實扣金額可覆蓋試算';
 try{
  if(actual){out.textContent='使用填入的券商手續費 '+val(currentBrokerFee());return;}
  const cfg=feeConfig();
  if(!cfg){out.textContent='尚未設定試算。可填實際手續費，留空會以 0 元記錄。';return;}
  if(!$('qty').value||!$('price').value){out.textContent='填股數和價格後，會依設定試算。';return;}
  const fee=currentBrokerFee();
  $('fee').placeholder=moneyInput(fee);
  out.textContent='預估券商手續費 '+val(fee)+'（'+cfg.rate+'%，最低 '+val(cfg.minimum)+'）';
 }catch(err){out.textContent=err.message}
}
$('fields').addEventListener('click',e=>{
 if(e.target.id!=='save-fee-settings'||!['stocks','jointStocks'].includes(edit.key))return;
 const note=$('fee-settings-note');
 try{
  const cfg=feeConfig(),key=feeSettingsKey(edit.key);
  if(cfg){localStorage.setItem(key,JSON.stringify(cfg));note.textContent='已儲存這本帳的預設。下次新增買賣會自動帶入。';}
  else{localStorage.removeItem(key);note.textContent='已清除這本帳的預設。';}
 }catch(err){note.textContent=err.message}
});
function currentSaleTax(){
 const actual=$('tax-actual').value.trim();
 return actual?C.money(actual):C.saleTax(Number($('qty').value),C.money($('price').value),$('date').value,$('tax-kind').value);
}
function previewSaleTax(){
 if(!document.getElementById('trade-tax-result')||entryType()!=='sell'||edit.legacySell)return;
 const out=$('trade-tax-result'),actual=$('tax-actual').value.trim();
 if(!actual&&(!$('qty').value||!$('price').value)){out.textContent='輸入成交股數和每股價格後，會顯示預估證交稅。';return;}
 try{
  const amount=currentSaleTax(),fee=currentBrokerFee();
  out.textContent=(actual?'使用填入的證交稅 ':'預估證交稅 ')+val(amount)+' · 費稅合計 '+val(fee+amount);
 }catch(err){out.textContent=err.message}
}
const inTravel=()=>$('type')?.value==='out'&&$('cat')?.value==='國外旅遊';
function getFx(){
 const currency=$('fx-currency').value, r=$('fx-rate').value.trim(), a=$('fx-actual').value.trim();
 return {currency,foreign:C.money($('fx-amount').value),rate:currency==='TWD'?'1':r||null,actual:a?C.money(a):null,trip:$('fx-trip').value.trim()};
}
function travelFields(){
 const on=inTravel(),fx=$('fx-fields'),base=$('base-cash');if(!fx||!base)return;
 fx.classList.toggle('hide',!on);base.classList.toggle('hide',on);base.querySelector('input').disabled=on;
 fx.querySelectorAll('input,select').forEach(e=>{e.disabled=!on});
 const local=$('fx-currency').value==='TWD';$('fx-rate-wrap').classList.toggle('hide',local);$('fx-rate').disabled=local||!on;
 if(!on)return;
 try{
  if(!$('fx-amount').value.trim()){$('fx-result').textContent='填原幣金額，再輸入匯率或實扣台幣。';return;}
  const t=getFx(),x=C.convertFx(t);
  $('fx-result').textContent=(x.actual===null?'折合台幣：':'將記入實際扣款：')+val(x.amount)+(x.actual!==null&&x.estimated!==null?'（匯率試算 '+val(x.estimated)+'）':'');
 }catch(err){$('fx-result').textContent=err.message}
}
$('fields').addEventListener('input',e=>{
 if(e.target.id.startsWith('fx-'))travelFields();
 if(e.target.id==='amount'&&['stall','stallDaily'].includes(edit?.key))stallMathPreview();
 if(e.target.id==='code'&&$('tax-kind'))$('tax-kind').value=C.knownTaxKind(e.target.value.trim().toUpperCase());
 if(['qty','price','code','fee','tax-actual','date','fee-rate','fee-min'].includes(e.target.id)){previewBrokerFee();previewSaleTax();}
});
$('fields').addEventListener('change',e=>{
 if(e.target.name==='trade-choice'){
  if((edit.type==='quote')!==(e.target.value==='quote'))$('price').value='';
  edit.type=e.target.value;$('form-error').textContent='';tradeFields();return;
 }
 if(['tax-kind','date'].includes(e.target.id))previewSaleTax();
 if(e.target.id==='type'){
  if(['stocks','jointStocks'].includes(edit.key))tradeFields();
  else if(['personal','stall'].includes(edit.key))$('cat').innerHTML=cashOpts(edit.key,e.target.value).map(([v,n])=>'<option value="'+H(v)+'">'+H(n)+'</option>').join('');
 }
 if(edit.key==='personal'&&['type','cat','fx-currency'].includes(e.target.id))travelFields();
 if(edit.key==='stall'&&e.target.id==='type')stallShiftFields();
});
function confirmAction(question,btn){
 $('confirm-text').textContent=question;$('confirm-go').textContent=btn;
 const d=$('confirm');d.returnValue='';return new Promise(r=>{d.addEventListener('close',()=>r(d.returnValue==='yes'),{once:true});d.showModal()});
}
function showEdit(title,fields,rem=false){
 $('edit-title').textContent=title;$('fields').innerHTML=fields;$('form-error').textContent='';$('remove').classList.toggle('hide',!rem);$('edit').showModal();
}
function openBill(item=null){
 const month=billMonth();
 edit={key:'billForm',id:item?.id,month};
 showEdit(item?'編輯帳單項目':'新增帳單項目',
  '<p class="hint">'+H(month)+(item?'。編輯名稱或預計金額不會改動已記支出。可在此停止以後的月份繼續列出。':'。每月項目會自動出現在往後各月，完成記號每月各自計算。')+'</p>'+
  inp('項目名稱','bill-name','text',item?.name??'','required maxlength="60" list="bill-suggestions"')+
  '<datalist id="bill-suggestions">'+['信貸','保險','電動車電池','電話費','網路費','水費','電費','信用卡帳單','房租＋管理費','學貸','股票'].map(x=>'<option value="'+x+'"></option>').join('')+'</datalist>'+
  inp('預計金額（可留空）','bill-amount','text',item?.amount==null?'':moneyInput(item.amount),dollars)+
  (item?'<p class="hint">'+(item.repeat?'原設定：每月':'原設定：單次')+'</p>':sel('出現頻率','bill-repeat',[['monthly','每個月'],['once','只有這個月']],'monthly'))+
  sel('記帳方式','bill-track',[['out','可從清單記個人支出'],['track','只追蹤，不列個人支出']],item?.track?'track':'out')+
  (item?.repeat?sel('是否繼續列出','bill-stop',[['keep','維持原設定'],['stop','從下個月起不再列出']],'keep'):'')+
  '<p class="hint">若信用卡消費已逐筆記帳，卡費可用「只追蹤」避免重複；股票也可用「只追蹤」。</p>',!!item&&!item.repeat);
}
function openBillImport(){
 edit={key:'billImport',month:billMonth()};
 showEdit('批次加入每月項目','<p class="hint">從 '+H(edit.month)+' 起每月顯示。每行一筆，格式：名稱｜金額｜只追蹤。沒有固定金額可留空；可記支出的項目不用寫「只追蹤」。不會新增支出或勾選完成。</p>'+
 '<label>貼上項目<textarea id="bill-paste" rows="8" maxlength="12000" required placeholder="水費&#10;網路費｜600&#10;信用卡帳單｜｜只追蹤"></textarea></label>');
}
function openBillExpense(item){
 edit={key:'billExpense',id:item.id,month:billMonth(),name:item.name};
 const date=today().slice(0,7)===edit.month?today():edit.month+'-01';
 showEdit('記支出：'+item.name,'<p class="hint">會記入個人帳，並把本月項目標為完成。若之前已記過，請改用「標為完成」。</p>'+
  inp('支出日期','bill-date','date',date,'required')+
  sel('支出分類','bill-cat',cashOpts('personal','out').filter(([k])=>k!=='國外旅遊'),'繳費')+
  inp('實際金額','bill-paid','text',item.amount===null?'':moneyInput(item.amount),dollars+' required'));
}
function saveBills(){
 if(edit.key==='billForm'){
  const old=db.bills.find(b=>b.id===edit.id),raw=$('bill-amount').value.trim(),amount=raw?C.money(raw):null;
  const stopping=$('bill-stop')?.value==='stop';
  const next=stopping?nextMonth(edit.month):null;
  const end=stopping&&(!old?.end||next<old.end)?next:old?.end??null;
  if(stopping&&db.billChecks.some(c=>c.id===old?.id&&c.month>=end))throw Error('後面的月份已有完成紀錄；請在最後一個已完成月份或之後停止。');
  const entry={id:old?.id??idFor(nextSeq()),name:$('bill-name').value.trim(),amount,start:old?.start??edit.month,
   repeat:old?.repeat??$('bill-repeat').value==='monthly',end,track:$('bill-track').value==='track',skips:old?.skips??[]};
  save({...db,bills:old?db.bills.map(b=>b.id===old.id?entry:b):[...db.bills,entry]});
 }else if(edit.key==='billImport'){
  const entries=C.billImport($('bill-paste').value),existing=new Set(C.billsFor(db,edit.month).map(b=>b.name)),startSeq=nextSeq();
  const news=[];for(const [i,e] of entries.entries()){if(existing.has(e.name))continue;
   existing.add(e.name);news.push({...e,id:idFor(startSeq+i),start:edit.month,repeat:true,end:null});}
  if(!news.length)throw Error('這些名稱本月已存在，沒有重複加入。');
  save({...db,bills:[...db.bills,...news]});
  $('edit').close();render();flash('已新增 '+news.length+' 項'+(entries.length>news.length?'，略過同名項目':''));return;
 }else{
  const month=edit.month,item=C.billsFor(db,month).find(b=>b.id===edit.id),date=$('bill-date').value;
  if(!item||item.complete||item.track)throw Error('這個項目不需再新增支出。');
  if(date.slice(0,7)!==month||date>today())throw Error('請填本月的實際支出日期，不能填未來日期。');
  const seq=nextSeq(),r={id:idFor(seq),seq,date,type:'out',cat:$('bill-cat').value,amount:C.money($('bill-paid').value),note:edit.name};
  save({...db,personal:[...db.personal,r],billChecks:[...db.billChecks,{id:item.id,month,entry:r.id}]});
  $('edit').close();render();flash('已記支出並標為完成');return;
 }
 $('edit').close();render();flash('已更新帳單清單');
}
function nextMonth(month){
 const d=new Date(month+'-01T00:00:00Z');d.setUTCMonth(d.getUTCMonth()+1);return d.toISOString().slice(0,7);
}
async function undoBillEntry(item,month){
 const id=item.entry;
 if(!id||!await confirmAction('撤銷「'+item.name+'」的 '+val(item.actual)+' 入帳？這筆會從 '+month+' 的個人支出移除，帳單回到待完成。這只是改帳，不會撤銷實際付款。','確認撤銷入帳'))return;
 try{
  const fresh=C.billsFor(db,month).find(b=>b.id===item.id);
  if(fresh?.entry!==id||fresh.actual!==item.actual)throw Error('支出已變動，請重新確認。');
  save({...db,personal:db.personal.filter(r=>r.id!==id),billChecks:db.billChecks.filter(c=>!(c.id===item.id&&c.month===month&&c.entry===id))});
  render();flash('已撤銷這筆入帳，帳單回到待完成');
 }catch(err){flash(err.message);}
}
function billAction(b){
 const month=billMonth(),id=b.dataset.billToggle||b.dataset.billEdit||b.dataset.billPay||b.dataset.billMenu||b.dataset.billUndo;
 const item=id?C.billsFor(db,month).find(x=>x.id===id):null;
 if(b.dataset.billMenu&&item){
  const display=item.actual??item.amount,id=H(item.id);
  $('bill-menu-heading').textContent=item.name;
  $('bill-menu-detail').textContent=(display===null?'金額未填':(item.actual!==null?'已記支出 ':'預計金額 ')+val(display))+' · '+(item.repeat?'每月':'單次')+(item.track?' · 只追蹤':'');
  $('bill-menu-actions').innerHTML=
   (item.entry?'<button class="plain full" type="button" data-bill-entry="'+H(item.entry)+'">看已記支出</button>':!item.complete&&!item.track?'<button class="primary full" type="button" data-bill-pay="'+id+'">記支出</button>':'')+
   (item.entry?'<button class="plain full danger" type="button" data-bill-undo="'+id+'">撤銷這筆入帳</button>':
    item.complete?'<button class="plain full" type="button" data-bill-toggle="'+id+'">取消勾選</button>':'')+
   '<button class="plain full" type="button" data-bill-edit="'+id+'">編輯項目</button>'+
   '<button class="plain full danger" type="button" data-bill-hide="'+id+'">從本月移除</button>';
  $('bill-menu').showModal();return;
 }
 if(b.dataset.billUndo&&item?.entry){void undoBillEntry(item,month);return;}
 if(b.dataset.billHide||b.dataset.billRestore){
  const hide=!!b.dataset.billHide,target=b.dataset.billHide||b.dataset.billRestore;
  const bill=C.billsFor(db,month).find(x=>x.id===target);if(!bill)return;
  const next=(bill.skips||[]).filter(x=>x!==month);
  if(hide)next.push(month);
  save({...db,bills:db.bills.map(x=>x.id===target?{...x,skips:next}:x)});
  render();flash(hide?'已從本月移除，支出與其他月份不變':'已加回本月清單');return;
 }
 if(Object.hasOwn(b.dataset,'billNew'))openBill();
 else if(Object.hasOwn(b.dataset,'billImport'))openBillImport();
 else if(b.dataset.billEdit&&item)openBill(item);
 else if(b.dataset.billPay&&item&&!item.complete&&!item.track)openBillExpense(item);
 else if(b.dataset.billEntry){tab='personal';months.personal=month;render();openForm('',b.dataset.billEntry);}
 else if(b.dataset.billToggle&&item&&!item.entry){
  const rest=db.billChecks.filter(x=>x.id!==id||x.month!==month);
  save({...db,billChecks:item.complete?rest:[...rest,{id,month,entry:null}]});
  render();[...document.querySelectorAll('[data-bill-toggle]')].find(el=>el.dataset.billToggle===id)?.focus({preventScroll:true});flash(item.complete?'已取消完成':'已標為完成，沒有新增支出');
 }
}
function openClosing(){
 const month=months.jointStocks,j=C.jointMonth(db.jointStocks,db.funding,month);
 if(month>=today().slice(0,7)||!j.split.length||C.settlement(db,month))return;
 edit={key:'closingForm',month,split:j.split,total:j.amount};
 showEdit('確認 '+month+' 結算','<p class="hint">紅利、獲利用正數；需補回的虧損用負數。可依約定調整各人金額，合計須等於 '+val(j.amount)+'。</p>'+
 j.split.map((p,i)=>inp(H(p.partner),'cut-'+i,'text',moneyInput(p.allocation),'inputmode="text" required')).join(''));
}
function openPayment(partner,id=null){
 const old=id?db.payments.find(p=>p.id===id):null,month=old?.month??months.jointStocks;
 const st=C.settlement(db,month);if(!st)return;
 const p=st.members.find(x=>x.partner===(old?.partner??partner));if(!p||(!p.due&&!old))return;
 edit={key:'payments',id,month,partner:p.partner};
 showEdit('記錄'+(p.expected<0?'補款':'實分'),
 '<p class="hint">'+H(p.partner)+' · '+H(month)+'；這筆最多可記 '+val(Math.abs(p.due)+(old?.amount??0))+'。</p>'+
 inp('實際日期','date','date',old?.date??today(),'required')+inp('實際金額（請輸入正數）','amount','text',moneyInput(old?.amount),dollars+' required')+
 inp('備註（選填）','entrynote','text',old?.note??'','maxlength="240"'),!!old);
}
function saveSpecial(){
 if(edit.key==='closingForm'){
  const members=edit.split.map((p,i)=>{const str=$('cut-'+i).value.trim();return {partner:p.partner,expected:str.startsWith('-')?-C.money(str.slice(1)):C.money(str)}});
  save({...db,closings:[...db.closings,{month:edit.month,date:today(),total:edit.total,members}]});
  $('edit').close();render();flash('本月應分金額已確認');return;
 }
 const old=db.payments.find(x=>x.id===edit.id),seq=old?.seq??nextSeq(),date=$('date').value;
 if(date>today())throw Error('實際日期不能是未來日期。');
 const r={id:old?.id??idFor(seq),seq,month:edit.month,partner:edit.partner,date,amount:C.money($('amount').value),note:$('entrynote').value.trim()};
 save({...db,payments:old?db.payments.map(x=>x.id===r.id?r:x):[...db.payments,r]});
 $('edit').close();render();flash('已記錄實際結算');
}
$('entry').addEventListener('submit',e=>{
 e.preventDefault();
 if(edit.key==='incomeName'){
  try{
   const name=$('secondary-income-name').value.trim();
   if(name==='個人')throw Error('請用不同名稱，才不會和「個人收入」混淆。');
   save({...db,secondaryIncomeName:name});$('edit').close();render();flash('已儲存收入名稱');
  }catch(err){$('form-error').textContent=err.message}
  return;
 }
 if(['billForm','billImport','billExpense'].includes(edit.key)){try{saveBills()}catch(err){$('form-error').textContent=err.message}return;}
 if(['closingForm','payments'].includes(edit.key)){try{saveSpecial()}catch(err){$('form-error').textContent=err.message}return;}
 if(edit.key==='stallDaily'){
  try{
   const seq=nextSeq(),r={id:idFor(seq),seq,date:edit.date,title:'日常支出',note:'',amount:C.moneySum($('amount').value)};
   save({...db,stallDaily:[...db.stallDaily,r]});$('edit').close();render();flash('已記日常支出');
  }catch(err){$('form-error').textContent=err.message}
  return;
 }
 const old=db[edit.key].find(r=>r.id===edit.id), type=entryType();
 const seq=old?.seq??nextSeq();
 const r={id:old?.id??idFor(seq),seq,date:$('date').value,note:$('entrynote').value.trim(),type};
 try{
  if(edit.key==='funding'){r.partner=$('partner').value.trim();r.amount=C.money($('amount').value);}
  else if(['stocks','jointStocks'].includes(edit.key)){
   r.code=$('code').value.trim().toUpperCase();r.name=$('stockname').value.trim();
   if(type==='div')r.amount=C.money($('amount').value);
   else if(type==='open'){r.amount=C.money($('open-total').value);r.qty=Number($('qty').value);}
   else {
    r.price=C.money($('price').value);
    if(type!=='quote'){
     r.qty=Number($('qty').value);r.fee=currentBrokerFee();
     if(type==='sell'&&!edit.legacySell){r.tax=currentSaleTax();r.fee+=r.tax;}
    }
   }
  }else{
   r.cat=$('cat').value;
   if(edit.key==='stall'&&type==='in'){
    const shift=$('stall-shift').value;
    if(Object.hasOwn(C.stallShifts,shift))r.shift=shift;
    else if(!edit.allowUnassigned)throw Error('請選擇早班或晚班。');
   }
   if(edit.key==='personal'&&inTravel()){r.travel=getFx();r.amount=C.convertFx(r.travel).amount;}
   else r.amount=(edit.key==='stall'?C.moneySum:C.money)($('amount').value);
  }
  const rowList=old?db[edit.key].map(x=>x.id===old.id?r:x):[...db[edit.key],r];
  save({...db,[edit.key]:rowList});months[edit.key==='funding'?'jointStocks':edit.key]=r.date.slice(0,7);$('edit').close();render();flash('已儲存在本機');
 }catch(err){$('form-error').textContent=err.message}
});
$('cancel').onclick=()=>$('edit').close();
$('remove').onclick=async()=>{
 const x={...edit};
 if(x.key==='billForm'){
  if(!await confirmAction('移除這個單次帳單項目？已記的個人支出不會刪除。','移除項目'))return;
  try{save({...db,bills:db.bills.filter(b=>b.id!==x.id),billChecks:db.billChecks.filter(c=>c.id!==x.id)});$('edit').close();render();flash('已移除帳單項目');}catch(err){flash(err.message)}return;
 }
 if(!await confirmAction('刪除這筆紀錄？這個動作不能復原。','刪除紀錄'))return;
 try{save({...db,[x.key]:db[x.key].filter(r=>r.id!==x.id)});$('edit').close();render();flash('已刪除')}catch(err){$('form-error').textContent=err.message}
};
$('main').addEventListener('change',async e=>{
 if(e.target.id==='shift-month'){if(SC.dateOk(e.target.value+'-01')){shiftMonth=e.target.value;shiftEdit='';render();$('shift-month')?.focus();}return;}
 if(e.target.id==='shift-file'){const f=e.target.files?.[0];e.target.value='';await shiftFile(f);return;}
 if(e.target.id==='overview-year'&&/^[0-9]{4}$/.test(e.target.value)){overviewYear=e.target.value;render();$('overview-year').focus();return;}
 if(e.target.id==='month'){if(/^\d{4}-(0[1-9]|1[0-2])$/.test(e.target.value)){months[monthKey()]=e.target.value;render()}return;}
 if(e.target.id==='trip-pocket-file'){
  const f=e.target.files?.[0];e.target.value='';if(!f)return;
  try{
   if(f.size>2000000)throw Error('旅費檔案過大。');
   const source=await f.text(),preview=C.parseTripPocket(source,db);
   if(!preview.rows.length){flash('這份檔案的旅費已經匯入。');return}
   const detail=preview.rows.slice(0,4).map(r=>r.date+' '+r.note+' '+val(r.amount)).join('、');
   if(!await confirmAction('「'+preview.trip+'」新增 '+preview.rows.length+' 筆，共 '+val(preview.total)+'。跳過已匯入 '+preview.skipped+' 筆。'+detail+(preview.rows.length>4?' 等':'')+'。若已手動記過，請先取消核對。','確認新增旅費'))return;
   const current=C.parseTripPocket(source,db);
   if(current.rows.length!==preview.rows.length||current.total!==preview.total)throw Error('紀錄有變動，請重新預覽。');
   let seq=nextSeq();save({...db,personal:[...db.personal,...current.rows.map(r=>({...r,seq:seq++}))]});
   tab='personal';months.personal=current.rows.map(r=>r.date).sort().at(-1).slice(0,7);render();flash('已匯入 '+current.rows.length+' 筆旅費');
  }catch(err){flash('未匯入：'+err.message)}
  return;
 }
 if(e.target.id==='opening-file'){
  const f=e.target.files?.[0];e.target.value='';if(!f)return;
  try{
   if(f.size>1500000)throw Error('CSV 檔案過大。');
   const key=$('opening-key').value,asOf=$('opening-date').value;
   if(!['stocks','jointStocks'].includes(key)||!C.dateOk(asOf))throw Error('請先選帳本和期初日期。');
   const source=await f.text(),parsed=C.parseOpening(source,asOf,db[key]);let seq=nextSeq();
   if(source.includes('\uFFFD'))throw Error('CSV 請存為 UTF-8 編碼再試。');
   if(parsed.some(x=>x.date>today()))throw Error('期初日期不能在未來。');
   const details=parsed.slice(0,5).map(x=>x.code+' '+num(x.qty)+' 股').join('、');
   if(!await confirmAction('匯入到「'+sheetLabels[key]+'」：共 '+parsed.length+' 筆，總成本 '+val(parsed.reduce((a,x)=>a+x.amount,0))+'。'+details+(parsed.length>5?'等':'')+'。只新增，不覆蓋舊資料。','確認新增'))return;
   const fresh=C.parseOpening(source,asOf,db[key]);
   const newRows=fresh.map(x=>({...x,seq,id:idFor(seq++)}));
   save({...db,[key]:[...db[key],...newRows]});stockBook=key;tab='stocks';months[key]=newRows[0].date.slice(0,7);render();flash('已新增 '+newRows.length+' 筆期初持股');
  }catch(err){flash('未匯入：'+err.message)}
  return;
 }
 if(e.target.id!=='file')return;
 const f=e.target.files?.[0];e.target.value='';if(!f)return;
 try{if(f.size>12000000)throw Error('檔案過大。');const newDb=C.validate(JSON.parse(await f.text()));
  const count=Object.values(newDb).filter(Array.isArray).reduce((n,x)=>n+x.length,0);
  if(!await confirmAction('這份備份有 '+count+' 筆，還原會取代目前所有帳本及合資紀錄。請先確認已備份現有資料。','取代並還原'))return;
  save(newDb,true);render();flash('備份已還原');}catch(err){flash('還原失敗：'+err.message);}
});
$('bill-menu').addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 $('bill-menu').close();
 if(b.id==='bill-menu-close')return;
 try{billAction(b)}catch(err){flash(err.message);}
});
$('main').addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.shift){try{shiftClick(b)}catch(err){flash(err.message)}return;}
 if(Object.hasOwn(b.dataset,'incomeName')){
  edit={key:'incomeName'};
  showEdit('設定收入名稱',inp('第二人的名稱','secondary-income-name','text',db.secondaryIncomeName??'','maxlength="12" placeholder="留空顯示第二人"')+
   '<p class="hint">輸入名稱後，會同時用在收入卡片及薪資分類。不會改變原有紀錄的金額。</p>');
  return;
 }
 if(Object.keys(b.dataset).some(k=>k.startsWith('bill'))){try{billAction(b)}catch(err){flash(err.message)}return;}
 if(b.dataset.period){
  if(b.dataset.period==='year'&&overviewMode==='month')overviewYear=months.overview.slice(0,4);
  overviewMode=b.dataset.period;render();document.querySelector('[data-period="'+overviewMode+'"]').focus();return;
 }
 if(b.dataset.annualMonth){months.overview=b.dataset.annualMonth;overviewMode='month';render();window.scrollTo(0,0);$('month').focus();return;}
 if(b.dataset.m){const d=new Date(months[monthKey()]+'-01T00:00:00Z');d.setUTCMonth(d.getUTCMonth()+Number(b.dataset.m));if(d.getUTCFullYear()>=1900&&d.getUTCFullYear()<=9998){months[monthKey()]=d.toISOString().slice(0,7);render()}return;}
 if(Object.hasOwn(b.dataset,'now')){months[monthKey()]=today().slice(0,7);render()}
 if(b.dataset.stock){const m=months[monthKey()];stockBook=b.dataset.stock;months[monthKey()]=m;render();return;}
 if(Object.hasOwn(b.dataset,'fund'))openForm('put');
 if(Object.hasOwn(b.dataset,'travel'))openForm('out',null,'',null,'國外旅遊');
 if(Object.hasOwn(b.dataset,'stallDailyNew')){openStallDaily();return;}
 if(b.dataset.add)openForm(b.dataset.add);
 if(b.dataset.edit){
  if(db.payments.some(x=>x.id===b.dataset.edit))openPayment('',b.dataset.edit);
  else openForm('',b.dataset.edit);
 }
 if(b.dataset.jump){
  const t=b.dataset.jump,m=months[monthKey()]; if(['stocks','jointStocks'].includes(t)){stockBook=t;tab='stocks';}else tab=t;
  months[monthKey()]=m;render();window.scrollTo(0,0);return;
 }
 if(b.dataset.pay)openPayment(b.dataset.pay);
 if(Object.hasOwn(b.dataset,'closemonth'))openClosing();
 if(Object.hasOwn(b.dataset,'unclose')){
  const month=months.jointStocks;
  confirmAction('取消本月結算確認？試算仍會保留，原本確認的應分金額會解除鎖定。','解除確認').then(ok=>{
   if(!ok)return;try{save({...db,closings:db.closings.filter(x=>x.month!==month)});render();flash('已解除結算確認');}catch(err){flash(err.message)}
  });
 }
 if(Object.hasOwn(b.dataset,'csv')){
  const key=$('export-key').value,month=months.backup;
  dl('三本帳_'+sheetLabels[key]+'_'+month+'.csv',C.csv(C.csvRows(db,key,month)),'text/csv;charset=utf-8');
 }
 if(Object.hasOwn(b.dataset,'template'))dl('三本帳_期初持股範本.csv',C.csv([C.openHeader]),'text/csv;charset=utf-8');
 if(Object.hasOwn(b.dataset,'tripPocket'))$('trip-pocket-file').click();
 if(Object.hasOwn(b.dataset,'opening'))$('opening-file').click();
 if(b.dataset.holdingMenu){openHoldingMenu(b.dataset.holdingMenu);return;}
 if(b.dataset.quote)openForm('quote',null,b.dataset.quote,today());
 if(Object.hasOwn(b.dataset,'export'))dl('三本帳_備份_'+today()+'.json',JSON.stringify(db,null,2),'application/json');
 if(Object.hasOwn(b.dataset,'import'))$('file').click();
 if(Object.hasOwn(b.dataset,'raw'))try{dl('三本帳_原始資料_'+today()+'.json',localStorage.getItem(KEY)||'','application/json')}catch{flash('讀取原始資料失敗')}
});
document.querySelector('.nav').addEventListener('click',e=>{const b=e.target.closest('[data-tab]');if(!b)return;tab=b.dataset.tab;if(tab==='stocks')stockBook='jointStocks';render();window.scrollTo(0,0)});
render();
if('serviceWorker' in navigator&&location.protocol!=='file:'){
 navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(()=>navigator.serviceWorker.ready).then(()=>{offline=true;status()}).catch(()=>{});
}

})();
