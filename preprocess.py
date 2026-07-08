# -*- coding: utf-8 -*-
"""EOL ASP 대시보드용 데이터 전처리.
원본 CSV -> public/data.json (columnar rows + meta).
ASP = Estimated Sales_Lc(T,19) / Estimated Sales_Units(R,17)  (기간·브랜드별 가중평균)

사용법:
    python preprocess.py [CSV경로] [출력경로]
    # 인자 생략 시 아래 기본값 사용
    python preprocess.py "D:\\Downloads\\새파일.csv"
"""
import csv, json, os, sys, argparse

DEFAULT_SRC = r"D:\Downloads\EOL 분석_260703.csv"
DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "public", "data.json")

parser = argparse.ArgumentParser(description="EOL ASP 대시보드 데이터 전처리")
parser.add_argument("src", nargs="?", default=DEFAULT_SRC, help="원본 CSV 경로 (기본: %(default)s)")
parser.add_argument("out", nargs="?", default=DEFAULT_OUT, help="출력 JSON 경로 (기본: public/data.json)")
args = parser.parse_args()

SRC = args.src
OUT = args.out

if not os.path.exists(SRC):
    sys.exit(f"[오류] CSV 파일을 찾을 수 없습니다: {SRC}")
print(f"입력: {SRC}")

# 0-index 컬럼
C_PROD, C_YEAR, C_HALF, C_Q, C_MONTH = 0, 1, 2, 3, 4
C_REGION, C_COUNTRY, C_BRAND, C_GRP, C_FTYPE = 5, 6, 7, 8, 9
C_MODEL, C_INTRO, C_CAP = 10, 11, 12
C_HMLCA = 15
C_UNITS, C_LC = 17, 19
C_USD = 20
C_DRY, C_WINCH = 21, 22


def f(v):
    try:
        return float(v)
    except Exception:
        return None


def fridge_bin(v):
    if v is None or v < 0:
        return "N/A"
    if v < 200:  return "200 L 미만"
    if v < 300:  return "200~299 L"
    if v < 400:  return "300~399 L"
    if v < 500:  return "400~499 L"
    if v < 600:  return "500~599 L"
    return "600 L 이상"

FRIDGE_ORDER = ["200 L 미만","200~299 L","300~399 L","400~499 L","500~599 L","600 L 이상","N/A"]


def washer_bin(v):
    if v is None or v < 0:
        return "N/A"
    if v < 8.5:  return "8 Kg 이하"
    if v < 10:   return "8.5~9.5 Kg"
    if v < 11:   return "10~10.5 Kg"
    if v < 13:   return "11~12 Kg"
    return "13 Kg 이상"

WASHER_ORDER = ["8 Kg 이하","8.5~9.5 Kg","10~10.5 Kg","11~12 Kg","13 Kg 이상","N/A"]


def width_bin(v):
    if v is None or v < 0:
        return "N/A"
    if v < 20:   return '20" 미만'
    if v < 24:   return '20~24"'
    if v < 28:   return '24~28"'
    if v < 32:   return '28~32"'
    if v < 36:   return '32~36"'
    return '36" 이상'

WIDTH_ORDER = ['20" 미만','20~24"','24~28"','28~32"','32~36"','36" 이상','N/A']


with open(SRC, encoding="utf-8-sig") as fh:
    raw = list(csv.reader(fh))

data = [r for r in raw[4:] if len(r) > 23 and r[0].strip()]

rows = []
prod_set = set()
for r in data:
    prod = r[C_PROD].strip()
    prod_set.add(prod)
    is_fridge = ("냉" in prod)
    cap = f(r[C_CAP])
    capbin = fridge_bin(cap) if is_fridge else washer_bin(cap)
    units = f(r[C_UNITS])
    lc = f(r[C_LC])
    usd = f(r[C_USD])
    if units is None or lc is None or units <= 0:
        continue
    ym = int(r[C_YEAR]) * 100 + int(r[C_MONTH])
    rows.append([
        prod,                       # 0
        ym,                         # 1  year*100+month
        r[C_BRAND].strip(),         # 2
        r[C_GRP].strip(),           # 3
        r[C_FTYPE].strip(),         # 4
        r[C_MODEL].strip(),         # 5
        r[C_INTRO].strip(),         # 6
        capbin,                     # 7
        r[C_HMLCA].strip(),         # 8  P: HML(Ca)
        r[C_DRY].strip(),           # 9  V: Drying Function2
        width_bin(f(r[C_WINCH])),   # 10 W: Width In Inch bin
        round(units, 3),            # 11
        round(lc, 0),               # 12
        round(usd if usd is not None else 0, 2),  # 13 U: Estimated Sales_Usd
    ])

# 문자열 컬럼 사전 인코딩 (크기 축소)
STR_COLS = [0, 2, 3, 4, 5, 6, 7, 8, 9, 10]  # prod,brand,grp,ftype,model,intro,capBin,hmlca,dry,widthBin
dicts = {c: {} for c in STR_COLS}
order = {c: [] for c in STR_COLS}

def enc(c, v):
    d = dicts[c]
    if v not in d:
        d[v] = len(order[c])
        order[c].append(v)
    return d[v]

enc_rows = []
for r in rows:
    er = [enc(c, r[c]) if c in dicts else r[c] for c in range(len(r))]
    enc_rows.append(er)

# 단일값(지역/국가)은 메타 상수로
regions = sorted({r[C_REGION].strip() for r in data})
countries = sorted({r[C_COUNTRY].strip() for r in data})

meta = {
    "columns": ["prod","ym","brand","grp","ftype","model","intro","capBin","hmlca","dry","widthBin","units","lc","usd"],
    "encoded": {str(c): order[c] for c in STR_COLS},  # 컬럼별 코드 -> 문자열
    "regions": regions,
    "countries": countries,
    "capOrder": {"fridge": FRIDGE_ORDER, "washer": WASHER_ORDER},
    "widthOrder": WIDTH_ORDER,
    "products": sorted(prod_set),
    "nRows": len(enc_rows),
}

os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, "w", encoding="utf-8") as fh:
    json.dump({"meta": meta, "rows": enc_rows}, fh, ensure_ascii=False, separators=(",", ":"))

print("rows:", len(enc_rows))
print("products:", meta["products"])
print("size KB:", round(os.path.getsize(OUT) / 1024, 1))
