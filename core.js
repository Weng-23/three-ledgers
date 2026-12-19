'use strict';
(function(root){
const kinds={personal:{in:['薪資','獎金','退款','其他收入'],out:['餐飲','交通','日用品','居住','繳費','醫療','休閒','其他支出']},stall:{in:['銷售','其他收入'],out:['食材','包材','員工薪資','水電瓦斯','其他營業支出']}};
const trades={buy:'買進',sell:'賣出',div:'現金股息',quote:'手動市價'};
const empty=()=>({schema:'three-ledgers/1',personal:[],stall:[],stocks:[]});
const dateOk=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
const MAX=1000000000000;
const int=(n,min=0,max=MAX)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
function money(s){s=String(s).trim();if(!/^\d{1,11}(\.\d{1,2})?$/.test(s))throw Error('請輸入最多兩位小數的金額。');const [n,p='']=s.split('.'); const v=Number(n)*100+Number(p.padEnd(2,'0'));if(!int(v))throw Error('金額超出可輸入範圍。');return v}
const req=(v,msg)=>{if(!v)throw Error(msg)};
const str=(s,max,minimum=0)=>typeof s==='string'&&s.length>=minimum&&s.length<=max;
const cmp=(a,b)=>a.date.localeCompare(b.date)||a.seq-b.seq;
function portfolio(xs,month=''){
 const map=new Map(); let realized=0,dividend=0,monthRealized=0,monthDividend=0;
 for(const t of [...xs].sort(cmp)){
  let p=map.get(t.code);
  if(!p){p={code:t.code,name:t.name,shares:0,cost:0,realized:0,dividend:0,price:null,quoteDate:null};map.set(t.code,p)}
  if(t.name)p.name=t.name;
  if(t.type==='buy'){p.shares+=t.qty;p.cost+=t.qty*t.price+t.fee;req(Number.isSafeInteger(p.cost),'持股金額太大。')}
  if(t.type==='sell'){
   req(p.shares>=t.qty,t.code+' '+t.date+' 的賣出股數超過當天持有股數；請先補入較早的買進。');
   const allocated=Number((BigInt(p.cost)*BigInt(t.qty)+BigInt(Math.floor(p.shares/2)))/BigInt(p.shares));
   const gain=t.qty*t.price-t.fee-allocated;
   p.shares-=t.qty;p.cost-=allocated;p.realized+=gain;realized+=gain;
   if(t.date.slice(0,7)===month)monthRealized+=gain;
  }
  if(t.type==='div'){p.dividend+=t.amount;dividend+=t.amount;if(t.date.slice(0,7)===month)monthDividend+=t.amount;}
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
 if(key!=='stocks'){
  req(Object.hasOwn(kinds[key],r.type)&&kinds[key][r.type].includes(r.cat)&&int(r.amount,1),'帳目類別或金額不正確。');
  return {...v,type:r.type,cat:r.cat,amount:r.amount};
 }
 req(Object.hasOwn(trades,r.type)&&str(r.name,40)&&typeof r.code==='string'&&/^[0-9A-Z]{2,12}$/.test(r.code),'股票代號、名稱或類型不正確。');
 const s={...v,type:r.type,code:r.code,name:r.name};
 if(r.type==='div'){req(int(r.amount,1),'股息金額須大於零。');return {...s,amount:r.amount};}
 req(int(r.price,1,1e8),'每股價格須大於零且在範圍內。');
 if(r.type==='quote')return {...s,price:r.price};
 req(int(r.qty,1,1e7)&&int(r.fee)&&r.qty*r.price<=MAX&&!(r.type==='sell'&&r.fee>r.qty*r.price),'股數、價格或費稅有誤。');
 return {...s,price:r.price,qty:r.qty,fee:r.fee};
}
function validate(db){
 req(db&&db.schema==='three-ledgers/1','不是三本帳的備份。');
 const out=empty(); const ids=new Set(), seqs=new Set();
 for(const k of ['personal','stall','stocks']){
  req(Array.isArray(db[k])&&db[k].length<=15000,'備份資料欄位或筆數不正確。');
  out[k]=db[k].map(r=>{const s=cleanRecord(r,k);req(!ids.has(s.id)&&!seqs.has(s.seq),'備份有重複記錄。');ids.add(s.id);seqs.add(s.seq);return s});
 }
 portfolio(out.stocks);
 return out;
}
function cash(xs,month){
 const rows=xs.filter(x=>x.date.slice(0,7)===month).sort((a,b)=>cmp(b,a));
 let income=0,out=0;const categories=new Map(),days=new Set();
 for(const x of rows){if(x.type==='in'){income+=x.amount;if(x.cat==='銷售')days.add(x.date);}else{out+=x.amount;categories.set(x.cat,(categories.get(x.cat)||0)+x.amount)}}
 return {income,out,net:income-out,rows,days:days.size,categories:[...categories.entries()].sort((a,b)=>b[1]-a[1])};
}
root.BookCore={kinds,trades,empty,validate,portfolio,cash,money,dateOk,cmp};
})(typeof module==='object'?module.exports:globalThis);
