'use strict';
(function(root){
const DAY=86400000, date=s=>new Date(s+'T00:00:00Z'), iso=d=>d.toISOString().slice(0,10), plus=(s,n)=>iso(new Date(+date(s)+n*DAY)), week=s=>plus(s,-((date(s).getUTCDay()+6)%7));
const holidays={ '2027-01-01':'元旦','2027-02-04':'小年夜','2027-02-05':'除夕','2027-02-06':'春節','2027-02-07':'春節','2027-02-08':'春節','2027-02-09':'春節補假','2027-02-10':'春節補假','2027-02-28':'和平紀念日','2027-03-01':'和平紀念日補假','2027-04-04':'兒童節','2027-04-05':'清明節','2027-04-06':'兒童節補假','2027-04-30':'勞動節補假','2027-05-01':'勞動節','2027-06-09':'端午節','2027-09-15':'中秋節','2027-09-28':'教師節','2027-10-10':'國慶日','2027-10-11':'國慶日補假','2027-10-25':'臺灣光復暨金門古寧頭大捷紀念日','2027-12-24':'行憲紀念日補假','2027-12-25':'行憲紀念日','2027-12-31':'2028元旦補假'};
const holiday=(s,db)=>Object.hasOwn(db.holidays,s)?db.holidays[s]:holidays[s]||'';
function auto(s,db){const d=date(s).getUTCDay(), h=holiday(s,db);if(h||d===0||d===6)return '休假';if(!db.settings.anchor||!db.settings.first)return '未設定';const diff=Math.round((+date(week(s))-+date(week(db.settings.anchor)))/DAY/7);return ((diff%2+2)%2===0)?db.settings.first:db.settings.first==='早班'?'晚班':'早班'}
const shift=(s,db)=>db.days[s]?.shift||auto(s,db);
const monthDates=(y,m)=>Array.from({length:new Date(Date.UTC(y,m,0)).getUTCDate()},(_,i)=>iso(new Date(Date.UTC(y,m-1,i+1))));
const KEY='three-ledgers-shift-calendar-v1', schema='three-ledgers-shift/1';
const types=['早班','晚班','休假','特休','病假','事假'];
const MAX_MEMOS=30;
const empty=()=>({schema,settings:{anchor:'',first:''},days:{},memos:{},memoItems:{},holidays:{},confirmedYears:[]});
const dateOk=d=>typeof d==='string'&&/^(19\d\d|[2-9]\d{3})-\d{2}-\d{2}$/.test(d)&&Number.isFinite(+date(d))&&iso(date(d))===d;
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
function parse(x){
 if(!object(x)||!(x.schema===schema||x.version===1)||!object(x.settings)||!object(x.days)||!object(x.holidays))throw Error('請選擇「我的輪班」或「班表」的 JSON 備份。');
 const c=empty(),{anchor,first}=x.settings;
 if(!((anchor===''&&first==='')||(dateOk(anchor)&&types.slice(0,2).includes(first))))throw Error('備份的起始日期或班別無效。');
 c.settings={anchor,first};
 for(const [d,r] of Object.entries(x.days)){
  if(!dateOk(d)||!object(r)||!(r.shift===''||types.includes(r.shift)))throw Error('備份有無效的每日班別。');
  if(r.shift)c.days[d]={shift:r.shift};
 }
 if(x.schema===schema&&Object.hasOwn(x,'memos')){
  if(!object(x.memos)||Object.keys(x.memos).length>20000)throw Error('備份的備忘錄格式無效。');
  for(const [d,m] of Object.entries(x.memos)){
   if(!dateOk(d)||typeof m!=='string'||m.length>300)throw Error('備份有無效的每日備忘錄。');
   if(m.trim()){c.memos[d]=m.trim();c.memoItems[d]=[m.trim()];}
  }
 }
 if(x.schema===schema&&Object.hasOwn(x,'memoItems')){
  if(!object(x.memoItems)||Object.keys(x.memoItems).length>20000)throw Error('備份的多筆備忘格式無效。');
  for(const [d,items] of Object.entries(x.memoItems)){
   if(!dateOk(d)||!Array.isArray(items)||items.length>MAX_MEMOS||items.some(m=>typeof m!=='string'||m.length>300))throw Error('備份有無效的每日備忘項目。');
   const list=items.map(m=>m.trim()).filter(Boolean);
   if(list.length){c.memoItems[d]=list;c.memos[d]=list[0];}else{delete c.memoItems[d];delete c.memos[d];}
  }
 }
 for(const [d,h] of Object.entries(x.holidays)){
  if(!dateOk(d)||typeof h!=='string'||h.length>100)throw Error('備份有無效的自訂假日。');
  c.holidays[d]=h;
 }
 if(Array.isArray(x.confirmedYears))c.confirmedYears=[...new Set(x.confirmedYears.filter(y=>Number.isInteger(y)&&y>=1900&&y<=9999))];
 return c;
}
const move=(m,n)=>{
 if(!dateOk(m+'-01'))return m;
 const d=date(m+'-01');d.setUTCMonth(d.getUTCMonth()+n);
 return d.getUTCFullYear()>=1900&&d.getUTCFullYear()<=9999?iso(d).slice(0,7):m;
};
const memosFor=(db,d)=>Array.isArray(db.memoItems?.[d])?db.memoItems[d]:db.memos?.[d]?[db.memos[d]]:[];
function withMemos(db,d,items){
 if(!dateOk(d)||!Array.isArray(items)||items.length>MAX_MEMOS||items.some(m=>typeof m!=='string'||m.length>300))throw Error('每則備忘最多 300 字，每日最多 '+MAX_MEMOS+' 則。');
 const list=items.map(m=>m.trim()).filter(Boolean),memos={...db.memos},memoItems={...db.memoItems};
 if(list.length){memos[d]=list[0];memoItems[d]=list;}else{delete memos[d];delete memoItems[d];}
 return {...db,memos,memoItems};
}
root.ShiftCalendar={KEY,types,empty,dateOk,parse,move,date,holiday,shift,monthDates,memosFor,withMemos,MAX_MEMOS};
})(typeof module==='object'?module.exports:globalThis);
