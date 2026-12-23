import csv, json, io, os, re, sys, urllib.request, datetime, concurrent.futures
from decimal import Decimal, InvalidOperation
from pathlib import Path
FEEDS={
    "twse":("https://www.twse.com.tw/exchangeReport/STOCK_DAY_ALL?response=open_data","日期","證券代號","收盤價"),
    "tpex":("https://www.tpex.org.tw/web/stock/aftertrading/otc_quotes_no1430/stk_wn1430_result.php?l=zh-tw&o=data&se=EW","資料日期","代號","收盤"),
}
today=(datetime.datetime.now(datetime.timezone.utc)+datetime.timedelta(hours=8)).date()
def parse(key, text):
    _,dkey,ckey,pkey=FEEDS[key]
    rows=csv.DictReader(io.StringIO(text.lstrip("\ufeff")))
    if not {dkey,ckey,pkey}.issubset(rows.fieldnames or []):raise ValueError("unexpected official columns")
    dates=set(); prices={}
    for r in rows:
        code=(r.get(ckey) or "").strip()
        if not re.fullmatch(r"[0-9A-Z]{4,12}",code):continue
        raw=(r.get(dkey) or "").strip()
        if not re.fullmatch(r"[0-9]{7,8}",raw):continue
        day=datetime.date(int(raw[:-4])+(1911 if len(raw)==7 else 0),int(raw[-4:-2]),int(raw[-2:]))
        dates.add(day)
        try:p=Decimal((r.get(pkey) or "").strip().replace(",",""))*100
        except InvalidOperation:continue
        if p.is_finite() and p>0 and p==p.to_integral_value() and p<=100000000:prices[code]=int(p)
    if len(dates)!=1 or len(prices)<300:raise ValueError("incomplete or mixed-date official data")
    day=dates.pop()
    if day>today:raise ValueError("future date")
    return {"date":day.isoformat(),"prices":prices}
def fetch(key):
    url=FEEDS[key][0]
    req=urllib.request.Request(url,headers={"User-Agent":"ThreeLedgers public closing-price updater/1.0","Accept":"text/csv"})
    with urllib.request.urlopen(req,timeout=30) as response:raw=response.read(3000000)
    return parse(key,raw.decode("utf-8-sig"))
def main():
    previous=Path(sys.argv[1]); output=Path(sys.argv[2])
    data=json.loads(previous.read_text()) if previous.exists() else {}
    good=0
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as ex:
        pending={ex.submit(fetch,k):k for k in FEEDS}
        for f in concurrent.futures.as_completed(pending):
            k=pending[f]
            try:
                result=f.result()
                if result["date"]>=data.get(k,{}).get("date",""):data[k]=result
                print(k,result["date"],len(result["prices"]));good+=1
            except Exception as e:print(k,"unavailable:",str(e))
    if not good:raise SystemExit("No validated official market response; preserving prior snapshot.")
    output.write_text(json.dumps(data,sort_keys=True,separators=(",",":"))+"\n")
if __name__=="__main__":main()
