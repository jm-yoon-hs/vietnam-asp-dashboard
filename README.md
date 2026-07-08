# EOL ASP Erosion 대시보드 (베트남 가전)

선택한 Seg에서 **브랜드별 ASP가 시간에 따라 어떻게 하락(Erosion)하는지**를 시각화하는 Next.js + Recharts 대시보드입니다.

- **ASP = Estimated Sales_Lc(T열) ÷ Estimated Sales_Units(R열)** — 기간·브랜드별 판매금액 가중평균
- 시간축: 월(YY.MM), 2024-01 ~ 2026-05
- 필터(사이드바): **A:M, P, V:W 열**
  - A 제품 · B 년도 · C 반기 · D 분기 · E 월 · F 지역 · G 국가 · H 브랜드 · I 그룹(제휴) · J Final Type · K 모델 · L 출시월 · M 용량 · P HML(Ca) · V 건조기능 · W 너비(inch)
  - 필터는 **cascading** — 한 항목을 고르면 나머지 옵션·개수가 그에 맞춰 갱신됩니다.
- **Binning**
  - M 용량: 제품에 따라 단위 자동 구분 — 냉장고=리터(200 L 미만 … 600 L 이상), 세탁기=Kg(8 Kg 이하 … 13 Kg 이상)
  - W 너비: 인치 구간(20" 미만 … 36" 이상)
- 차트 아래 표: **브랜드별 모델 수 · 총 판매수량 · 평균 ASP · ASP 변화**. 브랜드명을 클릭하면 모델 목록과 모델별 ASP가 펼쳐집니다.
- 색상: colorblind-safe 팔레트(검증 완료), 라이트/다크 모드 지원. 브랜드가 8개를 넘으면 판매수량 상위 8개 + `기타`(회색)로 묶습니다.

## 데이터 준비
원본 CSV를 `public/data.json`으로 전처리합니다(문자열 사전 인코딩으로 2MB).

```bash
python preprocess.py     # D:\Downloads\EOL 분석_260703.csv 를 읽어 public/data.json 생성
```

## 로컬 실행
```bash
npm install
npm run dev              # http://localhost:3000
npm run build && npm start
```

## Vercel 배포
1. 이 폴더를 GitHub 저장소로 push (`node_modules`, `.next` 는 .gitignore 처리됨. **`public/data.json` 은 반드시 포함**)
2. Vercel에서 New Project → 저장소 선택 → Framework = **Next.js** (자동 감지) → Deploy
3. 별도 환경변수/설정 불필요 — `public/data.json` 을 정적으로 서빙합니다.

또는 CLI:
```bash
npm i -g vercel
vercel        # 프리뷰
vercel --prod # 프로덕션
```
