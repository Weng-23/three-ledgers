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
// Public listed/OTC securities directory, 2026-12-24; no user records.
// https://isin.twse.com.tw/isin/C_public.jsp?strMode=2 and strMode=4
const stockDirectory=[["00400A","主動國泰動能高息"],["00401A","主動摩根台灣鑫收"],["00402A","主動安聯美國科技"],["00403A","主動統一升級50"],["00404A","主動聯博動能50"],["00405A","主動富邦台灣龍耀"],["00406A","主動中信台灣收益"],["00407A","主動凱基台灣"],["00408A","主動第一金優股息"],["00409A","主動復華全球50"],["00410A","主動永豐科技趨勢"],["00411A","主動統一前沿科技"],["00412A","主動安聯亞半導體"],["00413A","主動玉山關鍵科技"],["00415A","主動群益核心50"],["00416A","主動台新臺灣中小"],["00418A","主動復華台灣新星"],["00419A","主動施羅德AI台股"],["00420A","主動野村亞洲科技"],["00421A","主動摩根日本鑫收"],["00422A","主動摩根歐洲鑫收"],["00423A","主動聯博全球高息"],["00425A","主動聯博未來龍頭"],["00427A","匯豐PLUS台灣AI動能主動式ETF"],["0050","元大台灣50"],["0051","元大中型100"],["0052","富邦科技"],["0053","元大科技市值"],["0055","元大MSCI金融"],["0056","元大高股息"],["0057","富邦摩台"],["0061","元大寶滬深"],["006201","元大富櫃50"],["006203","元大MSCI台灣"],["006204","永豐臺灣加權"],["006205","富邦上証"],["006206","元大上證50"],["006207","復華滬深"],["006208","富邦台50"],["00625K","富邦上証+R"],["00631L","元大台灣50正2"],["00632R","元大台灣50反1"],["00633L","富邦上証正2"],["00634R","富邦上証反1"],["00635U","期元大S&P黃金"],["00636","國泰中國A50"],["00636K","國泰中國A50+U"],["00637L","元大滬深300正2"],["00638R","元大滬深300反1"],["00639","富邦深100"],["00640L","富邦日本正2"],["00641R","富邦日本反1"],["00642U","期元大S&P石油"],["00643","群益深証中小"],["00643K","群益深証中小+R"],["00645","富邦日本"],["00646","元大S&P500"],["00647L","元大S&P500正2"],["00648R","元大S&P500反1"],["00650L","復華香港正2"],["00651R","復華香港反1"],["00652","富邦印度"],["00653L","富邦印度正2"],["00654R","富邦印度反1"],["00655L","國泰中國A50正2"],["00656R","國泰中國A50反1"],["00657","國泰日經225"],["00657K","國泰日經225+U"],["00660","元大歐洲50"],["00661","元大日經225"],["00662","富邦NASDAQ"],["00663L","國泰臺灣加權正2"],["00664R","國泰臺灣加權反1"],["00665L","富邦恒生國企正2"],["00666R","富邦恒生國企反1"],["00668","國泰美國道瓊"],["00668K","國泰美國道瓊+U"],["00669R","國泰美國道瓊反1"],["00670L","富邦NASDAQ正2"],["00671R","富邦NASDAQ反1"],["00673R","期元大S&P原油反1"],["00674R","期元大S&P黃金反1"],["00675L","富邦臺灣加權正2"],["00676R","富邦臺灣加權反1"],["00678","群益那斯達克生技"],["00679B","元大美債20年"],["00680L","元大美債20正2"],["00681R","元大美債20反1"],["00682U","期元大美元指數"],["00683L","期元大美元指正2"],["00684R","期元大美元指反1"],["00685L","群益臺灣加權正2"],["00686R","群益臺灣加權反1"],["00687B","國泰20年美債"],["00687C","國泰20年美債+櫃U"],["00688L","國泰20年美債正2"],["00689R","國泰20年美債反1"],["00690","兆豐藍籌30"],["00692","富邦公司治理"],["00693U","期街口S&P黃豆"],["00694B","富邦美債1-3年"],["00695B","富邦美債7-10年"],["00696B","富邦美債20年"],["00697B","元大美債7-10"],["00700","富邦恒生國企"],["00701","國泰股利精選30"],["00702","國泰標普低波高息"],["00703","台新MSCI中國"],["00706L","期元大S&P日圓正2"],["00707R","期元大S&P日圓反1"],["00708L","期元大S&P黃金正2"],["00709","富邦歐洲"],["00710B","復華彭博非投等債"],["00711B","復華彭博新興債"],["00712","復華富時不動產"],["00713","元大台灣高息低波"],["00714","群益道瓊美國地產"],["00715L","期街口S&P布蘭特油正2"],["00717","富邦美國特別股"],["00719B","元大美債1-3"],["00720B","元大投資級公司債"],["00722B","群益投資級電信債"],["00723B","群益投資級科技債"],["00724B","群益投資級金融債"],["00725B","國泰投資級公司債"],["00726B","國泰新興投等債"],["00727B","國泰優選非投等債"],["00728","第一金工業30"],["00730","富邦臺灣優質高息"],["00731","復華富時高息低波"],["00733","富邦臺灣中小"],["00734B","台新JPM新興債"],["00735","國泰臺韓科技"],["00736","國泰新興市場"],["00737","國泰AI機器人"],["00738U","期元大道瓊白銀"],["00739","元大MSCI A股"],["00740B","富邦全球投等債"],["00741B","富邦全球非投等債"],["00746B","富邦A級公司債"],["00749B","凱基新興債10+"],["00750B","凱基科技債10+"],["00751B","元大AAA至A公司債"],["00752","中信中國50"],["00753L","中信中國50正2"],["00754B","群益AAA-AA公司債"],["00755B","群益投資級公用債"],["00756B","群益投等新興公債"],["00757","統一FANG+"],["00758B","復華能源債"],["00759B","復華製藥債"],["00760B","復華新興企業債"],["00761B","國泰A級公司債"],["00762","元大全球AI"],["00763U","期街口道瓊銅"],["00764B","群益25年美債"],["00768B","復華20年美債"],["00770","國泰北美科技"],["00771","元大US高息特別股"],["00772B","中信高評級公司債"],["00773B","中信優先金融債"],["00775B","台新投等債15+"],["00777B","凱基AAA至A公司債"],["00778B","凱基金融債20+"],["00779B","凱基美債25+"],["00780B","國泰A級金融債"],["00781B","國泰A級科技債"],["00782B","國泰A級公用債"],["00783","富邦中証500"],["00785B","富邦金融投等債"],["00786B","元大10年IG銀行債"],["00787B","元大10年IG醫療債"],["00788B","元大10年IG電能債"],["00789B","復華公司債A3"],["00791B","復華信用債1-5"],["00792B","群益A級公司債"],["00795B","中信美國公債20年"],["00799B","國泰A級醫療債"],["00830","國泰費城半導體"],["00834B","第一金金融債10+"],["00836B","永豐10年A公司債"],["00838B","永豐7-10年中國債"],["00840B","凱基IG精選15+"],["00841B","凱基AAA-AA公司債"],["00842B","台新美元銀行債"],["00844B","台新15年IG金融債"],["00845B","富邦新興投等債"],["00846B","富邦歐洲銀行債"],["00848B","中信新興亞洲債"],["00849B","中信EM主權債0-5"],["00850","元大臺灣ESG永續"],["00851","台新全球AI"],["00852L","國泰美國道瓊正2"],["00853B","統一美債10年Aa-A"],["00856B","永豐1-3年美公債"],["00857B","永豐20年美公債"],["00858","永豐美國500大"],["00859B","群益0-1年美債"],["00860B","群益1-5Y投資級債"],["00861","元大全球未來通訊"],["00862B","中信投資級公司債"],["00863B","中信全球電信債"],["00864B","中信美國公債0-1"],["00865B","國泰US短期公債"],["00867B","台新A-BBB電信債"],["00870B","元大15年EM主權債"],["00875","國泰網路資安"],["00876","元大全球5G"],["00877","復華中國5G"],["00878","國泰永續高股息"],["00881","國泰台灣科技龍頭"],["00882","中信中國高股息"],["00884B","中信低碳新興債"],["00885","富邦越南"],["00886","永豐美國科技"],["00887","永豐中國科技50大"],["00888","永豐台灣ESG"],["00890B","凱基ESG BBB 債 15+"],["00891","中信關鍵半導體"],["00892","富邦台灣半導體"],["00893","國泰智能電動車"],["00894","中信小資高價30"],["00895","富邦未來車"],["00896","中信綠能及電動車"],["00897","富邦基因免疫生技"],["00898","國泰基因免疫革命"],["00899","FT潔淨能源"],["00900","富邦特選高股息30"],["00901","永豐智能車供應鏈"],["00902","中信電池及儲能"],["00903","富邦元宇宙"],["00904","台新臺灣半導體30"],["00905","FT臺灣SMART"],["00907","永豐優息存股"],["00908","富邦入息REITs+"],["00909","國泰數位支付服務"],["00910","第一金太空衛星"],["00911","兆豐洲際半導體"],["00912","中信臺灣智慧50"],["00913","兆豐台灣晶圓製造"],["00915","凱基優選高股息30"],["00916","國泰全球品牌50"],["00917","中信特選金融"],["00918","大華優利高填息30"],["00919","群益台灣精選高息"],["00920","富邦ESG綠色電力"],["00921","兆豐龍頭等權重"],["00922","國泰台灣領袖50"],["00923","群益台ESG低碳50"],["00924","復華S&P500成長"],["00926","凱基全球菁英55"],["00927","群益半導體收益"],["00928","中信上櫃ESG 30"],["00929","復華台灣科技優息"],["00930","永豐ESG低碳高息"],["00931B","統一美債20年"],["00932","兆豐永續高息等權"],["00933B","國泰10Y+金融債"],["00934","中信成長高股息"],["00935","野村臺灣新科技50"],["00936","台新永續高息中小"],["00937B","群益ESG投等債20+"],["00938","凱基優選30"],["00939","統一台灣高息動能"],["00940","元大台灣價值高息"],["00941","中信上游半導體"],["00942B","台新美A公司債20+"],["00943","兆豐電子高息等權"],["00944","野村趨勢動能高息"],["00945B","凱基美國非投等債"],["00946","群益科技高息成長"],["00947","台新臺灣IC設計"],["00948B","中信優息投資級債"],["00949","復華日本龍頭"],["00950B","凱基A級公司債"],["00951","台新日本半導體"],["00952","凱基台灣AI50"],["00953B","群益優選非投等債"],["00954","中信日本半導體"],["00955","中信日本商社"],["00956","中信日經高股息"],["00957B","兆豐US優選投等債"],["00958B","永豐ESG銀行債15+"],["00959B","大華投等美債15Y+"],["00960","野村全球航運龍頭"],["00961","FT臺灣永續高息"],["00962","台新AI優息動能"],["00963","中信全球高股息"],["00964","中信亞太高股息"],["00965","元大航太防衛科技"],["00966B","統一ESG投等債15+"],["00967B","元大優息美債"],["00968B","元大優息投等債"],["00969B","元大零息超長美債"],["00970B","台新BBB投等債20+"],["00971","野村美國研發龍頭"],["00972","野村日本動能高息"],["009800","中信NASDAQ"],["009801","中信美國創新科技"],["009802","富邦旗艦50"],["009803","玉山市值動能50"],["009804","聯邦台精彩50"],["009805","台新美國電力基建"],["009806","台新標普500"],["009807","台新標普科技精選"],["009808","華南永昌優選50"],["009809","富邦淨零ESG50"],["00980A","主動野村臺灣優選"],["00980B","台新特選IG債10+"],["00980D","主動聯博投等入息"],["00980T","平衡凱基美國TOP"],["009810","玉山全球藍籌100"],["009811","統一美國50"],["009812","野村日本東證"],["009813","貝萊德標普卓越50"],["009814","富邦標普500"],["009815","大華美國MAG7+"],["009816","凱基台灣TOP50"],["009817","國泰日本不動產"],["009818","華南永昌NASDAQxT"],["009819","中信數據及電力"],["00981A","主動統一台股增長"],["00981B","第一金優選非投債"],["00981D","主動中信非投等債"],["00981T","平衡凱基雙核收息"],["009820","元大納斯達克精選"],["009821","野村稀土關鍵資源"],["009822","華南永昌未來金融"],["009823","群益S&P500"],["009824","群益美國科技巨頭"],["009825","聯邦美國金融創新"],["009826","貝萊德世界股票"],["009827","玉山未來全球算力"],["009828","中信台日韓PCB"],["009829","大華韓國KOSPI50"],["00982A","主動群益台灣強棒"],["00982B","FT投資級債20+"],["00982D","主動富邦動態入息"],["00982T","平衡兆豐台美動能"],["009830","中信金屬及礦業"],["009831","FT核心AI電力算力"],["009832","兆豐美國黃金"],["009833","野村韓國科技30"],["009834","貝萊德世界黃金"],["009835","貝萊德世界礦業"],["009836","華南永昌娛樂科技"],["00983A","主動中信ARK創新"],["00983B","大華優利美公債20"],["00983D","主動富邦複合收益"],["00984A","主動安聯台灣高息"],["00984B","大華優利美A債15"],["00984D","主動聯博全球非投"],["00985A","主動野村台灣50"],["00985B","群益ESG投等債0-5"],["00985D","主動貝萊德優投等"],["00986A","主動台新龍頭成長"],["00986D","主動復華金融債息"],["00987A","主動台新優勢成長"],["00987B","野村10+澳洲公債"],["00987D","主動統一美債量化"],["00988A","主動統一全球創新"],["00988B","玉山嚴選非投債"],["00989A","主動摩根美國科技"],["00989B","台新美國非投等債"],["00990A","主動元大AI新經濟"],["00990B","國泰收益非投等債"],["00991A","主動復華未來50"],["00991B","貝萊德A級公司債"],["00992A","主動群益科技創新"],["00992B","街口優息非投債"],["00993A","主動安聯台灣"],["00993B","匯理A級公司債"],["00994A","主動第一金台股優"],["00995A","主動中信台灣卓越"],["00996A","主動兆豐台灣豐收"],["00997A","主動群益美國增長"],["00998A","主動復華金融股息"],["00999A","主動野村臺灣高息"],["01001T","土銀富邦R1"],["01002T","土銀國泰R1"],["01004T","土銀富邦R2"],["01007T","兆豐國泰R2"],["01009T","王道圓滿R1"],["01010T","京城樂富R1"],["01113S","111中租賃A"],["01114S","111中租賃B"],["020000","富邦特選蘋果N"],["020001","富邦存股雙十N"],["020011","統一微波高息20N"],["020012","富邦行動通訊N"],["02001L","富邦蘋果正二N"],["020020","元大台股領航N"],["020025","統一亞洲半導體N"],["020028","元大特選電動車N"],["020029","元大ESG高股息N"],["020030","統一智慧電動車N"],["020031","統一IC設計臺灣N"],["020032","元大綠能N"],["020033","統一恆生科期N"],["020034","元大IC設計N"],["020035","元大上櫃ESG高息N"],["020036","元大金融配息N"],["020037","元大金融高股息N"],["020038","元大ESG配息N"],["020041","兆豐半導體氣候N"],["1101","台泥"],["1101B","台泥乙特"],["1102","亞泥"],["1103","嘉泥"],["1104","環泥"],["1108","幸福"],["1109","信大"],["1110","東泥"],["1201","味全"],["1203","味王"],["1210","大成"],["1213","大飲"],["1215","卜蜂"],["1216","統一"],["1217","愛之味"],["1218","泰山"],["1219","福壽"],["1220","台榮"],["1225","福懋油"],["1227","佳格"],["1229","聯華"],["1231","聯華食"],["1232","大統益"],["1233","天仁"],["1234","黑松"],["1235","興泰"],["1236","宏亞"],["1240","茂生農經"],["1256","鮮活果汁-KY"],["1259","安心"],["1264","德麥"],["1268","漢來美食"],["1294","漢田生技"],["1295","生合"],["1301","台塑"],["1303","南亞"],["1304","台聚"],["1305","華夏"],["1307","三芳"],["1308","亞聚"],["1309","台達化"],["1310","台苯"],["1312","國喬"],["1312A","國喬特"],["1313","聯成"],["1314","中石化"],["1315","達新"],["1316","上曜"],["1319","東陽"],["1321","大洋"],["1323","永裕"],["1324","地球"],["1325","恆大"],["1326","台化"],["1336","台翰"],["1337","再生-KY"],["1338","廣華-KY"],["1339","昭輝"],["1340","勝悅-KY"],["1341","富林-KY"],["1342","八貫"],["1402","遠東新"],["1409","新纖"],["1410","南染"],["1413","宏洲"],["1414","東和"],["1416","廣豐"],["1417","嘉裕"],["1418","東華"],["1419","新紡"],["1423","利華"],["1432","大魯閣"],["1434","福懋"],["1435","中福"],["1436","華友聯"],["1437","勤益控"],["1438","三地開發"],["1439","雋揚"],["1440","南紡"],["1441","大東"],["1442","名軒"],["1443","立益物流"],["1444","力麗"],["1445","大宇"],["1446","宏和"],["1447","力鵬"],["1449","佳和"],["1451","年興"],["1452","宏益"],["1453","大將"],["1454","台富"],["1455","集盛"],["1456","怡華"],["1457","宜進"],["1459","聯發"],["1460","宏遠"],["1463","強盛新"],["1464","得力"],["1465","偉全"],["1466","聚隆"],["1467","南緯"],["1468","昶和"],["1470","大統新創"],["1471","首利"],["1472","三洋實業"],["1473","台南"],["1474","弘裕"],["1475","業旺"],["1476","儒鴻"],["1477","聚陽"],["1503","士電"],["1504","東元"],["1506","正道"],["1512","瑞利"],["1513","中興電"],["1514","亞力"],["1515","力山"],["1516","川飛"],["1517","利奇"],["1519","華城"],["1521","大億"],["1522","堤維西"],["1524","耿鼎"],["1525","江申"],["1526","日馳"],["1527","鑽全"],["1528","恩德"],["1529","樂事綠能"],["1530","亞崴"],["1531","高林股"],["1532","勤美"],["1533","車王電"],["1535","中宇"],["1536","和大"],["1537","廣隆"],["1538","正峰"],["1539","巨庭"],["1540","喬福"],["1541","錩泰"],["1558","伸興"],["1560","中砂"],["1563","巧新"],["1565","精華"],["1568","倉佑"],["1569","濱川"],["1570","力肯"],["1580","新麥"],["1582","信錦"],["1583","程泰"],["1584","精剛"],["1586","和勤"],["1587","吉茂"],["1590","亞德客-KY"],["1591","駿吉-KY"],["1593","祺驊"],["1595","川寶"],["1597","直得"],["1598","岱宇"],["1599","宏佳騰"],["1603","華電"],["1604","聲寶"],["1605","華新"],["1608","華榮"],["1609","大亞"],["1611","中電"],["1612","宏泰"],["1614","三洋電"],["1615","大山"],["1616","億泰"],["1617","榮星"],["1618","合機"],["1623","大東電"],["1626","艾美特-KY"],["1702","南僑"],["1707","葡萄王"],["1708","東鹼"],["1709","和益"],["1710","東聯"],["1711","永光"],["1712","興農"],["1713","國化"],["1714","和桐"],["1717","長興"],["1718","中纖"],["1720","生達"],["1721","國慶科技"],["1722","台肥"],["1723","中碳"],["1725","元禎"],["1726","永記"],["1727","中華化"],["1730","花仙子"],["1731","美吾華"],["1732","毛寶"],["1733","五鼎"],["1734","杏輝"],["1735","日勝化"],["1736","喬山"],["1737","臺鹽"],["1742","台蠟"],["1752","南光"],["1760","寶齡富錦"],["1762","中化生"],["1773","勝一"],["1776","展宇"],["1777","生泰"],["1780","立弘"],["1781","合世"],["1783","和康生"],["1784","訊聯"],["1785","光洋科"],["1786","科妍"],["1788","杏昌"],["1789","神隆"],["1795","美時"],["1796","金穎生技"],["1799","易威"],["1802","台玻"],["1805","寶徠"],["1806","冠軍"],["1808","潤隆"],["1809","中釉"],["1810","和成"],["1813","寶利徠"],["1815","富喬"],["1817","凱撒衛"],["1903","士紙"],["1904","正隆"],["1905","華紙"],["1906","寶隆"],["1907","永豐餘"],["1909","榮成"],["2002","中鋼"],["2002A","中鋼特"],["2006","東和鋼鐵"],["2007","燁興"],["2008","高興昌"],["2009","第一銅"],["2010","春源"],["2012","春雨"],["2013","中鋼構"],["2014","中鴻"],["2015","豐興"],["2017","官田鋼"],["2020","美亞"],["2022","聚亨"],["2023","燁輝"],["2024","志聯"],["2025","千興"],["2027","大成鋼"],["2028","威致"],["2029","盛餘"],["2030","彰源"],["2031","新光鋼"],["2032","新鋼"],["2033","佳大"],["2034","允強"],["2035","唐榮"],["2038","海光"],["2049","上銀"],["2059","川湖"],["2061","風青"],["2062","橋椿"],["2063","世鎧"],["2064","晉椿"],["2065","世豐"],["2066","世德"],["2067","嘉鋼"],["2069","運錩"],["2070","精湛"],["2072","世紀能源"],["2073","雄順"],["2101","南港"],["2102","泰豐"],["2103","台橡"],["2104","國際中橡"],["2105","正新"],["2106","建大"],["2107","厚生"],["2108","南帝"],["2109","華豐"],["2114","鑫永銓"],["2115","六暉-KY"],["2201","裕隆"],["2204","中華"],["2206","三陽工業"],["2207","和泰車"],["2208","台船"],["2211","長榮鋼"],["2221","大甲"],["2227","裕日車"],["2228","劍麟"],["2230","泰茂"],["2231","為升"],["2233","宇隆"],["2235","謚源"],["2236","百達-KY"],["2237","華德動能-創"],["2239","英利-KY"],["2241","艾姆勒"],["2243","宏旭-KY"],["2247","汎德永業"],["2248","華勝-KY"],["2249","湧盛"],["2250","IKKA-KY"],["2254","巨鎧精密-創"],["2258","鴻華先進-創"],["2301","光寶科"],["2302","麗正"],["2303","聯電"],["2305","全友"],["2308","台達電"],["2312","金寶"],["2313","華通"],["2316","楠梓電"],["2317","鴻海"],["2321","東訊"],["2323","中環"],["2324","仁寶"],["2327","國巨*"],["2328","廣宇"],["2329","華泰"],["2330","台積電"],["2331","精英"],["2332","友訊"],["2337","旺宏"],["2338","光罩"],["2340","台亞"],["2342","茂矽"],["2344","華邦電"],["2345","智邦"],["2347","聯強"],["2348","海悅"],["2348A","海悅甲特"],["2349","錸德"],["2351","順德"],["2352","佳世達"],["2353","宏碁"],["2354","鴻準"],["2355","敬鵬"],["2356","英業達"],["2357","華碩"],["2359","所羅門"],["2360","致茂"],["2362","藍天"],["2363","矽統"],["2364","倫飛"],["2365","昆盈"],["2367","燿華"],["2368","金像電"],["2369","菱生"],["2371","大同"],["2373","震旦行"],["2374","佳能"],["2375","凱美"],["2376","技嘉"],["2377","微星"],["2379","瑞昱"],["2380","虹光"],["2382","廣達"],["2383","台光電"],["2385","群光"],["2387","精元"],["2388","威盛"],["2390","云辰"],["2392","正崴"],["2393","億光"],["2395","研華"],["2397","友通"],["2399","映泰"],["2401","凌陽"],["2402","毅嘉"],["2404","漢唐"],["2405","輔信"],["2406","國碩"],["2408","南亞科"],["2409","友達"],["2412","中華電"],["2413","環科"],["2414","精技"],["2415","錩新"],["2417","圓剛"],["2419","仲琦"],["2420","新巨"],["2421","建準"],["2423","固緯"],["2424","隴華"],["2425","承啟"],["2426","鼎元"],["2427","三商電"],["2428","興勤"],["2429","銘旺科"],["2430","燦坤"],["2431","聯昌"],["2432","倚天酷碁-創"],["2433","互盛電"],["2434","統懋"],["2436","偉詮電"],["2438","翔耀"],["2439","美律"],["2440","太空梭"],["2441","超豐"],["2442","新美齊"],["2444","兆勁"],["2449","京元電子"],["2450","神腦"],["2451","創見"],["2453","凌群"],["2454","聯發科"],["2455","全新"],["2457","飛宏"],["2458","義隆"],["2459","敦吉"],["2460","建通"],["2461","光群雷"],["2462","良得電"],["2464","盟立"],["2465","麗臺"],["2466","冠西電"],["2467","志聖"],["2468","華經"],["2471","資通"],["2472","立隆電"],["2474","可成"],["2476","鉅祥"],["2477","美隆電"],["2478","大毅"],["2480","敦陽科"],["2481","強茂"],["2482","連宇"],["2483","百容"],["2484","希華"],["2485","兆赫"],["2486","一詮"],["2488","漢平"],["2489","瑞軒"],["2491","吉祥全"],["2492","華新科"],["2493","揚博"],["2495","普安"],["2496","卓越"],["2497","怡利電"],["2498","宏達電"],["2501","國建"],["2504","國產"],["2505","國揚"],["2506","太設"],["2509","全坤建"],["2511","太子"],["2514","龍邦"],["2515","中工"],["2516","新建"],["2520","冠德"],["2524","京城"],["2527","宏璟"],["2528","皇普"],["2530","華建"],["2534","宏盛"],["2535","達欣工"],["2536","宏普"],["2537","聯上發"],["2538","基泰"],["2539","櫻花建"],["2540","愛山林"],["2542","興富發"],["2543","皇昌"],["2545","皇翔"],["2546","根基"],["2547","日勝生"],["2548","華固"],["2596","綠意"],["2597","潤弘"],["2601","益航"],["2603","長榮"],["2605","新興"],["2606","裕民"],["2607","榮運"],["2608","嘉里大榮"],["2609","陽明"],["2610","華航"],["2611","志信"],["2612","中航"],["2613","中櫃"],["2614","東森"],["2615","萬海"],["2616","山隆"],["2617","台航"],["2618","長榮航"],["2630","亞航"],["2633","台灣高鐵"],["2634","漢翔"],["2636","台驊控股"],["2637","慧洋-KY"],["2640","大車隊"],["2641","正德"],["2642","宅配通"],["2643","捷迅"],["2645","長榮航太"],["2646","星宇航空"],["2701","萬企"],["2702","華園"],["2704","國賓"],["2705","六福"],["2706","第一店"],["2707","晶華"],["2712","遠雄來"],["2718","全心投控"],["2719","燦星旅"],["2722","夏都"],["2723","美食-KY"],["2724","藝舍-KY"],["2726","雅茗-KY"],["2727","王品"],["2729","瓦城"],["2731","雄獅"],["2732","六角"],["2734","易飛網"],["2736","富野"],["2739","寒舍"],["2740","華軒"],["2743","山富"],["2745","五福"],["2748","雲品"],["2751","王座"],["2752","豆府"],["2753","八方雲集"],["2754","亞洲藏壽司"],["2755","揚秦"],["2756","聯發國際"],["2762","世界健身-KY"],["2801","彰銀"],["2812","台中銀"],["2816","旺旺保"],["2820","華票"],["2832","台產"],["2834","臺企銀"],["2836","高雄銀"],["2836A","高雄銀甲特"],["2838","聯邦銀"],["2838A","聯邦銀甲特"],["2845","遠東銀"],["2849","安泰銀"],["2850","新產"],["2851","中再保"],["2852","第一保"],["2855","統一證"],["2880","華南金"],["2881","富邦金"],["2881A","富邦特"],["2881B","富邦金乙特"],["2881C","富邦金丙特"],["2882","國泰金"],["2882A","國泰特"],["2882B","國泰金乙特"],["2883","凱基金"],["2883B","凱基金乙特"],["2884","玉山金"],["2885","元大金"],["2886","兆豐金"],["2887","台新新光金"],["2887E","台新新光戊特一"],["2887F","台新新光戊特二"],["2887G","台新新光庚特一"],["2887H","台新新光庚特二"],["2887I","台新新光辛特"],["2887Z1","台新新光己特"],["2889","國票金"],["2890","永豐金"],["2891","中信金"],["2891B","中信金乙特"],["2891C","中信金丙特"],["2892","第一金"],["2897","王道銀行"],["2897B","王道銀乙特"],["2901","欣欣"],["2903","遠百"],["2904","匯僑"],["2905","三商"],["2906","高林"],["2908","特力"],["2910","統領"],["2911","麗嬰房"],["2912","統一超"],["2913","農林"],["2915","潤泰全"],["2916","滿心"],["2923","鼎固-KY"],["2924","宏太-KY"],["2926","誠品生活"],["2929","淘帝-KY"],["2937","集雅社"],["2938","床的世界"],["2939","永邑-KY"],["2941","米斯特"],["2945","三商家購"],["2947","振宇五金"],["2948","寶陞"],["2949","欣新網"],["3002","歐格"],["3003","健和興"],["3004","豐達科"],["3005","神基"],["3006","晶豪科"],["3008","大立光"],["3010","華立"],["3011","今皓"],["3013","晟銘電"],["3014","聯陽"],["3015","全漢"],["3016","嘉晶"],["3017","奇鋐"],["3018","隆銘綠能"],["3019","亞光"],["3021","鴻名"],["3022","威強電"],["3023","信邦"],["3024","憶聲"],["3025","星通"],["3026","禾伸堂"],["3027","盛達"],["3028","增你強"],["3029","零壹"],["3030","德律"],["3031","佰鴻"],["3032","偉訓"],["3033","威健"],["3034","聯詠"],["3035","智原"],["3036","文曄"],["3037","欣興"],["3038","全台"],["3040","遠見"],["3041","揚智"],["3042","晶技"],["3043","科風"],["3044","健鼎"],["3045","台灣大"],["3046","建碁"],["3047","訊舟"],["3048","益登"],["3049","精金"],["3050","鈺德"],["3051","力特"],["3052","夆典"],["3054","立萬利"],["3055","蔚華科"],["3056","富華新"],["3057","喬鼎"],["3058","立德"],["3059","華晶科"],["3060","銘異"],["3062","建漢"],["3064","泰偉"],["3066","李洲"],["3067","全域"],["3071","協禧"],["3073","天方能源"],["3078","僑威"],["3081","聯亞"],["3083","網龍"],["3085","新零售"],["3086","華義*"],["3088","艾訊"],["3090","日電貿"],["3092","鴻碩"],["3093","港建*"],["3094","聯傑"],["3095","及成"],["3105","穩懋"],["3114","好德"],["3115","富榮綱"],["3118","進階"],["3122","笙泉"],["3128","昇銳"],["3130","一零四"],["3131","弘塑"],["3135","凌航"],["3138","耀登"],["3141","晶宏"],["3147","大綜"],["3149","正達"],["3150","鈺寶-創"],["3152","璟德"],["3158","嘉實"],["3162","精確"],["3163","波若威"],["3164","景岳"],["3167","大量"],["3168","眾福科"],["3169","亞信"],["3171","炎洲流通"],["3176","基亞"],["3178","公準"],["3188","鑫龍騰"],["3189","景碩"],["3191","雲嘉南"],["3205","佰研"],["3206","志豐"],["3207","耀勝"],["3209","全科"],["3211","順達"],["3213","茂訊"],["3217","優群"],["3218","大學光"],["3219","倚強科"],["3221","台嘉碩"],["3224","三顧"],["3226","龍鋒"],["3227","原相"],["3228","金麗科"],["3229","晟鈦"],["3230","錦明"],["3231","緯創"],["3232","昱捷"],["3234","光環"],["3236","千如"],["3252","海灣"],["3257","虹冠電"],["3259","鑫創"],["3260","威剛"],["3264","欣銓"],["3265","台星科"],["3266","昇陽"],["3268","海德威"],["3272","東碩"],["3276","宇環"],["3284","太普高"],["3285","微端"],["3287","廣寰科"],["3288","點晶"],["3289","宜特"],["3290","東浦"],["3293","鈊象"],["3294","英濟"],["3296","勝德"],["3297","杭特"],["3303","岱稜"],["3305","昇貿"],["3306","鼎天"],["3308","聯德"],["3310","佳穎"],["3311","閎暉"],["3312","弘憶股"],["3313","斐成"],["3317","尼克森"],["3321","同泰"],["3322","建舜電"],["3323","加百裕"],["3324","雙鴻"],["3325","旭品"],["3332","幸康"],["3338","泰碩"],["3339","泰谷"],["3346","麗清"],["3349","寶德"],["3354","律勝"],["3356","奇偶"],["3357","臺慶科"],["3360","尚立"],["3362","先進光"],["3363","上詮"],["3372","典範"],["3373","熱映"],["3374","精材"],["3376","新日興"],["3379","彬台"],["3380","明泰"],["3388","崇越電"],["3390","旭軟"],["3402","漢科"],["3406","玉晶光"],["3413","京鼎"],["3416","融程電"],["3419","譁裕"],["3430","奇鈦科"],["3432","台端"],["3434","哲固"],["3437","榮創"],["3438","類比科"],["3441","聯一光"],["3443","創意"],["3444","利機"],["3447","展達"],["3450","聯鈞"],["3455","由田"],["3465","進泰電子"],["3466","德晉"],["3467","台灣精材"],["3479","安勤"],["3481","群創"],["3483","力致"],["3484","崧騰"],["3485","敘豐"],["3489","森寶"],["3490","單井"],["3491","昇達科"],["3492","長盛"],["3494","誠研"],["3498","陽程"],["3499","環天科"],["3501","維熹"],["3504","揚明光"],["3508","位速"],["3511","矽瑪"],["3512","皇龍"],["3515","華擎"],["3516","亞帝歐"],["3518","柏騰"],["3520","華盈"],["3521","台鋼建設"],["3522","御嵿"],["3523","迎輝"],["3526","凡甲"],["3527","聚積"],["3528","安馳"],["3529","力旺"],["3530","晶相光"],["3531","先益"],["3532","台勝科"],["3533","嘉澤"],["3535","晶彩科"],["3537","堡達"],["3540","曜越"],["3541","西柏"],["3543","州巧"],["3545","敦泰"],["3546","宇峻"],["3548","兆利"],["3550","聯穎"],["3551","世禾"],["3552","同致"],["3555","博士旺"],["3556","禾瑞亞"],["3557","嘉威"],["3558","神準"],["3563","牧德"],["3564","其陽"],["3567","逸昌"],["3570","大塚"],["3576","聯合再生"],["3577","泓格"],["3580","友威科"],["3581","博磊"],["3583","辛耘"],["3587","閎康"],["3588","通嘉"],["3591","艾笛森"],["3592","瑞鼎"],["3593","力銘"],["3594","磐儀"],["3596","智易"],["3597","映興"],["3605","宏致"],["3607","谷崧"],["3609","三一東林"],["3611","鼎翰"],["3615","安可"],["3617","碩天"],["3622","洋華"],["3623","富晶通"],["3624","光頡"],["3625","西勝"],["3628","盈正"],["3629","地心引力"],["3630","新鉅科"],["3631","晟楠"],["3632","研勤"],["3645","達邁"],["3646","艾恩特"],["3652","精聯"],["3653","健策"],["3661","世芯-KY"],["3663","鑫科"],["3664","安瑞-KY"],["3665","貿聯-KY"],["3666","光耀"],["3669","圓展"],["3672","康聯訊"],["3673","TPK-KY"],["3675","德微"],["3679","新至陞"],["3680","家登"],["3684","榮昌"],["3685","元創精密"],["3686","達能"],["3687","歐買尬"],["3689","湧德"],["3691","碩禾"],["3693","營邦"],["3694","海華"],["3701","大眾控"],["3702","大聯大"],["3703","欣陸"],["3704","合勤控"],["3705","永信"],["3706","神達"],["3707","漢磊"],["3708","上緯控股"],["3709","鑫聯大投控"],["3710","連展投控"],["3711","日月光投控"],["3712","永崴投控"],["3713","新晶投控"],["3714","富采"],["3715","定穎投控"],["3716","中化控股"],["3717","聯嘉投控"],["3718","中光電投控"],["4102","永日"],["4104","佳醫"],["4105","東洋"],["4106","雃博"],["4107","邦特"],["4108","懷特"],["4109","加捷生醫"],["4111","濟生"],["4113","聯上"],["4114","健喬"],["4116","明基醫"],["4119","旭富"],["4120","友華"],["4121","優盛"],["4123","晟德"],["4126","太醫"],["4127","天良"],["4128","中天"],["4129","聯合"],["4131","浩泰"],["4133","亞諾法"],["4137","麗豐-KY"],["4138","曜亞"],["4139","馬光-KY"],["4142","國光生"],["4147","中裕"],["4148","全宇生技-KY"],["4153","鈺緯"],["4154","樂威科-KY"],["4155","訊映"],["4157","太景*-KY"],["4160","訊聯基因"],["4161","聿新科"],["4162","智擎"],["4163","鐿鈦"],["4164","承業醫"],["4166","友霖"],["4167","松瑞藥"],["4168","醣聯"],["4169","泰宗"],["4171","瑞基"],["4173","久裕"],["4174","浩鼎"],["4175","杏一"],["4178","永笙-KY"],["4183","福永生技"],["4188","安克"],["4190","佐登-KY"],["4192","杏國"],["4195","基米-創"],["4198","欣大健康"],["4205","中華食"],["4207","環泰"],["4303","信立"],["4304","勝昱"],["4305","世坤"],["4306","炎洲"],["4401","東隆興"],["4402","郡都開發"],["4406","新昕纖"],["4413","飛寶企業"],["4414","如興"],["4416","三圓"],["4417","金洲"],["4419","皇家美食"],["4420","光明"],["4426","利勤"],["4430","耀億"],["4432","銘旺實"],["4433","興采"],["4438","廣越"],["4439","冠星-KY"],["4440","宜新實業"],["4441","振大環球"],["4442","竣邦-KY"],["4502","健信"],["4503","金雨"],["4506","崇友"],["4510","高鋒"],["4513","福裕"],["4523","永彰"],["4526","東台"],["4527","方土霖"],["4528","江興鍛"],["4529","淳紳"],["4530","天意能創"],["4532","瑞智"],["4533","協易機"],["4534","慶騰"],["4535","至興"],["4536","拓凱"],["4538","大詠城"],["4540","全球傳動"],["4541","晟田"],["4542","科嶠"],["4543","萬在"],["4545","銘鈺"],["4549","桓達"],["4550","長佳"],["4551","智伸科"],["4552","力達-KY"],["4554","橙的"],["4555","氣立"],["4556","旭然"],["4557","永新-KY"],["4558","寶緯"],["4560","強信-KY"],["4561","健椿"],["4562","穎漢"],["4563","百德"],["4564","元翎"],["4565","宏偉"],["4566","時碩工業"],["4568","科際精密"],["4569","六方科-KY"],["4571","鈞興-KY"],["4572","駐龍"],["4576","大銀微系統"],["4577","達航科技"],["4580","捷流閥業"],["4581","光隆精密-KY"],["4582","聚恆-創"],["4583","台灣精銳"],["4584","君帆"],["4585","達明"],["4588","玖鼎電力"],["4590","富田-創"],["4609","唐鋒"],["4702","中美實"],["4706","大恭"],["4707","磐亞"],["4711","永純"],["4714","永捷"],["4716","大立"],["4720","德淵"],["4721","美琪瑪"],["4722","國精化"],["4726","永昕"],["4728","雙美"],["4729","熒茂"],["4735","豪展"],["4736","泰博"],["4737","華廣"],["4739","康普"],["4741","泓瀚"],["4743","合一"],["4744","皇將"],["4745","合富-KY"],["4746","台耀"],["4747","強生*"],["4749","新應材"],["4754","國碳科"],["4755","三福化"],["4760","勤凱"],["4763","材料*-KY"],["4764","雙鍵"],["4766","南寶"],["4767","誠泰科技"],["4768","晶呈科技"],["4770","上品"],["4771","望隼"],["4772","台特化"],["4804","大略-KY"],["4806","桂田文創"],["4807","日成-KY"],["4903","聯光通"],["4904","遠傳"],["4905","台聯電"],["4906","正文"],["4907","富宇"],["4908","前鼎"],["4909","新復興"],["4911","德英"],["4912","聯德控股-KY"],["4915","致伸"],["4916","事欣科"],["4919","新唐"],["4923","力士"],["4924","欣厚-KY"],["4927","泰鼎-KY"],["4930","燦星網"],["4931","新盛力"],["4933","友輝"],["4934","太極"],["4935","茂林-KY"],["4938","和碩"],["4939","亞電"],["4942","嘉彰"],["4943","康控-KY"],["4946","辣椒"],["4949","有成精密"],["4950","金耘國際"],["4951","精拓科"],["4952","凌通"],["4953","緯致"],["4956","光鋐"],["4958","臻鼎-KY"],["4960","誠美材"],["4961","天鈺"],["4966","譜瑞-KY"],["4967","十銓"],["4968","立積"],["4971","IET-KY"],["4972","湯石照明"],["4973","廣穎"],["4974","亞泰"],["4976","佳凌"],["4977","眾達-KY"],["4979","華星光"],["4989","榮科"],["4991","環宇-KY"],["4994","傳奇"],["4995","晶達"],["4999","鑫禾"],["5007","三星"],["5009","榮剛"],["5011","久陽"],["5013","強新"],["5014","建錩"],["5015","華祺"],["5016","松和"],["5201","凱衛"],["5202","力新"],["5203","訊連"],["5205","中茂"],["5206","坤悅"],["5209","新鼎"],["5210","寶碩"],["5211","蒙恬"],["5212","凌網"],["5213","亞昕"],["5215","科嘉-KY"],["5220","萬達光電"],["5222","全訊"],["5223","安力-KY"],["5225","東科-KY"],["5227","立凱-KY"],["5228","鈺鎧"],["5230","雷笛克光學"],["5234","達興材料"],["5236","凌陽創新"],["5243","乙盛-KY"],["5244","弘凱"],["5245","智晶"],["5251","天鉞電"],["5258","虹堡"],["5263","智崴"],["5269","祥碩"],["5272","笙科"],["5274","信驊"],["5276","達輝-KY"],["5278","尚凡*"],["5283","禾聯碩"],["5284","jpp-KY"],["5285","界霖"],["5287","數字"],["5288","豐祥-KY"],["5289","宜鼎"],["5291","邑昇"],["5292","華懋"],["5299","杰力"],["5301","寶得利"],["5302","太欣"],["5306","桂盟"],["5309","系統電"],["5310","天剛"],["5312","寶島科"],["5314","世紀*"],["5315","光聯"],["5321","美而快"],["5324","士開"],["5328","華容"],["5340","建榮"],["5344","立衛"],["5345","馥鴻"],["5347","世界"],["5348","正能量智能"],["5351","鈺創"],["5353","台林"],["5355","佳總"],["5356","協益"],["5364","力麗店"],["5381","光譜"],["5386","青雲"],["5388","中磊"],["5392","能率"],["5398","慕康生醫"],["5403","中菲"],["5410","國眾"],["5425","台半"],["5426","振發"],["5432","新門"],["5434","崇越"],["5438","東友"],["5439","高技"],["5443","均豪"],["5450","南良"],["5452","佶優"],["5455","昇益"],["5457","宣德"],["5460","同協"],["5464","霖宏"],["5465","富驊"],["5468","凱鈺"],["5469","瀚宇博"],["5471","松翰"],["5474","聰泰"],["5475","德宏"],["5478","智冠"],["5481","新華"],["5483","中美晶"],["5484","慧友"],["5487","通泰"],["5488","松普"],["5489","彩富"],["5490","同亨"],["5493","三聯"],["5498","凱崴"],["5508","永信建"],["5511","德昌"],["5512","力麒"],["5514","三豐"],["5515","建國"],["5516","雙喜"],["5519","隆大"],["5520","力泰"],["5521","工信"],["5522","遠雄"],["5523","豐謙"],["5525","順天"],["5529","鉅陞"],["5530","龍巖"],["5531","鄉林"],["5533","皇鼎"],["5534","長虹"],["5536","聖暉*"],["5538","東明-KY"],["5543","桓鼎-KY"],["5546","永固-KY"],["5547","久舜"],["5548","安倉"],["5601","台聯櫃"],["5603","陸海"],["5604","中連"],["5607","遠雄港"],["5608","四維航"],["5609","中菲行"],["5701","劍湖山"],["5703","亞都"],["5704","老爺知"],["5706","鳳凰"],["5864","致和證"],["5871","中租-KY"],["5871A","中租-KY甲特"],["5876","上海商銀"],["5878","台名"],["5880","合庫金"],["5902","德記"],["5903","全家"],["5904","寶雅*"],["5905","南仁湖"],["5906","台南-KY"],["5907","大洋-KY"],["6005","群益證"],["6015","宏遠證"],["6016","康和證"],["6020","大展證"],["6021","美好證"],["6023","元大期"],["6024","群益期"],["6026","福邦證"],["6028","公勝保經"],["6101","寬魚國際"],["6103","合邦"],["6104","創惟"],["6108","競國"],["6109","亞元"],["6111","光聚晶電"],["6112","邁達特"],["6113","亞矽"],["6114","久威"],["6115","鎰勝"],["6116","彩晶"],["6117","迎廣"],["6118","建達"],["6120","達運"],["6121","新普"],["6122","擎邦"],["6123","上奇"],["6124","業強"],["6125","廣運"],["6126","信音"],["6127","九豪"],["6128","上福"],["6129","普誠"],["6130","上亞科技"],["6133","金橋"],["6134","萬旭"],["6136","富爾特"],["6138","茂達"],["6139","亞翔"],["6140","訊達"],["6141","柏承"],["6142","友勁"],["6143","振曜"],["6144","得利影"],["6146","耕興"],["6147","頎邦"],["6148","驊宏資"],["6150","撼訊"],["6151","晉倫"],["6152","百一"],["6153","嘉聯益"],["6154","順發"],["6155","鈞寶"],["6156","松上"],["6158","禾昌"],["6160","欣技"],["6161","捷波"],["6163","華電網"],["6164","華興"],["6165","浪凡"],["6166","凌華"],["6167","久正"],["6168","宏齊"],["6169","昱泉"],["6170","統振"],["6171","大城地產"],["6173","信昌電"],["6174","安碁"],["6175","立敦"],["6176","瑞儀"],["6177","達麗"],["6179","亞通"],["6180","橘子"],["6182","合晶"],["6183","關貿"],["6184","大豐電"],["6185","幃翔"],["6186","新潤"],["6187","萬潤"],["6188","廣明"],["6189","豐藝"],["6190","萬泰科"],["6191","精成科"],["6192","巨路"],["6194","育富"],["6195","詩肯"],["6196","帆宣"],["6197","佳必琪"],["6198","瑞築"],["6199","天品"],["6201","亞弘電"],["6202","盛群"],["6203","海韻電"],["6204","艾華"],["6205","詮欣"],["6206","飛捷"],["6207","雷科"],["6208","日揚"],["6209","今國光"],["6210","慶生"],["6212","理銘"],["6213","聯茂"],["6214","精誠"],["6215","和椿"],["6216","居易"],["6217","中探針"],["6218","豪勉"],["6219","富旺"],["6220","岳豐"],["6221","晉泰"],["6222","立軒"],["6223","旺矽"],["6224","聚鼎"],["6225","天瀚"],["6226","光鼎"],["6227","茂綸"],["6228","全譜"],["6229","研通"],["6230","尼得科超眾"],["6231","系微"],["6233","旺玖"],["6234","高僑"],["6235","華孚"],["6236","中湛"],["6237","驊訊"],["6239","力成"],["6240","松崗"],["6241","鑫永洋"],["6242","立康"],["6243","迅杰"],["6244","茂迪"],["6245","立端"],["6246","臺龍"],["6248","沛波"],["6257","矽格"],["6259","百徽"],["6261","久元"],["6263","普萊德"],["6264","富裔"],["6265","方土昶"],["6266","泰詠"],["6269","台郡"],["6270","倍微"],["6271","同欣電"],["6272","驊陞"],["6274","台燿"],["6275","元山"],["6276","安鈦克"],["6277","宏正"],["6278","台表科"],["6279","胡連"],["6281","全國電"],["6282","康舒"],["6283","淳安"],["6284","佳邦"],["6285","啟碁"],["6290","良維"],["6291","沛亨"],["6292","迅德"],["6294","智基"],["6405","悅城"],["6409","旭隼"],["6411","晶焱"],["6412","群電"],["6414","樺漢"],["6415","矽力*-KY"],["6416","瑞祺電通"],["6417","韋僑"],["6418","詠昇"],["6419","京晨科"],["6423","億而得"],["6425","易發"],["6426","統新"],["6431","光麗-KY"],["6432","今展科"],["6435","大中"],["6438","迅得"],["6441","廣錠"],["6442","光聖"],["6443","元晶"],["6446","藥華藥"],["6449","鈺邦"],["6451","訊芯-KY"],["6456","GIS-KY"],["6461","益得"],["6462","神盾"],["6464","台數科"],["6465","威潤"],["6467","泰合"],["6469","大樹"],["6470","宇智"],["6472","保瑞"],["6474","華豫寧"],["6477","安集"],["6482","弘煜科"],["6485","點序"],["6486","互動"],["6488","環球晶"],["6491","晶碩"],["6492","生華科"],["6494","九齊"],["6496","科懋"],["6498","久禾光"],["6499","益安"],["6504","南六"],["6505","台塑化"],["6506","雙邦"],["6508","惠光"],["6509","聚和"],["6510","精測"],["6512","啟發電"],["6515","穎崴"],["6516","勤崴國際"],["6517","保勝光學"],["6523","達爾膚"],["6525","捷敏-KY"],["6526","達發"],["6527","明達醫"],["6530","創威"],["6531","愛普*"],["6532","瑞耘"],["6533","晶心科"],["6534","正瀚-創"],["6535","順藥"],["6538","倉和"],["6541","泰福-KY"],["6542","隆中"],["6546","正基"],["6547","高端疫苗"],["6548","長科*"],["6550","北極星藥業-KY"],["6552","易華電"],["6556","勝品"],["6558","興能高"],["6560","欣普羅"],["6561","是方"],["6568","宏觀"],["6569","醫揚"],["6570","維田"],["6573","虹揚-KY"],["6574","霈方"],["6576","逸達"],["6577","勁豐"],["6578","達邦蛋白"],["6579","研揚"],["6581","鋼聯"],["6582","申豐"],["6584","南俊國際"],["6585","鼎基"],["6588","東典光電"],["6589","台康生技"],["6590","普鴻"],["6591","動力-KY"],["6592","和潤企業"],["6592A","和潤企業甲特"],["6592B","和潤企業乙特"],["6593","台灣銘板"],["6596","寬宏藝術"],["6597","立誠"],["6598","ABC-KY"],["6603","富強鑫"],["6604","儒億"],["6605","帝寶"],["6606","建德工業"],["6609","瀧澤科"],["6612","奈米醫材"],["6613","朋億*"],["6614","資拓宏宇"],["6615","慧智"],["6616","特昇-KY"],["6617","共信-KY"],["6620","漢達"],["6624","萬年清"],["6625","必應"],["6629","泰金-KY"],["6637","醫影"],["6640","均華"],["6641","基士德-KY"],["6642","富致"],["6643","M31"],["6645","金萬林-創"],["6649","台生材"],["6651","全宇昕"],["6654","天正國際"],["6655","科定"],["6657","華安"],["6658","聯策"],["6661","威健生技"],["6662","樂斯科"],["6664","群翊"],["6666","羅麗芬-KY"],["6667","信紘科"],["6668","中揚光"],["6669","緯穎"],["6670","復盛應用"],["6671","三能-KY"],["6672","騰輝電子-KY"],["6674","鋐寶科技"],["6679","鈺太"],["6680","鑫創電子"],["6683","雍智科技"],["6684","安格"],["6689","伊雲谷"],["6690","安碁資訊"],["6691","洋基工程"],["6692","進能服"],["6693","廣閎科"],["6695","芯鼎"],["6697","東捷資訊"],["6698","旭暉應材"],["6703","軒郁"],["6706","惠特"],["6708","天擎"],["6712","長聖"],["6715","嘉基"],["6716","應廣"],["6719","力智"],["6720","久昌"],["6721","信實"],["6722","輝創"],["6725","矽科宏晟"],["6727","亞泰金屬"],["6728","上洋"],["6730","常廣"],["6732","昇佳電子"],["6733","博晟生醫"],["6735","美達科技"],["6739","竹陞科技"],["6741","91APP*-KY"],["6742","澤米"],["6743","安普新"],["6751","智聯服務"],["6752","叡揚"],["6753","龍德造船"],["6754","匯僑設計"],["6756","威鋒電子"],["6757","台灣虎航"],["6761","穩得"],["6762","達亞"],["6763","綠界科技*"],["6767","台微醫"],["6768","志強-KY"],["6770","力積電"],["6771","平和環保-創"],["6776","展碁國際"],["6781","AES-KY"],["6782","視陽"],["6785","昱展新藥"],["6788","華景電"],["6789","采鈺"],["6790","永豐實"],["6791","虎門科技"],["6792","詠業"],["6794","向榮生技"],["6796","晉弘"],["6799","來頡"],["6803","崑鼎"],["6804","明係"],["6805","富世達"],["6807","峰源-KY"],["6811","宏碁資訊"],["6821","聯寶"],["6823","濾能"],["6825","和暢科技"],["6829","千附精密"],["6830","汎銓"],["6831","邁科"],["6834","天二科技"],["6835","圓裕"],["6838","台新藥"],["6840","東研信超"],["6841","長佳智能"],["6843","進典"],["6844","諾貝兒"],["6846","綠茵"],["6854","錼創科技-KY創"],["6855","數泓科"],["6856","鑫傳"],["6859","伯特光"],["6861","睿生光電"],["6862","三集瑞-KY"],["6863","永道-KY"],["6865","偉康科技"],["6869","雲豹能源"],["6870","騰雲"],["6872","浩宇生醫"],["6873","泓德能源"],["6874","倍力"],["6875","國邑*"],["6877","鏵友益"],["6881","潤德"],["6884","海柏特"],["6885","全福生技"],["6887","寶綠特-KY"],["6890","來億-KY"],["6894","衛司特"],["6895","宏碩系統"],["6898","程曦資訊"],["6899","創為精密"],["6901","鑽石投資"],["6902","GOGOLOOK"],["6903","巨漢"],["6904","伯鑫"],["6906","現觀科"],["6907","雅特力-KY"],["6908","宏碁遊戲-創"],["6909","創控"],["6910","德鴻"],["6913","鴻呈"],["6914","阜爾運通"],["6916","華凌"],["6918","愛派司"],["6919","康霈*"],["6921","嘉雨思-創"],["6922","宸曜"],["6923","中台"],["6924","榮惠-KY創"],["6925","意藍"],["6928","攸泰科技"],["6929","佑全"],["6931","青松健康"],["6933","AMAX-KY"],["6934","心誠鎂"],["6936","永鴻生技"],["6937","天虹"],["6938","藍新資訊"],["6944","兆聯實業"],["6945","圓祥生技"],["6947","台鎔科技"],["6949","沛爾*-創"],["6951","青新-創"],["6952","大武山"],["6953","家碩"],["6955","邦睿生技-創"],["6957","裕慶-KY"],["6958","日盛台駿"],["6958A","日盛台駿甲特"],["6961","旅天下"],["6962","奕力-KY"],["6965","中傑-KY"],["6967","汎瑋材料"],["6968","萬達寵物"],["6969","成信實業*-創"],["6971","惠民實業"],["6982","大井泵浦"],["6983","華洋精機"],["6986","和迅"],["6988","威力暘-創"],["6994","富威電力"],["6996","力領科技"],["6997","博弘"],["7402","邑錡"],["7547","碩網"],["7556","意德士"],["7584","樂意"],["7610","聯友金屬-創"],["7631","聚賢研發-創"],["7642","昶瑞機電"],["7689","大鵬科CLMX"],["7703","銳澤"],["7704","明遠精密"],["7705","三商餐飲"],["7708","全家餐飲"],["7709","榮田"],["7710","東擎科技"],["7711","永擎"],["7712","博盛半導體"],["7713","威力德生醫"],["7714","創泓科技"],["7715","裕山"],["7716","昱臺國際"],["7717","萊德光電-KY"],["7718","友鋮"],["7721","微程式"],["7722","LINEPAY"],["7723","築間"],["7728","光焱科技"],["7730","暉盛-創"],["7732","金興精密"],["7734","印能科技"],["7736","虎山"],["7738","東聯互動"],["7740","熙特爾-創"],["7743","金利食安"],["7744","崴寶"],["7747","昕奇雲端"],["7749","意騰-KY"],["7750","新代"],["7751","竑騰"],["7753","星亞"],["7757","金色三麥"],["7760","享溫馨"],["7765","中華資安"],["7767","仁大資訊"],["7768","頌勝科技"],["7769","鴻勁"],["7770","君曜"],["7772","耀穎"],["7777","能率亞洲"],["7780","大研生醫*"],["7782","光速火箭"],["7786","東方風能"],["7788","松川精密"],["7791","皇家可口"],["7792","安葆"],["7794","宏碁智新"],["7795","長廣"],["7799","禾榮科"],["7801","華芸科技"],["7803","雲象科技-創"],["7805","威聯通"],["7806","精華生醫"],["7810","捷創科技"],["7811","民盛"],["7812","稜研科技*-創"],["7814","海昌生技"],["7818","溢泰實業"],["7819","精誠金融"],["7820","立盈"],["7821","神數"],["7822","倍利科"],["7823","奧義賽博-KY創"],["7825","和亞智慧"],["7827","漢康-KY創"],["7828","創新服務"],["7835","永悅健康-創"],["7839","達人網"],["7842","天能綠電"],["7843","英柏得"],["7848","騏億鑫"],["7855","和運租車"],["7856","漢測"],["7861","貝爾威勒"],["7867","特力屋"],["7869","宏于電機"],["7872","登豐"],["7874","禾碩康-KY"],["7889","騰勢"],["7901","大大寬頻"],["8011","台通"],["8016","矽創"],["8021","尖點"],["8024","佑華"],["8027","鈦昇"],["8028","昇陽半導體"],["8032","光菱"],["8033","雷虎"],["8034","榮群"],["8038","長園科"],["8039","台虹"],["8040","九暘"],["8042","金山電"],["8043","蜜望實"],["8044","網家"],["8045","達運光電"],["8046","南電"],["8047","星雲"],["8048","德勝"],["8049","晶采"],["8050","廣積"],["8054","安國"],["8058","耐特"],["8059","凱碩"],["8064","東捷"],["8066","來思達"],["8067","志旭"],["8068","全達"],["8069","元太"],["8070","長華*"],["8071","能率網通"],["8072","陞泰"],["8074","鉅橡"],["8076","伍豐"],["8077","洛碁"],["8080","泰霖"],["8081","致新"],["8083","瑞穎"],["8084","巨虹"],["8085","福華"],["8086","宏捷科"],["8087","麗升能源"],["8088","品安"],["8089","康全電訊"],["8091","翔名"],["8092","建暐"],["8093","保銳"],["8096","擎亞"],["8097","常珵"],["8099","大世科"],["8101","華冠"],["8102","傑霖科技"],["8103","瀚荃"],["8104","錸寶"],["8105","凌巨"],["8107","大億金茂"],["8109","博大"],["8110","華東"],["8111","立碁"],["8112","至上"],["8112A","至上甲特"],["8114","振樺電"],["8121","越峰"],["8131","福懋科"],["8147","正淩"],["8150","南茂"],["8155","博智"],["8162","微矽電子-創"],["8163","達方"],["8171","天宇"],["8176","智捷"],["8182","加高"],["8201","無敵"],["8210","勤誠"],["8213","志超"],["8215","明基材"],["8222","寶一"],["8227","巨有科技"],["8234","新漢"],["8240","華宏"],["8249","菱光"],["8255","朋程"],["8261","富鼎"],["8271","宇瞻"],["8272","全景軟體"],["8277","商丞"],["8279","生展"],["8284","三竹"],["8289","泰藝"],["8291","尚茂"],["8299","群聯"],["8341","日友"],["8342","益張"],["8349","恒耀"],["8349A","恒耀甲特"],["8354","冠好"],["8358","金居"],["8367","建新國際"],["8374","羅昇"],["8383","千附"],["8390","金益鼎"],["8401","白紗科"],["8403","盛弘"],["8404","百和興業-KY"],["8409","商之器"],["8410","森田"],["8411","福貞-KY"],["8415","大國鋼"],["8416","實威"],["8421","旭源"],["8422","可寧衛*"],["8423","保綠-KY"],["8424","惠普"],["8426","紅木-KY"],["8429","金麗-KY"],["8431","匯鑽科"],["8432","東生華"],["8433","弘帆"],["8435","鉅邁"],["8436","大江"],["8437","大地-KY"],["8438","昶昕"],["8440","綠電"],["8442","威宏-KY"],["8443","阿瘦"],["8444","綠河-KY"],["8446","華研"],["8450","霹靂"],["8454","富邦媒"],["8455","大拓-KY"],["8462","柏文"],["8463","潤泰材"],["8464","億豐"],["8466","美吉吉-KY"],["8467","波力-KY"],["8472","納維康"],["8473","山林水"],["8476","台境*"],["8477","創業家"],["8478","東哥遊艇"],["8481","政伸"],["8482","商億-KY"],["8487","愛爾達-創"],["8488","吉源-KY"],["8489","三貝德"],["8499","鼎炫-KY"],["8905","裕國"],["8906","花王"],["8908","欣雄"],["8916","光隆"],["8917","欣泰"],["8921","沈氏"],["8923","時報"],["8924","大田"],["8926","台汽電"],["8927","北基"],["8928","鉅明"],["8929","富堡"],["8930","青鋼"],["8931","大汽電"],["8932","智通*"],["8933","愛地雅"],["8935","邦泰"],["8936","國統"],["8937","合騏*"],["8938","明安"],["8940","新天地"],["8941","關中"],["8942","森鉅"],["8996","高力"],["9103","美德醫療-DR"],["910322","康師傅-DR"],["9105","泰金寶-DR"],["910861","神州-DR"],["9110","越南控-DR"],["911608","明輝-DR"],["911622","泰聚亨-DR"],["911868","同方友友-DR"],["912000","晨訊科-DR"],["9136","巨騰-DR"],["9802","鈺齊-KY"],["9902","台火"],["9904","寶成"],["9905","大華"],["9906","欣巴巴"],["9907","統一實"],["9908","大台北"],["9910","豐泰"],["9911","櫻花"],["9912","偉聯"],["9914","美利達"],["9917","中保科"],["9918","欣天然"],["9919","康那香"],["9921","巨大"],["9924","福興"],["9925","新保"],["9926","新海"],["9927","泰銘"],["9928","中視"],["9929","秋雨"],["9930","中聯資源"],["9931","欣高"],["9933","中鼎"],["9934","成霖"],["9935","慶豐富"],["9937","全國"],["9938","百和"],["9939","宏全"],["9940","信義"],["9941","裕融"],["9941A","裕融甲特"],["9942","茂順"],["9943","好樂迪"],["9944","新麗"],["9945","潤泰新"],["9946","三發地產"],["9949","琉園"],["9950","萬國通"],["9951","皇田"],["9955","佳龍"],["9958","世紀鋼"],["9960","邁達康"],["9962","有益"]];
const stockNameKey=n=>String(n??'').normalize('NFKC').trim().replace(/\s/g,'').replace(/臺/g,'台').toUpperCase();
const stockCodeKey=n=>String(n??'').normalize('NFKC').trim().toUpperCase();
const stockByCode=new Map(stockDirectory);
const stockByName=new Map();
for(const [code,name] of stockDirectory){
 const key=stockNameKey(name);
 if(!stockByName.has(key))stockByName.set(key,[]);
 stockByName.get(key).push([code,name]);
}
function stockMatches(id,value){
 const q=id==='code'?stockCodeKey(value):stockNameKey(value);
 if(!q)return {exact:[],choices:[]};
 const exact=id==='code'?(stockByCode.has(q)?[[q,stockByCode.get(q)]]:[]):stockByName.get(q)||[];
 const key=([code,name])=>id==='code'?code:stockNameKey(name);
 const prefix=stockDirectory.filter(v=>key(v).startsWith(q));
 const contains=id==='stockname'&&prefix.length<8?stockDirectory.filter(v=>!key(v).startsWith(q)&&key(v).includes(q)):[];
 return {exact,choices:[...exact,...prefix.filter(v=>!exact.some(x=>x[0]===v[0])),...contains].slice(0,8)};
}
function showStockMatches(choices,message=''){
 const out=$('stock-lookup');if(!out)return;
 out.innerHTML=(message?'<p class="hint">'+H(message)+'</p>':'')+(choices.length?'<div class="stock-lookup-options" aria-label="台股查找結果">'+choices.map(([code,name])=>'<button type="button" class="plain stock-lookup-option" data-stock-pick="'+H(code)+'"><b>'+H(code)+'</b><span>'+H(name)+'</span></button>').join('')+'</div>':'');
}
function refreshStockTax(reset=false){
 if(reset&&$('tax-kind'))$('tax-kind').value=C.knownTaxKind(stockCodeKey($('code').value));
 previewBrokerFee();previewSaleTax();
}
function stockLookup(id){
 if(!edit||!['stocks','jointStocks'].includes(edit.key))return;
 const input=$(id),otherId=id==='code'?'stockname':'code',other=$(otherId);if(!input||!other)return;
 const priorCode=$('code').value;
 edit.lookupTouched=true;const previous=edit.lookupAuto;
 if(previous?.id===id)edit.lookupAuto=null;
 // Only replace a field we filled automatically, never a manually entered value.
 if(previous?.id===otherId&&other.value===previous.value){other.value='';edit.lookupAuto=null;}
 const {exact,choices}=stockMatches(id,input.value);
 if(exact.length===1){
  const [code,name]=exact[0],target=id==='code'?name:code,normalize=id==='code'?stockNameKey:stockCodeKey;
  if(!other.value.trim()||normalize(other.value)===normalize(target)){
   if(!other.value.trim()){other.value=target;edit.lookupAuto={id:otherId,value:target};}
   if(id==='code')input.value=code;
   showStockMatches([], '已配對 '+code+' '+name);
   refreshStockTax(id==='code'||$('code').value!==priorCode);return;
  }
  showStockMatches(exact,'名稱與代號可能不一致，點下方正確股票帶入。');
 }else if(choices.length)showStockMatches(choices,'選擇股票，自動帶入代號和名稱。');
 else showStockMatches([],input.value.trim()?'查無符合項目，可手動輸入代號及名稱。':'');
 refreshStockTax(id==='code'||$('code').value!==priorCode);
}
function selectStockMatch(code){
 if(!edit||!['stocks','jointStocks'].includes(edit.key)||!stockByCode.has(code))return;
 const name=stockByCode.get(code),changed=$('code').value!==code;
 $('code').value=code;$('stockname').value=name;edit.lookupTouched=true;edit.lookupAuto=null;
 showStockMatches([],'已配對 '+code+' '+name);refreshStockTax(changed);
}
function stockLookupConflict(code,name){
 const matches=stockByName.get(stockNameKey(name));
 return Boolean(matches?.length&&!matches.some(v=>v[0]===stockCodeKey(code)));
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
  fields+='<div class="twocol">'+inp('台股代號','code','text',old?.code??code,'placeholder="例如 0050" autocomplete="off" autocapitalize="characters" maxlength="12" required')+inp('中文名稱（選填）','stockname','text',old?.name??same?.name??'','placeholder="例如 欣興" autocomplete="off" maxlength="40"')+'</div><div id="stock-lookup" aria-live="polite"><p class="hint">輸入代號或名稱，可自動配對上市、上櫃股票與 ETF。</p></div>';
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
 const stock=e.target.closest('[data-stock-pick]');if(stock?.dataset.stockPick){selectStockMatch(stock.dataset.stockPick);return;}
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
 if(['code','stockname'].includes(e.target.id)&&!e.isComposing){stockLookup(e.target.id);return;}
 if(['qty','price','code','fee','tax-actual','date','fee-rate','fee-min'].includes(e.target.id)){previewBrokerFee();previewSaleTax();}
});
$('fields').addEventListener('compositionend',e=>{if(['code','stockname'].includes(e.target.id))stockLookup(e.target.id);});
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
   r.code=stockCodeKey($('code').value);r.name=$('stockname').value.trim();
   if((!old||edit.lookupTouched)&&stockLookupConflict(r.code,r.name))throw Error('股票名稱與代號不一致，請確認或選取正確股票。');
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
