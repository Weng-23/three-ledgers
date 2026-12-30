'use strict';
(function(root){
const stallShifts=Object.freeze({early:'早班',late:'晚班'});
const secondarySalary='第二人薪資';
const secondaryName=db=>db.secondaryIncomeName||'第二人';
const cashCategory=(db,cat)=>cat===secondarySalary?secondaryName(db)+'薪資':cat;
const kinds={personal:{in:['薪資',secondarySalary,'獎金','退款','其他收入'],out:['餐飲','交通','日用品','居住','繳費','醫療','休閒','國外旅遊','其他支出']},stall:{in:['銷售','其他收入'],out:['食材','包材','員工薪資','水電瓦斯','其他營業支出']}};
const trades={buy:'買進',open:'期初持股',sell:'賣出',div:'現金股息',quote:'手動市價'};
const currencies={KRW:'韓元',JPY:'日圓',USD:'美元',EUR:'歐元',HKD:'港幣',THB:'泰銖',SGD:'新加坡幣',CNY:'人民幣',MYR:'馬來西亞令吉',VND:'越南盾',PHP:'菲律賓披索',IDR:'印尼盾',AUD:'澳幣',CAD:'加幣',GBP:'英鎊',NZD:'紐幣',CHF:'瑞士法郎',SEK:'瑞典克朗',MOP:'澳門幣',TWD:'新台幣'};
const zeroDecimals=new Set(['KRW','JPY','VND']);
const fundingTypes={put:'投入本金',take:'退回本金'};
const empty=()=>({schema:'three-ledgers/3',personal:[],stall:[],stallDaily:[],stocks:[],jointStocks:[],funding:[],closings:[],payments:[],bills:[],billChecks:[]});
const dateOk=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
const MAX=1000000000000;
const monthOk=s=>typeof s==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(s);
const int=(n,min=0,max=MAX)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
function money(s){s=String(s).trim();if(!/^\d{1,11}(\.\d{1,2})?$/.test(s))throw Error('請輸入最多兩位小數的金額。');const [n,p='']=s.split('.'); const v=Number(n)*100+Number(p.padEnd(2,'0'));if(!int(v))throw Error('金額超出可輸入範圍。');return v}
const req=(v,msg)=>{if(!v)throw Error(msg)};
function moneySum(input){
 const s=String(input).trim().replace(/[０-９]/g,c=>String(c.charCodeAt(0)-0xff10)).replace(/[＋]/g,'+').replace(/[－−]/g,'-').replace(/[．]/g,'.').replace(/[，]/g,',');
 req(s.length<=160,'算式太長，請拆成較短的算式。');
 const term='(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)(?:\\.[0-9]{1,2})?';
 req(new RegExp('^'+term+'(?:\\s*[+-]\\s*'+term+')*$').test(s),'請輸入金額，或用 ＋、－ 連接金額，例如 120＋80－30。');
 const parts=s.split(/([+-])/);
 let cents=BigInt(money(parts[0].replace(/,/g,'')));
 for(let i=1;i<parts.length;i+=2){
  const n=BigInt(money(parts[i+1].replace(/,/g,'')));
  cents+=parts[i]==='+'?n:-n;
 }
 req(cents>0n,'算出的金額須大於 0。');
 req(cents<=BigInt(MAX),'金額超出可輸入範圍。');
 return Number(cents);
}

// Rates: Securities Transaction Tax Act arts. 2 and 2-2; whole-dollar estimate
// follows broker guidance (truncate, minimum NT$1 for a taxable sale).
const taxRates={stock:30,etf:10,day:15}; // basis points
const knownTaxEtfs=new Set(['0050','0056','00878','00919']);
function saleTax(qty,price,date,kind){
 req(int(qty,1,1e7)&&int(price,1,1e8)&&qty*price<=MAX,'請填有效的成交股數和每股成交價。');
 req(Object.hasOwn(taxRates,kind),'請選證交稅類型，或填對帳單上的稅額。');
 if(kind==='day')req(dateOk(date)&&date>='2017-04-28'&&date<='2027-12-31','這個日期不在已確認的現股當沖優惠期間，請填實際稅額。');
 const dollars=Number(BigInt(qty)*BigInt(price)*BigInt(taxRates[kind])/1000000n);
 return Math.max(1,dollars)*100;
}
const knownTaxKind=code=>knownTaxEtfs.has(code)?'etf':'';
function brokerRate(rate){
 req(typeof rate==='string'&&/^\d{1,2}(\.\d{1,6})?$/.test(rate),'手續費率請用百分比數字，最多六位小數。');
 const [a,b='']=rate.split('.'),value=BigInt(a+b.padEnd(6,'0'));
 req(value<=10000000n,'手續費率不可超過 10%。');
 return value;
}
function brokerFee(qty,price,rate,minimum){
 req(int(qty,1,1e7)&&int(price,1,1e8)&&qty*price<=MAX,'請填有效的成交股數和每股成交價。');
 req(int(minimum),'最低手續費有誤。');
 const gross=BigInt(qty)*BigInt(price);
 const whole=Number(gross*brokerRate(rate)/10000000000n)*100;
 return Math.max(minimum,whole);
}


function rateValue(x){
 req(typeof x==='string'&&/^\d{1,7}(\.\d{1,8})?$/.test(x),'匯率須大於零，最多八位小數。');
 const [a,b='']=x.split('.'),r=BigInt(a+b.padEnd(8,'0'));
 req(r>0n&&r<=100000000000000n,'匯率大於零且不可超出範圍。');
 return r;
}
function convertFx(f){
 req(f&&Object.hasOwn(currencies,f.currency)&&int(f.foreign,1),'請選幣別並輸入大於零的原幣金額。');
 req(!zeroDecimals.has(f.currency)||f.foreign%100===0,'此幣別請輸入整數金額。');
 req(str(f.trip,36),'旅遊名稱最多 36 個字。');
 const rate=f.currency==='TWD'?100000000n:f.rate===null?null:rateValue(f.rate);
 const actual=f.actual===null?null:f.actual;
 req(actual===null||int(actual,1),'實際扣款須大於零。');
 req(rate!==null||actual!==null,'請填匯率，或填實際扣款的台幣金額。');
 const estimated=rate===null?null:Number((BigInt(f.foreign)*rate+50000000n)/100000000n);
 const amount=actual??estimated;
 req(int(amount,1)&&(estimated===null||int(estimated)),'折合台幣金額太小或超出範圍。');
 return {amount,estimated,actual,rate:f.currency==='TWD'?'1':f.rate};
}

const str=(s,max,minimum=0)=>typeof s==='string'&&s.length>=minimum&&s.length<=max;
const cmp=(a,b)=>a.date.localeCompare(b.date)||a.seq-b.seq;
function portfolio(xs,month='',monthly=null){
 const map=new Map(); let realized=0,dividend=0,monthRealized=0,monthDividend=0;
 for(const t of [...xs].sort(cmp)){
  let p=map.get(t.code);
  if(!p){p={code:t.code,name:t.name,shares:0,cost:0,realized:0,dividend:0,price:null,quoteDate:null};map.set(t.code,p)}
  if(t.name)p.name=t.name;
  if(t.type==='buy'||t.type==='open'){p.shares+=t.qty;p.cost+=t.type==='open'?t.amount:t.qty*t.price+t.fee;req(Number.isSafeInteger(p.cost),'持股金額太大。')}
  if(t.type==='sell'){
   req(p.shares>=t.qty,t.code+' '+t.date+' 的賣出股數超過當天持有股數；請先補入較早的買進。');
   const allocated=Number((BigInt(p.cost)*BigInt(t.qty)+BigInt(Math.floor(p.shares/2)))/BigInt(p.shares));
   const gain=t.qty*t.price-t.fee-allocated;
   p.shares-=t.qty;p.cost-=allocated;p.realized+=gain;realized+=gain;
   if(t.date.slice(0,7)===month)monthRealized+=gain;
   const bucket=monthly?.get(t.date.slice(0,7));if(bucket)bucket.realized+=gain;
  }
  if(t.type==='div'){p.dividend+=t.amount;dividend+=t.amount;if(t.date.slice(0,7)===month)monthDividend+=t.amount;const bucket=monthly?.get(t.date.slice(0,7));if(bucket)bucket.dividend+=t.amount;}
  if(t.type==='quote'){p.price=t.price;p.quoteDate=t.date;}
 }
 const holdings=[...map.values()].filter(p=>p.shares>0);
 let assets=0,unrealized=0,missing=0;for(const p of holdings){if(p.price===null){missing++;continue}p.value=p.price*p.shares;req(Number.isSafeInteger(p.value),'持股市值太大。');assets+=p.value;unrealized+=p.value-p.cost;}
 for(const n of [assets,unrealized,realized,dividend,monthRealized,monthDividend])req(Number.isSafeInteger(n),'總額超出範圍。');
 return {holdings,assets,unrealized,missing,realized,dividend,monthRealized,monthDividend};
}
function cleanRecord(r,key){
 req(r&&str(r.id,80,1)&&dateOk(r.date)&&int(r.seq,1,1e8)&&str(r.note,240),'日期、流水號或備註格式不正確。');
 const v={id:r.id,seq:r.seq,date:r.date,note:r.note};
 if(key==='stallDaily'){
  req(str(r.title,60,1)&&r.title===r.title.trim()&&int(r.amount,1),'請填日常支出名稱及大於零的金額。');
  return {...v,title:r.title,amount:r.amount};
 }
 if(key==='funding'){
  req(Object.hasOwn(fundingTypes,r.type)&&str(r.partner,28,1)&&r.partner===r.partner.trim()&&int(r.amount,1),'請填合資人及大於零的本金金額。');
  return {...v,type:r.type,partner:r.partner,amount:r.amount};
 }
 if(key==='personal'||key==='stall'){
  req(Object.hasOwn(kinds[key],r.type)&&kinds[key][r.type].includes(r.cat)&&int(r.amount,1),'帳目類別或金額不正確。');
  const clean={...v,type:r.type,cat:r.cat,amount:r.amount};
  if(Object.hasOwn(r,'shift')){
   req(key==='stall'&&r.type==='in'&&Object.hasOwn(stallShifts,r.shift),'只能為攤販營業收入選擇早班或晚班。');
   clean.shift=r.shift;
  }
  if(Object.hasOwn(r,'travel')){
   req(key==='personal'&&r.type==='out'&&r.cat==='國外旅遊','旅遊支出只能放在個人帳。');
   const t=r.travel,a=convertFx(t);req(a.amount===r.amount,'旅遊金額和台幣入帳不符。');
   clean.travel={currency:t.currency,foreign:t.foreign,rate:a.rate,actual:a.actual,trip:t.trip.trim()};
  }else req(r.cat!=='國外旅遊','國外旅遊紀錄缺少幣別和原幣金額。');
  return clean;
 }
 req(Object.hasOwn(trades,r.type)&&str(r.name,40)&&typeof r.code==='string'&&/^[0-9A-Z]{2,12}$/.test(r.code),'股票代號、名稱或類型不正確。');
 const s={...v,type:r.type,code:r.code,name:r.name};
 if(r.type==='open'){req(int(r.qty,1,1e7)&&int(r.amount,1),'期初股數或總成本有誤。');return {...s,qty:r.qty,amount:r.amount};}
 if(r.type==='div'){req(int(r.amount,1),'股息金額須大於零。');return {...s,amount:r.amount};}
 req(int(r.price,1,1e8),'每股價格須大於零且在範圍內。');
 if(r.type==='quote')return {...s,price:r.price};
 req(int(r.qty,1,1e7)&&int(r.fee)&&r.qty*r.price<=MAX&&!(r.type==='sell'&&r.fee>r.qty*r.price),'股數、價格或費稅有誤。');
 const trade={...s,price:r.price,qty:r.qty,fee:r.fee};
 if(Object.hasOwn(r,'tax')){
  req(r.type==='sell'&&int(r.tax,0,r.fee),'證交稅不得大於費稅合計。');
  trade.tax=r.tax;
 }
 return trade;
}
function validate(db){
 req(db&&['three-ledgers/1','three-ledgers/2','three-ledgers/3'].includes(db.schema),'不是三本帳的備份。');
 const out=empty(); const ids=new Set(), seqs=new Set();
 if(db.secondaryIncomeName!==undefined){
  req(str(db.secondaryIncomeName,12)&&db.secondaryIncomeName===db.secondaryIncomeName.trim()&&!/[\x00-\x1f\x7f]/.test(db.secondaryIncomeName),'第二人名稱格式不正確。');
  if(db.secondaryIncomeName)out.secondaryIncomeName=db.secondaryIncomeName;
 }
 for(const k of ['personal','stall','stallDaily','stocks','jointStocks','funding']){
  if(k==='stallDaily'&&db[k]===undefined)continue;
  if(db.schema==='three-ledgers/1'&&(k==='jointStocks'||k==='funding'))continue;
  req(Array.isArray(db[k])&&db[k].length<=15000,'備份資料欄位或筆數不正確。');
  out[k]=db[k].map(r=>{const s=cleanRecord(r,k);req(!ids.has(s.id)&&!seqs.has(s.seq),'備份有重複記錄。');ids.add(s.id);seqs.add(s.seq);return s});
 }
 portfolio(out.stocks);
 portfolio(out.jointStocks);
 capital(out.funding);
 if(db.schema==='three-ledgers/3')validateSettlements(db,out,ids,seqs);
 validateBills(db,out);
 return out;
}
function billActive(b,month){return b.start<=month&&(b.repeat?(!b.end||month<b.end):b.start===month);}
// A trailing dot marks a recurring fixed amount; no dot means a monthly amount.
const billFixed=name=>/[•●‧·・]\s*$/.test(name);
const billNameKey=name=>name.trim().replace(/\s*[•●‧·・]\s*$/,'').trim();
const billAmountAt=(b,month)=>{
 const override=b.monthlyAmounts?.find(x=>x.month===month);
 if(override)return override.amount;
 const rule=b.amountRules?.filter(x=>x.month<=month).at(-1);
 return rule?rule.amount:b.amount;
};
function cleanBillAmounts(b,checks){
 // v192 shared one amount across every month. Preserve that existing view through
 // December 2026 (release month), plus any already checked later month.
 const cutoff='2027-01',legacy=b.amountRules===undefined&&b.monthlyAmounts===undefined;
 let rules=b.amountRules,monthly=b.monthlyAmounts;
 if(legacy){
  const start=b.start,carry=b.amount;
  rules=[{month:start,amount:carry}];monthly=[];
  if(b.repeat&&!billFixed(b.name)){
   const switchAt=start<cutoff?cutoff:start;
   if(switchAt===start){rules=[{month:start,amount:0}];monthly.push({month:start,amount:carry});}
   else rules.push({month:switchAt,amount:0});
   for(const c of checks)if(c&&c.id===b.id&&monthOk(c.month)&&c.month>=switchAt&&billActive(b,c.month)&&!monthly.some(x=>x.month===c.month))monthly.push({month:c.month,amount:carry});
  }
 }
 const validateList=(arr,kind)=>{
  req(Array.isArray(arr)&&arr.length<=25000,'帳單分月金額格式不正確。');
  const seen=new Set();
  return arr.map(x=>{
   req(x&&monthOk(x.month)&&x.month>=b.start&&!seen.has(x.month)&&(x.amount===null||int(x.amount)),kind+'格式不正確。');
   seen.add(x.month);return {month:x.month,amount:x.amount};
  }).sort((a,b)=>a.month.localeCompare(b.month));
 };
 rules=validateList(rules,'固定金額設定');monthly=validateList(monthly,'單月金額');
 req(rules.length>0&&rules[0].month===b.start,'帳單缺少起始金額設定。');
 return {amountRules:rules,monthlyAmounts:monthly};
}
// For a fixed bill, change the default from the selected month onward. Preserve
// earlier dates and later months which already have a check or explicit amount.
// For a variable bill, a single month's edit must never carry to a later month.
function editBillAmount(old,entry,month,amount,checks,currentMonth=month){
 const fixed=entry.repeat&&billFixed(entry.name),modeChanged=!!old&&billFixed(old.name)!==billFixed(entry.name);
 const rules=old?.amountRules??[{month:entry.start,amount:fixed?amount:0}];
 const monthly=new Map((old?.monthlyAmounts??[]).map(x=>[x.month,x.amount]));
 const effective=month<currentMonth?currentMonth:month;
 // Past month edits are local. A change in the dot marker changes the default
 // from the current/future month, never from a closed past month.
 const changeDefault=entry.repeat&&(modeChanged||(fixed&&month>=currentMonth));
 if(old&&changeDefault)for(const c of checks)if(c.id===old.id&&c.month>=effective&&c.month!==month&&billActive(old,c.month)&&!monthly.has(c.month))monthly.set(c.month,billAmountAt(old,c.month));
 monthly.set(month,amount);
 let next=rules;
 if(changeDefault){
  const defaultAmount=fixed?amount:0;
  next=[...rules.filter(x=>x.month<effective),{month:effective,amount:defaultAmount},...(modeChanged?[]:rules.filter(x=>x.month>effective))];
 }
 return {...entry,amountRules:next,monthlyAmounts:[...monthly].map(([month,amount])=>({month,amount}))};
}
function validateBills(db,out){
 const bills=db.bills===undefined?[]:db.bills,checks=db.billChecks===undefined?[]:db.billChecks;
 req(Array.isArray(bills)&&bills.length<=2000&&Array.isArray(checks)&&checks.length<=25000,'帳單清單格式或筆數不正確。');
 const byId=new Map(),seen=new Set(),links=new Set(),cash=new Map(out.personal.map(r=>[r.id,r]));
 for(const b of bills){
  req(b&&str(b.id,80,1)&&!byId.has(b.id)&&str(b.name,60,1)&&b.name.trim()&&monthOk(b.start)&&typeof b.repeat==='boolean'&&
   (b.end===null||(b.repeat&&monthOk(b.end)&&b.end>=b.start))&&(b.amount===null||int(b.amount,1))&&typeof b.track==='boolean','帳單名稱、月份或金額不正確。');
  const skips=b.skips===undefined?[]:b.skips;
  req(Array.isArray(skips)&&skips.length<=1500&&skips.every(m=>monthOk(m))&&new Set(skips).size===skips.length,'帳單略過月份不正確。');
  const item={id:b.id,name:b.name.trim(),start:b.start,repeat:b.repeat,end:b.end,amount:b.amount,track:b.track,...(skips.length?{skips:[...skips]}:{}),...cleanBillAmounts(b,checks)};
  byId.set(item.id,item);out.bills.push(item);
 }
 for(const c of checks){
  req(c&&str(c.id,80,1)&&byId.has(c.id)&&monthOk(c.month)&&(c.entry===null||str(c.entry,80,1)),'帳單完成記號不正確。');
  if(!billActive(byId.get(c.id),c.month))continue;
  const k=JSON.stringify([c.id,c.month]);req(!seen.has(k),'帳單完成記號重複。');
  if(c.entry){
   const r=cash.get(c.entry);
   if(!r||r.type!=='out'||r.date.slice(0,7)!==c.month)continue;
   req(!links.has(c.entry),'同一筆支出不能重複連結。');links.add(c.entry);
  }
  seen.add(k);out.billChecks.push({id:c.id,month:c.month,entry:c.entry});
 }
}
function billsFor(db,month){
 const checks=new Map(db.billChecks.filter(c=>c.month===month).map(c=>[c.id,c]));
 const cash=new Map(db.personal.map(r=>[r.id,r]));
 return db.bills.filter(b=>billActive(b,month)).map(b=>{
  const check=checks.get(b.id),entry=check?.entry?cash.get(check.entry):null;
  return {...b,amount:billAmountAt(b,month),complete:!!check,entry:entry?.id??null,actual:entry?.amount??null};
 });
}
// Include only checked bills with a positive amount. A linked cash record is already in personal.
function billAccounting(db,month){
 const all=billsFor(db,month),visible=all.filter(b=>!b.skips?.includes(month)),used=new Set(all.filter(b=>b.entry).map(b=>b.entry));
 const matches=new Map(),additional=[];
 const expenses=db.personal.filter(r=>r.type==='out'&&r.date.slice(0,7)===month);
 for(const b of visible){
  if(!b.complete||b.entry||!b.amount)continue;
  // Match an explicitly entered identical expense once, rather than double counting it.
  const same=expenses.find(r=>!used.has(r.id)&&billNameKey(r.note)===billNameKey(b.name)&&r.amount===b.amount);
  if(same){used.add(same.id);matches.set(b.id,same.id);continue;}
  additional.push({id:b.id,name:b.name,amount:b.amount,month});
 }
 const amount=additional.reduce((n,b)=>n+b.amount,0);
 return {additional,amount,matches,checkedTotal:visible.filter(b=>b.complete&&(b.actual??b.amount)!==null).reduce((n,b)=>n+(b.actual??b.amount),0)};
}
function personalCash(db,period){
 const base=cash(db.personal,period);
 const months=period.length===4?Array.from({length:12},(_,i)=>period+'-'+String(i+1).padStart(2,'0')):[period];
 const bills=months.flatMap(m=>billAccounting(db,m).additional);
 const billOut=bills.reduce((n,b)=>n+b.amount,0),categories=new Map(base.categories);
 if(billOut)categories.set('帳單清單（勾選）',billOut);
 return {...base,billOut,billRows:bills,out:base.out+billOut,net:base.net-billOut,categories:[...categories.entries()].sort((a,b)=>b[1]-a[1])};
}
function billImport(raw){
 const lines=String(raw).trim().split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 req(lines.length>0&&lines.length<=100,'請貼上 1 至 100 筆帳單。');
 return lines.map((line,i)=>{
  const [name,amount='',kind='',...more]=line.split(/[|｜]/).map(x=>x.trim());
  req(str(name,60,1)&&!more.length&&(kind===''||kind==='只追蹤'),'第 '+(i+1)+' 行請用「名稱｜金額｜只追蹤」格式，後兩欄可留空。');
  const cents=amount?money(amount):null;
  req(cents===null||cents>0,'第 '+(i+1)+' 行金額須大於零或留空。');
  return {name,amount:cents,track:kind==='只追蹤'};
 });
}
function cash(xs,month){
 const rows=xs.filter(x=>x.date.slice(0,month.length)===month).sort((a,b)=>cmp(b,a));
 let income=0,secondaryIncome=0,out=0;const shiftIncome={early:0,late:0,unassigned:0};const categories=new Map(),days=new Set();
 for(const x of rows){if(x.type==='in'){income+=x.amount;shiftIncome[Object.hasOwn(stallShifts,x.shift)?x.shift:'unassigned']+=x.amount;if(x.cat===secondarySalary)secondaryIncome+=x.amount;if(x.cat==='銷售')days.add(x.date);}else{out+=x.amount;categories.set(x.cat,(categories.get(x.cat)||0)+x.amount)}}
 return {income,secondaryIncome,shiftIncome,out,net:income-out,rows,days:days.size,categories:[...categories.entries()].sort((a,b)=>b[1]-a[1])};
}
// Display grouping only: keep each entry and its original id.
function stallDailyMonth(xs,month){
 const rows=xs.filter(r=>r.date.slice(0,7)===month).sort((a,b)=>cmp(b,a));
 return {rows,total:rows.reduce((n,r)=>n+r.amount,0)};
}
function cashDays(rows){
 const byDate=new Map();
 for(const r of rows){
  if(!byDate.has(r.date))byDate.set(r.date,{date:r.date,income:0,out:0,net:0,rows:[]});
  const g=byDate.get(r.date);
  g.rows.push(r);
  if(r.type==='in')g.income+=r.amount;
  else g.out+=r.amount;
  g.net=g.income-g.out;
 }
 return [...byDate.values()].sort((a,b)=>b.date.localeCompare(a.date));
}
function annual(db,year){
 req(typeof year==='string'&&/^[0-9]{4}$/.test(year),'請選擇有效的年度。');
 const months=Array.from({length:12},(_,i)=>year+'-'+String(i+1).padStart(2,'0'));
 const books=['stocks','jointStocks'].map(key=>{
  const monthly=new Map(months.map(m=>[m,{realized:0,dividend:0}]));
  // Compute sale cost using all earlier transactions, including preceding years.
  portfolio(db[key].filter(t=>t.date.slice(0,4)<=year),'',monthly);
  let realized=0,dividend=0;
  for(const b of monthly.values()){realized+=b.realized;dividend+=b.dividend;}
  req(Number.isSafeInteger(realized)&&Number.isSafeInteger(dividend),'年度投資金額超出範圍。');
  return {realized,dividend,monthly};
 });
 const personal=personalCash(db,year),stall=cash(db.stall,year),travel=personal.rows.filter(r=>r.travel).reduce((a,r)=>a+r.amount,0);
 let put=0,take=0;for(const r of db.funding){if(r.date.slice(0,4)!==year)continue;if(r.type==='put')put+=r.amount;else take+=r.amount;}
 const closed=db.closings.filter(x=>x.month.slice(0,4)===year).length;
 return {personal,stall,travel,stocks:books[0],jointStocks:books[1],put,take,closed,months:months.map(month=>({
  month,personal:personalCash(db,month),stall:cash(stall.rows,month),stocks:books[0].monthly.get(month),jointStocks:books[1].monthly.get(month)
 }))};
}
function capital(xs,asOfMonth=''){
 const map=new Map();
 for(const r of [...xs].sort(cmp)){
  if(asOfMonth&&r.date.slice(0,7)>asOfMonth)break;
  const a=map.get(r.partner)||{partner:r.partner,put:0,take:0,net:0};
  if(r.type==='put')a.put+=r.amount;else a.take+=r.amount;
  a.net=a.put-a.take;req(a.net>=0,r.partner+' 的退回本金超過 '+r.date+' 當時投入的本金。');
  req(Number.isSafeInteger(a.put)&&Number.isSafeInteger(a.take),'出資金額太大。');
  map.set(r.partner,a);
 }
 const members=[...map.values()].sort((a,b)=>a.partner.localeCompare(b.partner,'zh-Hant'));
 const total=members.reduce((n,x)=>n+x.net,0);req(Number.isSafeInteger(total),'出資金額太大。');
 return {total,members};
}
function splitAmount(total,members){
 req(Number.isSafeInteger(total),'金額超出範圍。');
 const basis=members.reduce((n,p)=>n+BigInt(p.net),0n);
 if(basis===0n)return [];
 const abs=BigInt(Math.abs(total)), sign=total<0?-1:1;
 let left=abs;
 const rows=members.map(p=>{const value=abs*BigInt(p.net),q=value/basis;left-=q;return {...p,q,rem:value%basis}});
 const byRem=[...rows].sort((a,b)=>a.rem>b.rem?-1:a.rem<b.rem?1:a.partner.localeCompare(b.partner,'zh-Hant'));
 for(let i=0;left>0n;i++,left--)byRem[i].q+=1n;
 return rows.map(({q,rem,...p})=>({...p,ratio:p.net/Number(basis),allocation:Number(q)*sign||0}));
}
function jointMonth(stocks,funding,month){
 const p=portfolio(stocks.filter(e=>e.date.slice(0,7)<=month),month);
 const cap=capital(funding,month),amount=p.monthRealized+p.monthDividend;
 return {amount,capital:cap.total,members:cap.members,split:splitAmount(amount,cap.members),monthRealized:p.monthRealized,monthDividend:p.monthDividend};
}

function validateSettlements(db,out,ids,seqs){
 req(Array.isArray(db.closings)&&db.closings.length<=2000&&Array.isArray(db.payments)&&db.payments.length<=15000,'結算備份格式不正確。');
 const keys=new Map(),basis=new Map();
 out.closings=db.closings.map(x=>{
  req(x&&monthOk(x.month)&&dateOk(x.date)&&x.date.slice(0,7)>x.month&&int(x.total,-MAX)&&!keys.has(x.month)&&Array.isArray(x.members)&&x.members.length>0&&x.members.length<=500,'結算月份、金額或人員不正確。');
  const found=new Set();
  const members=x.members.map(r=>{req(r&&str(r.partner,28,1)&&r.partner===r.partner.trim()&&!found.has(r.partner)&&int(r.expected,-MAX),'結算合資人或應分金額不正確。');found.add(r.partner);basis.set(JSON.stringify([x.month,r.partner]),r.expected);return {partner:r.partner,expected:r.expected};});
  req(members.reduce((n,r)=>n+r.expected,0)===x.total,'各人應分金額加總須等於本月結算總額。');
  keys.set(x.month,x.total);return {month:x.month,date:x.date,total:x.total,members};
 });
 const paid=new Map();
 out.payments=db.payments.map(x=>{
  req(x&&str(x.id,80,1)&&!ids.has(x.id)&&int(x.seq,1,1e8)&&!seqs.has(x.seq)&&monthOk(x.month)&&dateOk(x.date)&&x.date.slice(0,7)>=x.month&&str(x.note,240)&&str(x.partner,28,1)&&int(x.amount,1),'實分日期或紀錄格式不正確。');
  const key=JSON.stringify([x.month,x.partner]),expected=basis.get(key),sum=(paid.get(key)||0)+x.amount;
  req(expected!==undefined&&sum<=Math.abs(expected),'實分金額超過這位合資人的結算金額。');
  paid.set(key,sum);ids.add(x.id);seqs.add(x.seq);
  return {id:x.id,seq:x.seq,month:x.month,date:x.date,partner:x.partner,amount:x.amount,note:x.note};
 });
}
function settlement(db,month){
 const closing=db.closings.find(x=>x.month===month);
 if(!closing)return null;
 const payments=db.payments.filter(x=>x.month===month).sort((a,b)=>cmp(b,a)),paidBy=new Map();
 for(const x of payments)paidBy.set(x.partner,(paidBy.get(x.partner)||0)+x.amount);
 const members=closing.members.map(x=>{
  const direction=x.expected<0?-1:1,paid=paidBy.get(x.partner)||0;
  return {...x,paid:paid*direction||0,due:x.expected-paid*direction||0};
 });
 return {closing,members,payments,dueOut:members.reduce((a,x)=>a+Math.max(0,x.due),0),dueIn:members.reduce((a,x)=>a+Math.max(0,-x.due),0)};
}
function parseCsv(src){
 req(typeof src==='string'&&src.length<=1500000,'CSV 檔案太大。');
 const s=src.replace(/^﻿/,'');let rows=[],row=[],cell='',quote=false,closed=false;
 const put=()=>{row.push(cell.trim());cell='';closed=false};
 const finish=()=>{put();if(row.some(Boolean))rows.push(row);row=[];req(rows.length<=1001,'一次最多匯入 1,000 筆。');};
 for(let i=0;i<s.length;i++){
  const c=s[i];
  if(quote){if(c==='"'&&s[i+1]==='"'){cell+='"';i++;}else if(c==='"'){quote=false;closed=true;}else cell+=c;continue;}
  if(c===','){put();continue;}
  if(c==='\r'||c==='\n'){if(c==='\r'&&s[i+1]==='\n')i++;finish();continue;}
  if(c==='"'&&!cell&&!closed){quote=true;continue;}
  req(!closed&&c!=='"','CSV 引號格式不正確。');cell+=c;
 }
 req(!quote,'CSV 有未閉合的引號。');if(cell||row.length||closed)finish();return rows;
}
const openHeader=['股票代號','中文名稱','股數','總成本','期初日期','備註'];
function parseTripPocket(src,db){
 const x=JSON.parse(src);
 req(x&&x.format==='trip-pocket-expenses-v1'&&str(x.trip,36,1)&&Array.isArray(x.rows)&&x.rows.length>=1&&x.rows.length<=2500,'請選「出國小幫手」匯出的旅費檔，不是整本 JSON 備份。');
 const used=new Set(db.personal.map(r=>r.id)),seen=new Set();let skipped=0,total=0;
 const rows=[];
 for(const r of x.rows){
  req(r&&typeof r.id==='string'&&/^[a-zA-Z0-9-]{1,66}$/.test(r.id)&&!seen.has(r.id)&&dateOk(r.date)&&str(r.name,160,1)&&str(r.category,12,1),'旅費檔有重複或格式不正確的紀錄。');
  seen.add(r.id);
  const id='trip-pocket-'+r.id,travel={currency:r.currency,foreign:r.foreign,rate:r.rate,actual:null,trip:x.trip.trim()},amount=convertFx(travel).amount;
  req(amount===r.amount,'旅費換算金額不一致，未匯入。');
  if(used.has(id)){skipped++;continue}
  rows.push({id,date:r.date,note:r.category+' · '+r.name,type:'out',cat:'國外旅遊',amount,travel});total+=amount;
 }
 return {rows,skipped,total,trip:x.trip};
}

function parseOpening(src,asOf,existing){
 const [raw,...rows]=parseCsv(src);req(raw&&rows.length,'CSV 沒有可匯入的持股。');
 const header=raw.map(x=>x.replace(/\s/g,''));
 function idx(...names){return header.findIndex(x=>names.includes(x));}
 const ix={code:idx('股票代號','證券代號','代號'),name:idx('中文名稱','股票名稱','證券名稱','名稱'),qty:idx('股數','持股股數','持有股數'),cost:idx('總成本','持股成本','剩餘成本','投入成本'),date:idx('期初日期','日期'),note:idx('備註')};
 req([ix.code,ix.qty,ix.cost].every(i=>i>=0),'CSV 必須有股票代號、股數、總成本三欄。');
 const used=new Set(existing.filter(r=>['buy','sell','open'].includes(r.type)).map(x=>x.code)),seen=new Set();
 return rows.map((r,i)=>{
  const ln='CSV 第 '+(i+2)+' 筆資料：', read=k=>r[ix[k]]??'';
  req(r.length===raw.length,ln+'欄數不符。欄位內若有逗號，請用雙引號包住。');
  const code=read('code').toUpperCase(),date=read('date')||asOf,name=read('name'),note=read('note');
  req(/^[0-9A-Z]{4,12}$/.test(code),ln+'股票代號格式錯誤，請保留前導零（例如 0050）。');
  req(!used.has(code)&&!seen.has(code),ln+'「'+code+'」已在此帳有交易或在 CSV 重複，為避免重複計入，本次不匯入。');seen.add(code);
  const qty=Number(read('qty').replace(/,/g,''));let amount;
  try{ amount=money(read('cost').replace(/,/g,'')); }catch{throw Error(ln+'請填正確的總成本。');}
  req(dateOk(date)&&/^[\d,]+$/.test(read('qty'))&&int(qty,1,1e7)&&int(amount,1)&&str(name,40)&&str(note,240),ln+'請核對日期、股數、成本和欄位長度。');
  return {date,type:'open',code,name,qty,amount,note};
 });
}
const csv=rows=>'﻿'+rows.map(r=>r.map(v=>{
  let s=String(v??'');if(typeof v==='string'&&/^(?:[\t\r\n]|\s*[=+\-@])/.test(s))s="'"+s;
  return '"'+s.replace(/"/g,'""')+'"';
 }).join(',')).join('\r\n');
function csvRows(db,key,month){
 const prev=r=>r.date.slice(0,7)===month, sorted=xs=>xs.filter(prev).sort(cmp);
 const v=x=>x===undefined?'':x/100;
 if(key==='personal')
  return [['日期','類型','分類','金額（新台幣）','備註','旅遊名稱','原幣','原幣金額','輸入匯率（台幣／1 原幣）','實扣台幣'],
    ...sorted(db[key]).map(r=>[r.date,r.type==='in'?'收入':'支出',cashCategory(db,r.cat),v(r.amount),r.note,r.travel?.trip??'',r.travel?.currency??'',v(r.travel?.foreign),r.travel?.rate??'',v(r.travel?.actual??undefined)]),
    ...billAccounting(db,month).additional.map(b=>[month,'支出','帳單清單（勾選）',v(b.amount),b.name+'（清單列計，未另記支出）','','','','',''])];
 if(key==='stall')
  return [['日期','類型','分類','金額（新台幣）','備註','營收班別'],...sorted(db[key]).map(r=>[r.date,r.type==='in'?'收入':'支出',r.cat,v(r.amount),r.note,r.type==='in'?(stallShifts[r.shift]??'未分班'):''])];
 if(key==='stallDaily')return [['日期','日常支出項目','金額（新台幣）','備註'],...sorted(db[key]).map(r=>[r.date,r.title,v(r.amount),r.note])];
 if(key==='funding')return [['日期','合資人','本金異動','金額（新台幣）','備註'],...sorted(db.funding).map(r=>[r.date,r.partner,fundingTypes[r.type],v(r.amount),r.note])];
 if(key==='payments'){
  const j=settlement(db,month);
  return [['結算月份','合資人','月結應分（負數為應補）','已分（負數為已補）','未分（負數為待補）','實際日期','這筆實付或收回','備註'],
   ...(j?.members??[]).flatMap(s=>{const rr=j.payments.filter(x=>x.partner===s.partner);const base=[month,s.partner,v(s.expected),v(s.paid),v(s.due)];return rr.length?rr.map((r,i)=>[...(i===0?base:[month,s.partner,'','','']),r.date,v(r.amount*(s.expected<0?-1:1)),r.note]):[base];})];
 }
 return [['日期','類型','股票代號','中文名稱','股數','每股價格','費稅','股息或期初總成本','備註','證交稅','券商手續費'],...sorted(db[key]).map(r=>[r.date,trades[r.type],r.code,r.name,r.qty??'',v(r.price),v(r.fee),v(r.amount),r.note,v(r.tax),v(r.tax!==undefined?r.fee-r.tax:r.type==='buy'?r.fee:undefined)])];
}
root.BookCore={kinds,stallShifts,secondarySalary,secondaryName,cashCategory,trades,saleTax,knownTaxKind,brokerRate,brokerFee,fundingTypes,currencies,zeroDecimals,convertFx,empty,validate,portfolio,cash,cashDays,stallDailyMonth,annual,billsFor,billAccounting,personalCash,billImport,billFixed,billAmountAt,editBillAmount,money,moneySum,dateOk,monthOk,cmp,capital,splitAmount,jointMonth,settlement,parseTripPocket,parseOpening,openHeader,csv,csvRows};

})(typeof module==='object'?module.exports:globalThis);
