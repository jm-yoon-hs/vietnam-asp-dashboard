"use client";
import { Fragment, useEffect, useMemo, useState } from "react";
import {
  ResponsiveContainer, LineChart, Line, BarChart, Bar, XAxis, YAxis,
  CartesianGrid, Tooltip, Legend,
} from "recharts";
import MultiFilter from "./MultiFilter";

/* 검증된 data-viz 팔레트 (colorblind-safe, light/dark 각각 검증) */
const PALETTE = {
  light: ["#2a78d6", "#1baf7a", "#eda100", "#008300", "#4a3aa7", "#e34948", "#e87ba4", "#eb6834"],
  dark:  ["#3987e5", "#199e70", "#c98500", "#008300", "#9085e9", "#e66767", "#d55181", "#d95926"],
};
const OTHER_COLOR = "#898781";
const MAX_SERIES = 8;

const fmtInt = (n) => Math.round(n).toLocaleString("ko-KR");
const fmtM = (v) => (v / 1e6).toFixed(2); // 백만 VND
const periodLabel = (ym) =>
  `${String(Math.floor(ym / 100)).slice(2)}.${String(ym % 100).padStart(2, "0")}`;

export default function Dashboard() {
  const [raw, setRaw] = useState(null);
  const [filters, setFilters] = useState({});
  const [theme, setTheme] = useState("light");
  const [view, setView] = useState("chart"); // chart | table
  const [viewMS, setViewMS] = useState("chart"); // M/S 차트 view
  const [view2, setView2] = useState("chart"); // 출시월 정렬 차트 view
  const [launchYears, setLaunchYears] = useState(new Set()); // 선택한 출시 연도
  const [launchQuarters, setLaunchQuarters] = useState(new Set()); // 출시 분기 코호트
  const [launchMode, setLaunchMode] = useState("abs"); // abs | index (출시월=100)
  const [minModels, setMinModels] = useState(3); // t별 최소 표본(모델 수) 컷오프

  /* 테마 초기화 */
  useEffect(() => {
    const dark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    setTheme(dark ? "dark" : "light");
  }, []);
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  /* 데이터 로드 */
  useEffect(() => {
    fetch("/data.json")
      .then((r) => r.json())
      .then(setRaw);
  }, []);

  /* 행 디코딩 -> recs */
  const recs = useMemo(() => {
    if (!raw) return null;
    const e = raw.meta.encoded;
    const region = raw.meta.regions[0];
    const country = raw.meta.countries[0];
    return raw.rows.map((r) => {
      const ym = r[1];
      const month = ym % 100;
      return {
        prod: e["0"][r[0]],
        year: String(Math.floor(ym / 100)),
        half: month <= 6 ? "H1" : "H2",
        quarter: "Q" + (Math.floor((month - 1) / 3) + 1),
        month: String(month),
        region, country,
        brand: e["2"][r[2]],
        grp: e["3"][r[3]],
        ftype: e["4"][r[4]],
        model: e["5"][r[5]],
        intro: e["6"][r[6]],
        capBin: e["7"][r[7]],
        hmlca: e["8"][r[8]],
        dry: e["9"][r[9]],
        widthBin: e["10"][r[10]],
        ym,
        units: r[11],
        lc: r[12],
        usd: r[13],
      };
    });
  }, [raw]);

  /* 필터 차원 정의 (A:M, P, V:W) */
  const dims = useMemo(() => {
    const capOrder = raw ? [...raw.meta.capOrder.fridge, ...raw.meta.capOrder.washer] : [];
    const widthOrder = raw ? raw.meta.widthOrder : [];
    return [
      { key: "prod", label: "제품", col: "A" },
      { key: "year", label: "년도", col: "B", numeric: true },
      { key: "half", label: "반기", col: "C", order: ["H1", "H2"] },
      { key: "quarter", label: "분기", col: "D", order: ["Q1", "Q2", "Q3", "Q4"] },
      { key: "month", label: "월", col: "E", numeric: true },
      { key: "region", label: "지역", col: "F", const: true },
      { key: "country", label: "국가", col: "G", const: true },
      { key: "brand", label: "브랜드", col: "H", search: true },
      { key: "grp", label: "그룹(제휴)", col: "I" },
      { key: "ftype", label: "Final Type", col: "J" },
      { key: "model", label: "모델", col: "K", search: true },
      { key: "intro", label: "출시월", col: "L", search: true, numeric: true },
      { key: "capBin", label: "용량 (냉:L · 세:Kg)", col: "M", order: capOrder },
      { key: "hmlca", label: "HML(Ca)", col: "P", order: ["L", "ML", "MH", "HL", "HH"] },
      { key: "dry", label: "건조기능", col: "V", order: ["YES", "NO", "N/A"] },
      { key: "widthBin", label: "너비 (inch)", col: "W", order: widthOrder },
    ];
  }, [raw]);

  const toggle = (key, value) =>
    setFilters((prev) => {
      const s = new Set(prev[key] || []);
      s.has(value) ? s.delete(value) : s.add(value);
      const next = { ...prev, [key]: s };
      if (s.size === 0) delete next[key];
      return next;
    });
  const clearDim = (key) =>
    setFilters((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  const resetAll = () => setFilters({});

  /* 활성 필터(상수 제외) */
  const activeKeys = dims
    .filter((d) => !d.const && filters[d.key] && filters[d.key].size > 0)
    .map((d) => d.key);

  /* 옵션(cascading: 자기 자신 제외한 필터 적용) */
  const options = useMemo(() => {
    if (!recs) return {};
    const counts = {};
    for (const d of dims) counts[d.key] = new Map();
    for (const rec of recs) {
      for (const d of dims) {
        let pass = true;
        for (const k of activeKeys) {
          if (k === d.key) continue;
          if (!filters[k].has(rec[k])) { pass = false; break; }
        }
        if (!pass) continue;
        const v = rec[d.key];
        counts[d.key].set(v, (counts[d.key].get(v) || 0) + 1);
      }
    }
    const out = {};
    for (const d of dims) {
      let arr = [...counts[d.key].entries()].map(([value, count]) => ({ value, count }));
      if (d.order) {
        const idx = new Map(d.order.map((v, i) => [v, i]));
        arr.sort((a, b) => (idx.get(a.value) ?? 999) - (idx.get(b.value) ?? 999));
      } else if (d.numeric) {
        arr.sort((a, b) => Number(a.value) - Number(b.value));
      } else {
        arr.sort((a, b) => b.count - a.count);
      }
      out[d.key] = arr;
    }
    return out;
  }, [recs, filters, dims, activeKeys.join("|")]);

  /* 필터 적용된 행 */
  const filteredRows = useMemo(() => {
    if (!recs) return [];
    if (activeKeys.length === 0) return recs;
    return recs.filter((rec) => {
      for (const k of activeKeys) if (!filters[k].has(rec[k])) return false;
      return true;
    });
  }, [recs, filters, activeKeys.join("|")]);

  /* 브랜드별 집계 + 시계열 */
  const analysis = useMemo(() => {
    if (!filteredRows.length) return null;
    // 브랜드별 units/lc/models
    const byBrand = new Map();
    const periodsSet = new Set();
    for (const r of filteredRows) {
      periodsSet.add(r.ym);
      let b = byBrand.get(r.brand);
      if (!b) { b = { brand: r.brand, units: 0, lc: 0, models: new Map() }; byBrand.set(r.brand, b); }
      b.units += r.units;
      b.lc += r.lc;
      let m = b.models.get(r.model);
      if (!m) { m = { units: 0, lc: 0 }; b.models.set(r.model, m); }
      m.units += r.units;
      m.lc += r.lc;
    }
    const periods = [...periodsSet].sort((a, b) => a - b);
    const brandList = [...byBrand.values()].sort((a, b) => b.units - a.units);

    // 차트에 표시할 브랜드: 상위 MAX_SERIES + 기타
    const shown = brandList.slice(0, MAX_SERIES).map((b) => b.brand);
    const shownSet = new Set(shown);
    const hasOther = brandList.length > MAX_SERIES;

    // period x brand 집계 (ASP=LC/Unit 가중) + period별 전체 USD(M/S 분모)
    const acc = new Map(); // key ym|brand -> {units,lc,usd}
    const periodUsd = new Map(); // ym -> Seg 전체 브랜드 USD 합
    for (const r of filteredRows) {
      const key = shownSet.has(r.brand) ? r.brand : "기타";
      const kk = r.ym + "|" + key;
      let a = acc.get(kk);
      if (!a) { a = { units: 0, lc: 0, usd: 0 }; acc.set(kk, a); }
      a.units += r.units;
      a.lc += r.lc;
      a.usd += r.usd;
      periodUsd.set(r.ym, (periodUsd.get(r.ym) || 0) + r.usd);
    }
    const seriesKeys = hasOther ? [...shown, "기타"] : shown;
    const chartData = periods.map((ym) => {
      const row = { ym, period: periodLabel(ym) };
      for (const k of seriesKeys) {
        const a = acc.get(ym + "|" + k);
        row[k] = a && a.units > 0 ? a.lc / a.units : null;
      }
      return row;
    });
    // M/S = 브랜드 Sales_USD ÷ Seg 전체 Sales_USD (%)
    const msChartData = periods.map((ym) => {
      const row = { ym, period: periodLabel(ym) };
      const tot = periodUsd.get(ym) || 0;
      for (const k of seriesKeys) {
        const a = acc.get(ym + "|" + k);
        row[k] = tot > 0 ? ((a ? a.usd : 0) / tot) * 100 : null;
      }
      return row;
    });

    // 브랜드 테이블(전체 브랜드) + ASP 변화(첫->끝 유효기간)
    const brandRows = brandList.map((b) => {
      // 개별 브랜드 자체 erosion 은 자기 기간으로 계산
      const own = brandTimeline(filteredRows, b.brand, periods);
      return {
        brand: b.brand,
        units: b.units,
        asp: b.lc / b.units,
        modelCount: b.models.size,
        models: [...b.models.entries()]
          .map(([name, m]) => ({ name, asp: m.lc / m.units, units: m.units }))
          .sort((x, y) => y.units - x.units),
        erosion: own.erosion,
        shown: shownSet.has(b.brand),
      };
    });

    // 전체 KPI
    let tu = 0, tl = 0;
    for (const b of brandList) { tu += b.units; tl += b.lc; }
    const totalTL = totalTimeline(filteredRows, periods);

    return {
      periods, chartData, msChartData, seriesKeys, hasOther,
      brandRows,
      totalASP: tl / tu,
      totalUnits: tu,
      totalModels: new Set(filteredRows.map((r) => r.brand + "|" + r.model)).size,
      overallErosion: totalTL.erosion,
      firstPeriod: periods[0], lastPeriod: periods[periods.length - 1],
    };
  }, [filteredRows]);

  /* 출시 연도 옵션 (현재 Seg 기준) */
  const launchYearOpts = useMemo(() => {
    const m = new Map();
    for (const r of filteredRows) {
      if (/^\d{6}$/.test(r.intro)) {
        const y = r.intro.slice(0, 4);
        m.set(y, (m.get(y) || 0) + 1);
      }
    }
    return [...m.entries()]
      .map(([year, count]) => ({ year, count }))
      .sort((a, b) => b.year.localeCompare(a.year));
  }, [filteredRows]);

  const topYear = useMemo(() => {
    let best = null, bc = -1;
    for (const o of launchYearOpts) if (o.count > bc) { bc = o.count; best = o.year; }
    return best;
  }, [launchYearOpts]);

  /* 선택이 없으면 데이터가 가장 많은 연도 자동 선택 */
  const effectiveYears = useMemo(() => {
    const avail = new Set(launchYearOpts.map((o) => o.year));
    const sel = [...launchYears].filter((y) => avail.has(y));
    return sel.length ? sel : topYear ? [topYear] : [];
  }, [launchYears, launchYearOpts, topYear]);

  const toggleYear = (y) =>
    setLaunchYears((prev) => {
      const s = new Set(prev);
      s.has(y) ? s.delete(y) : s.add(y);
      return s;
    });

  /* 출시 분기 코호트 옵션 (선택 연도 기준) */
  const introQ = (intro) => "Q" + (Math.floor((+intro.slice(4) - 1) / 3) + 1);
  const launchQuarterOpts = useMemo(() => {
    const ySet = new Set(effectiveYears);
    const m = new Map();
    for (const r of filteredRows) {
      if (/^\d{6}$/.test(r.intro) && ySet.has(r.intro.slice(0, 4))) {
        const q = introQ(r.intro);
        m.set(q, (m.get(q) || 0) + 1);
      }
    }
    return ["Q1", "Q2", "Q3", "Q4"]
      .filter((q) => m.has(q))
      .map((q) => ({ q, count: m.get(q) }));
  }, [filteredRows, effectiveYears.join("|")]);

  const effectiveQuarters = useMemo(() => {
    const avail = new Set(launchQuarterOpts.map((o) => o.q));
    const sel = [...launchQuarters].filter((q) => avail.has(q));
    return sel.length ? sel : [...avail]; // 미선택 시 전체 분기
  }, [launchQuarters, launchQuarterOpts]);

  const toggleQuarter = (q) =>
    setLaunchQuarters((prev) => {
      const s = new Set(prev);
      s.has(q) ? s.delete(q) : s.add(q);
      return s;
    });

  /* 출시월 정렬(경과 개월 t) 분석 */
  const launchAnalysis = useMemo(() => {
    if (!filteredRows.length || !effectiveYears.length) return null;
    const ySet = new Set(effectiveYears);
    const qSet = new Set(effectiveQuarters);
    const subset = filteredRows.filter(
      (r) => /^\d{6}$/.test(r.intro) && ySet.has(r.intro.slice(0, 4)) && qSet.has(introQ(r.intro))
    );
    if (!subset.length) return null;

    // 브랜드별 집계 (units/lc/models + 경과개월 t별 타임라인) + t별 표본(모델·수량)
    const bAgg = new Map();
    const tStats = new Map(); // t -> {models:Set, units}
    for (const r of subset) {
      const iy = +r.intro.slice(0, 4);
      const im = +r.intro.slice(4);
      const t = (Math.floor(r.ym / 100) - iy) * 12 + ((r.ym % 100) - im);
      if (t < 0) continue; // 출시 전 매출 제외
      let ts0 = tStats.get(t);
      if (!ts0) { ts0 = { models: new Set(), units: 0 }; tStats.set(t, ts0); }
      ts0.models.add(r.brand + "|" + r.model);
      ts0.units += r.units;
      let b = bAgg.get(r.brand);
      if (!b) { b = { units: 0, lc: 0, models: new Map(), tmap: new Map() }; bAgg.set(r.brand, b); }
      b.units += r.units; b.lc += r.lc;
      let m = b.models.get(r.model);
      if (!m) { m = { units: 0, lc: 0 }; b.models.set(r.model, m); }
      m.units += r.units; m.lc += r.lc;
      let tt = b.tmap.get(t);
      if (!tt) { tt = { units: 0, lc: 0 }; b.tmap.set(t, tt); }
      tt.units += r.units; tt.lc += r.lc;
    }

    const ranked = [...bAgg.entries()].sort((a, b) => b[1].units - a[1].units).map((x) => x[0]);
    const shown = ranked.slice(0, MAX_SERIES);
    const shownSet = new Set(shown);
    const hasOther = ranked.length > MAX_SERIES;
    const seriesKeys = hasOther ? [...shown, "기타"] : shown;

    // 경과개월 t x 시리즈 ASP
    const acc = new Map();
    for (const [brand, b] of bAgg) {
      const key = shownSet.has(brand) ? brand : "기타";
      for (const [t, tt] of b.tmap) {
        const kk = t + "|" + key;
        let a = acc.get(kk);
        if (!a) { a = { units: 0, lc: 0 }; acc.set(kk, a); }
        a.units += tt.units; a.lc += tt.lc;
      }
    }
    // 최소 표본(모델 수) 컷오프: 연속 유효 구간만 t=0 부터 유지
    const tsAll = [...tStats.keys()].sort((a, b) => a - b);
    const tsKept = [];
    for (const t of tsAll) {
      if (tStats.get(t).models.size >= minModels) tsKept.push(t);
      else if (tsKept.length) break; // 임계 미만이 나오면 이후 tail 잘라냄
    }
    const droppedTail = tsAll.length - tsKept.length;
    const ts = tsKept.length ? tsKept : tsAll.slice(0, 1);

    const chartData = ts.map((t) => {
      const s = tStats.get(t);
      const row = { t, label: "+" + t, _models: s.models.size, _units: s.units };
      for (const k of seriesKeys) {
        const a = acc.get(t + "|" + k);
        row[k] = a && a.units > 0 ? a.lc / a.units : null;
      }
      return row;
    });
    // 지수화(출시월=100): 각 시리즈의 첫 유효 t 값을 100 기준으로 리베이스
    const base = {};
    for (const k of seriesKeys) {
      const hit = chartData.find((r) => r[k] != null);
      base[k] = hit ? hit[k] : null;
    }
    const chartDataIdx = chartData.map((r) => {
      const row = { t: r.t, label: r.label, _models: r._models, _units: r._units };
      for (const k of seriesKeys) row[k] = r[k] != null && base[k] ? (r[k] / base[k]) * 100 : null;
      return row;
    });
    const sampleData = ts.map((t) => ({ t, label: "+" + t, models: tStats.get(t).models.size }));

    // 브랜드별 모델 구성 (erosion = 컷오프 유효 구간의 첫 t → 마지막 t)
    const keptSet = new Set(ts);
    const brandRows = [...bAgg.entries()].map(([brand, b]) => {
      const tsB = [...b.tmap.keys()].filter((t) => keptSet.has(t)).sort((x, y) => x - y);
      let first = null, last = null;
      for (const t of tsB) {
        const a = b.tmap.get(t);
        if (a.units > 0) { const v = a.lc / a.units; if (first == null) first = v; last = v; }
      }
      const erosion = first != null && last != null && first > 0 ? ((last - first) / first) * 100 : null;
      return {
        brand, units: b.units, asp: b.lc / b.units, modelCount: b.models.size,
        models: [...b.models.entries()]
          .map(([name, m]) => ({ name, asp: m.lc / m.units, units: m.units }))
          .sort((x, y) => y.units - x.units),
        erosion, shown: shownSet.has(brand),
      };
    }).sort((a, b) => b.units - a.units);

    return {
      chartData, chartDataIdx, sampleData, seriesKeys, hasOther, brandRows,
      maxT: ts.length ? ts[ts.length - 1] : 0,
      droppedTail, minModelsUsed: minModels,
      nModels: new Set(subset.map((r) => r.brand + "|" + r.model)).size,
    };
  }, [filteredRows, effectiveYears.join("|"), effectiveQuarters.join("|"), minModels]);

  const palette = PALETTE[theme];
  const colorFor = (key, idx) => (key === "기타" ? OTHER_COLOR : palette[idx % palette.length]);

  if (!raw) return <div className="empty" style={{ paddingTop: 120 }}>데이터 로딩 중…</div>;

  return (
    <div className="app">
      <aside className="sidebar">
        <h2>필터 · Segment</h2>
        <button className="reset-btn" onClick={resetAll}>전체 초기화</button>
        {dims.map((d, i) => (
          <MultiFilter
            key={d.key}
            dim={d}
            options={options[d.key] || []}
            selected={filters[d.key] || new Set()}
            onToggle={toggle}
            onClear={clearDim}
            defaultOpen={["prod", "brand", "ftype"].includes(d.key)}
          />
        ))}
      </aside>

      <main className="main">
        <div className="header">
          <span className="tag">LG · VIETNAM</span>
          <h1>EOL ASP Erosion 대시보드</h1>
        </div>
        <p className="subtitle">
          선택한 Seg에서 브랜드별 ASP(판매금액 LC ÷ 판매수량)가 시간에 따라 어떻게 하락하는지 분석합니다.
          {activeKeys.length > 0 && (
            <span style={{ color: "var(--s1)" }}> · 적용 필터 {activeKeys.length}개</span>
          )}
        </p>

        {!analysis ? (
          <div className="card"><div className="empty">선택한 조건에 해당하는 데이터가 없습니다.</div></div>
        ) : (
          <>
            <div className="card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                <div>
                  <h3>브랜드별 M/S 추이 (판매액 점유율)</h3>
                  <p className="card-sub">
                    월별 M/S = 브랜드 Estimated Sales_USD ÷ Seg 전체 Sales_USD × 100 · 상위 {MAX_SERIES}개 브랜드{analysis.hasOther ? " + 기타" : ""}
                  </p>
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                  <button className={"chip-btn" + (viewMS === "chart" ? " active" : "")} onClick={() => setViewMS("chart")}>그래프</button>
                  <button className={"chip-btn" + (viewMS === "table" ? " active" : "")} onClick={() => setViewMS("table")}>표</button>
                  <button className="chip-btn" onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
                    {theme === "dark" ? "☀︎" : "☾"}
                  </button>
                </div>
              </div>

              {viewMS === "chart" ? (
                <ResponsiveContainer width="100%" height={430}>
                  <LineChart data={analysis.msChartData} margin={{ top: 10, right: 24, bottom: 8, left: 6 }}>
                    <CartesianGrid stroke="var(--grid)" vertical={false} />
                    <XAxis
                      dataKey="period"
                      tick={{ fill: "var(--muted)", fontSize: 11 }}
                      tickLine={false}
                      axisLine={{ stroke: "var(--baseline)" }}
                      minTickGap={22}
                    />
                    <YAxis
                      tick={{ fill: "var(--muted)", fontSize: 11 }}
                      tickLine={false}
                      axisLine={false}
                      width={54}
                      domain={[0, "auto"]}
                      tickFormatter={(v) => v.toFixed(0) + "%"}
                      label={{ value: "M/S (%)", angle: -90, position: "insideLeft", fill: "var(--muted)", fontSize: 11, style: { textAnchor: "middle" } }}
                    />
                    <Tooltip content={<ChartTooltip titleFor={(l) => `20${l} · M/S (판매액 점유율)`} valueFmt={(v) => v.toFixed(1) + "%"} />} />
                    <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                    {analysis.seriesKeys.map((k, i) => (
                      <Line
                        key={k}
                        type="monotone"
                        dataKey={k}
                        name={k}
                        stroke={colorFor(k, i)}
                        strokeWidth={2}
                        dot={{ r: 2.5, strokeWidth: 0, fill: colorFor(k, i) }}
                        activeDot={{ r: 5, strokeWidth: 2, stroke: "var(--surface-1)" }}
                        connectNulls={false}
                        isAnimationActive={false}
                      />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="tbl-wrap">
                  <table className="data">
                    <thead>
                      <tr>
                        <th className="brand">기간</th>
                        {analysis.seriesKeys.map((k) => <th key={k}>{k}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {analysis.msChartData.map((row) => (
                        <tr key={row.ym}>
                          <td className="brand">{row.period}</td>
                          {analysis.seriesKeys.map((k) => (
                            <td key={k}>{row[k] == null ? "–" : row[k].toFixed(1) + "%"}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="card-sub" style={{ marginTop: 10 }}>단위: % (판매액 기준 점유율) · 각 기간 합계 100%</p>
                </div>
              )}
            </div>

            <div className="card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                <div>
                  <h3>브랜드별 ASP 추이</h3>
                  <p className="card-sub">
                    월별 가중평균 ASP · 상위 {MAX_SERIES}개 브랜드{analysis.hasOther ? " + 기타" : ""} (판매수량 기준)
                  </p>
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                  <button className={"chip-btn" + (view === "chart" ? " active" : "")} onClick={() => setView("chart")}>그래프</button>
                  <button className={"chip-btn" + (view === "table" ? " active" : "")} onClick={() => setView("table")}>표</button>
                  <button className="chip-btn" onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
                    {theme === "dark" ? "☀︎" : "☾"}
                  </button>
                </div>
              </div>

              {view === "chart" ? (
                <ResponsiveContainer width="100%" height={430}>
                  <LineChart data={analysis.chartData} margin={{ top: 10, right: 24, bottom: 8, left: 6 }}>
                    <CartesianGrid stroke="var(--grid)" vertical={false} />
                    <XAxis
                      dataKey="period"
                      tick={{ fill: "var(--muted)", fontSize: 11 }}
                      tickLine={false}
                      axisLine={{ stroke: "var(--baseline)" }}
                      minTickGap={22}
                    />
                    <YAxis
                      tick={{ fill: "var(--muted)", fontSize: 11 }}
                      tickLine={false}
                      axisLine={false}
                      width={54}
                      tickFormatter={fmtM}
                      label={{ value: "ASP (백만 VND)", angle: -90, position: "insideLeft", fill: "var(--muted)", fontSize: 11, style: { textAnchor: "middle" } }}
                    />
                    <Tooltip content={<ChartTooltip titleFor={(l) => `20${l} · ASP (백만 VND)`} />} />
                    <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                    {analysis.seriesKeys.map((k, i) => (
                      <Line
                        key={k}
                        type="monotone"
                        dataKey={k}
                        name={k}
                        stroke={colorFor(k, i)}
                        strokeWidth={2}
                        dot={{ r: 2.5, strokeWidth: 0, fill: colorFor(k, i) }}
                        activeDot={{ r: 5, strokeWidth: 2, stroke: "var(--surface-1)" }}
                        connectNulls={false}
                        isAnimationActive={false}
                      />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="tbl-wrap">
                  <table className="data">
                    <thead>
                      <tr>
                        <th className="brand">기간</th>
                        {analysis.seriesKeys.map((k) => <th key={k}>{k}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {analysis.chartData.map((row) => (
                        <tr key={row.ym}>
                          <td className="brand">{row.period}</td>
                          {analysis.seriesKeys.map((k) => (
                            <td key={k}>{row[k] == null ? "–" : fmtM(row[k])}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="card-sub" style={{ marginTop: 10 }}>단위: 백만 VND</p>
                </div>
              )}
            </div>

            <BrandModelTable
              title="브랜드별 모델 구성 · 위 그래프 기준"
              sub="위 “브랜드별 ASP 추이” 그래프(Seg 필터, 달력 기준)에 포함된 모델 구성 · 브랜드명 클릭 시 모델별 ASP"
              brandRows={analysis.brandRows}
              seriesKeys={analysis.seriesKeys}
              colorFor={colorFor}
              changeLabel="ASP 변화 (첫달→끝달)"
            />

            <div className="card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 8 }}>
                <div>
                  <h3>출시월 정렬 ASP 추이 (출시 후 경과 개월)</h3>
                  <p className="card-sub">
                    선택 연도·분기에 출시한 모델을 출시월=0 으로 정렬 · 경과 개월별 브랜드 가중평균 ASP
                    {launchAnalysis && <> · 대상 모델 {fmtInt(launchAnalysis.nModels)}개</>}
                  </p>
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                  <button className={"chip-btn" + (launchMode === "abs" ? " active" : "")} onClick={() => setLaunchMode("abs")}>절대 ASP</button>
                  <button className={"chip-btn" + (launchMode === "index" ? " active" : "")} onClick={() => setLaunchMode("index")}>지수(출시월=100)</button>
                  <span style={{ width: 8 }} />
                  <button className={"chip-btn" + (view2 === "chart" ? " active" : "")} onClick={() => setView2("chart")}>그래프</button>
                  <button className={"chip-btn" + (view2 === "table" ? " active" : "")} onClick={() => setView2("table")}>표</button>
                </div>
              </div>

              <div className="toolbar" style={{ marginTop: 4, marginBottom: 6 }}>
                <span style={{ fontSize: 12.5, color: "var(--muted)" }}>출시 연도:</span>
                {launchYearOpts.map((o) => (
                  <button
                    key={o.year}
                    className={"chip-btn" + (effectiveYears.includes(o.year) ? " active" : "")}
                    onClick={() => toggleYear(o.year)}
                  >
                    {o.year} <span style={{ opacity: 0.7 }}>({o.count.toLocaleString()})</span>
                  </button>
                ))}
                {launchYears.size === 0 && topYear && (
                  <span style={{ fontSize: 11.5, color: "var(--muted)" }}>· 자동(최다 연도)</span>
                )}
              </div>

              <div className="toolbar" style={{ marginTop: 0, marginBottom: 6 }}>
                <span style={{ fontSize: 12.5, color: "var(--muted)" }}>출시 분기:</span>
                {launchQuarterOpts.map((o) => (
                  <button
                    key={o.q}
                    className={"chip-btn" + (launchQuarters.has(o.q) ? " active" : "")}
                    onClick={() => toggleQuarter(o.q)}
                  >
                    {o.q} <span style={{ opacity: 0.7 }}>({o.count.toLocaleString()})</span>
                  </button>
                ))}
                {launchQuarters.size === 0 && (
                  <span style={{ fontSize: 11.5, color: "var(--muted)" }}>· 전체(계절성 비교 시 특정 분기 선택 권장)</span>
                )}
              </div>

              <div className="toolbar" style={{ marginTop: 0, marginBottom: 12 }}>
                <span style={{ fontSize: 12.5, color: "var(--muted)" }}>최소 표본(모델 수):</span>
                {[1, 3, 5, 10].map((n) => (
                  <button
                    key={n}
                    className={"chip-btn" + (minModels === n ? " active" : "")}
                    onClick={() => setMinModels(n)}
                  >
                    {n}개 이상
                  </button>
                ))}
                {launchAnalysis && launchAnalysis.droppedTail > 0 && (
                  <span style={{ fontSize: 11.5, color: "var(--s6)" }}>
                    · 표본 부족으로 뒤쪽 {launchAnalysis.droppedTail}개월 제외됨
                  </span>
                )}
              </div>

              {!launchAnalysis ? (
                <div className="empty">선택한 출시 연도·분기에 해당하는 모델이 없습니다.</div>
              ) : view2 === "chart" ? (
                <>
                  <ResponsiveContainer width="100%" height={400}>
                    <LineChart data={launchMode === "index" ? launchAnalysis.chartDataIdx : launchAnalysis.chartData} margin={{ top: 10, right: 24, bottom: 20, left: 6 }}>
                      <CartesianGrid stroke="var(--grid)" vertical={false} />
                      <XAxis
                        dataKey="t"
                        type="number"
                        domain={[0, launchAnalysis.maxT]}
                        tickCount={Math.min(launchAnalysis.maxT + 1, 13)}
                        allowDecimals={false}
                        tick={{ fill: "var(--muted)", fontSize: 11 }}
                        tickLine={false}
                        axisLine={{ stroke: "var(--baseline)" }}
                        label={{ value: "출시 후 경과 개월", position: "insideBottom", offset: -8, fill: "var(--muted)", fontSize: 11 }}
                      />
                      <YAxis
                        tick={{ fill: "var(--muted)", fontSize: 11 }}
                        tickLine={false}
                        axisLine={false}
                        width={54}
                        tickFormatter={launchMode === "index" ? (v) => v.toFixed(0) : fmtM}
                        label={{ value: launchMode === "index" ? "ASP 지수 (출시월=100)" : "ASP (백만 VND)", angle: -90, position: "insideLeft", fill: "var(--muted)", fontSize: 11, style: { textAnchor: "middle" } }}
                      />
                      <Tooltip content={
                        <ChartTooltip
                          showSample
                          titleFor={(l) => launchMode === "index" ? `출시 +${l}개월 · ASP 지수(출시월=100)` : `출시 +${l}개월 · ASP (백만 VND)`}
                          valueFmt={launchMode === "index" ? (v) => v.toFixed(1) : undefined}
                        />
                      } />
                      <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                      {launchAnalysis.seriesKeys.map((k, i) => (
                        <Line
                          key={k}
                          type="monotone"
                          dataKey={k}
                          name={k}
                          stroke={colorFor(k, i)}
                          strokeWidth={2}
                          dot={{ r: 2.5, strokeWidth: 0, fill: colorFor(k, i) }}
                          activeDot={{ r: 5, strokeWidth: 2, stroke: "var(--surface-1)" }}
                          connectNulls={false}
                          isAnimationActive={false}
                        />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>

                  <p className="card-sub" style={{ margin: "6px 0 0" }}>경과 개월별 표본(모델 수)</p>
                  <ResponsiveContainer width="100%" height={90}>
                    <BarChart data={launchAnalysis.sampleData} margin={{ top: 4, right: 24, bottom: 4, left: 6 }}>
                      <XAxis dataKey="t" type="number" domain={[0, launchAnalysis.maxT]} hide />
                      <YAxis width={54} tick={{ fill: "var(--muted)", fontSize: 10 }} tickLine={false} axisLine={false} allowDecimals={false} />
                      <Tooltip content={<SampleTooltip />} cursor={{ fill: "var(--grid)" }} />
                      <Bar dataKey="models" fill="var(--baseline)" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                    </BarChart>
                  </ResponsiveContainer>
                </>
              ) : (
                <div className="tbl-wrap">
                  <table className="data">
                    <thead>
                      <tr>
                        <th className="brand">경과 개월</th>
                        <th>표본(모델 수)</th>
                        {launchAnalysis.seriesKeys.map((k) => <th key={k}>{k}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {(launchMode === "index" ? launchAnalysis.chartDataIdx : launchAnalysis.chartData).map((row) => (
                        <tr key={row.t}>
                          <td className="brand">+{row.t}개월</td>
                          <td>{row._models}</td>
                          {launchAnalysis.seriesKeys.map((k) => (
                            <td key={k}>{row[k] == null ? "–" : launchMode === "index" ? row[k].toFixed(1) : fmtM(row[k])}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="card-sub" style={{ marginTop: 10 }}>
                    {launchMode === "index" ? "단위: 지수(출시월=100)" : "단위: 백만 VND"} · 각 셀 = 출시 후 해당 개월의 가중평균 ASP
                  </p>
                </div>
              )}
            </div>

            {launchAnalysis && (
              <BrandModelTable
                title="브랜드별 모델 구성 · 출시월 정렬 기준"
                sub={`위 “출시월 정렬 ASP 추이” 그래프(출시 연도 ${effectiveYears.join(", ")} · 분기 ${effectiveQuarters.slice().sort().join(", ")} · 최소표본 ${minModels}개) 기준 · ASP 변화는 출시 직후 → 최종 관측 개월(컷오프 반영)`}
                brandRows={launchAnalysis.brandRows}
                seriesKeys={launchAnalysis.seriesKeys}
                colorFor={colorFor}
                changeLabel="ASP 변화 (출시후)"
              />
            )}

            <p className="card-sub" style={{ textAlign: "center" }}>
              ASP = Estimated Sales_Lc(T) ÷ Estimated Sales_Units(R) · 기간·브랜드별 판매금액 가중평균 · 지역: {raw.meta.regions.join(", ")} / {raw.meta.countries.join(", ")}
            </p>
          </>
        )}
      </main>
    </div>
  );
}

/* ---- helpers ---- */
function brandTimeline(rows, brand, periods) {
  const acc = new Map();
  for (const r of rows) {
    if (r.brand !== brand) continue;
    let a = acc.get(r.ym);
    if (!a) { a = { units: 0, lc: 0 }; acc.set(r.ym, a); }
    a.units += r.units; a.lc += r.lc;
  }
  let first = null, last = null;
  for (const ym of periods) {
    const a = acc.get(ym);
    if (a && a.units > 0) { const asp = a.lc / a.units; if (first == null) first = asp; last = asp; }
  }
  return { erosion: first != null && last != null && first > 0 ? ((last - first) / first) * 100 : null };
}
function totalTimeline(rows, periods) {
  const acc = new Map();
  for (const r of rows) {
    let a = acc.get(r.ym);
    if (!a) { a = { units: 0, lc: 0 }; acc.set(r.ym, a); }
    a.units += r.units; a.lc += r.lc;
  }
  let first = null, last = null;
  for (const ym of periods) {
    const a = acc.get(ym);
    if (a && a.units > 0) { const asp = a.lc / a.units; if (first == null) first = asp; last = asp; }
  }
  return { erosion: first != null && last != null && first > 0 ? ((last - first) / first) * 100 : null };
}

function BrandModelTable({ title, sub, brandRows, seriesKeys, colorFor, changeLabel }) {
  const [expanded, setExpanded] = useState(null);
  return (
    <div className="card">
      <h3>{title}</h3>
      <p className="card-sub">{sub}</p>
      <div className="tbl-wrap">
        <table className="data">
          <thead>
            <tr>
              <th className="brand">브랜드</th>
              <th>모델 수</th>
              <th>총 판매수량</th>
              <th>평균 ASP (백만 VND)</th>
              <th>{changeLabel}</th>
            </tr>
          </thead>
          <tbody>
            {brandRows.map((b) => {
              const ci = seriesKeys.indexOf(b.brand);
              const color = b.shown ? colorFor(b.brand, ci) : "transparent";
              const isOpen = expanded === b.brand;
              return (
                <Fragment key={b.brand}>
                  <tr>
                    <td className="brand">
                      <button className="brand-btn" onClick={() => setExpanded(isOpen ? null : b.brand)}>
                        <span className="arw">{isOpen ? "▼" : "▶"}</span>
                        <span className="swatch" style={{ background: color, border: b.shown ? "none" : "1px dashed var(--baseline)" }} />
                        {b.brand}
                      </button>
                    </td>
                    <td>{b.modelCount}</td>
                    <td>{fmtInt(b.units)}</td>
                    <td>{fmtM(b.asp)}</td>
                    <td style={{ color: b.erosion == null ? "var(--muted)" : b.erosion < 0 ? "var(--s6)" : "var(--s4)" }}>
                      {b.erosion == null ? "–" : `${b.erosion > 0 ? "+" : ""}${b.erosion.toFixed(1)}%`}
                    </td>
                  </tr>
                  {isOpen && (
                    <tr className="models-row">
                      <td colSpan={5}>
                        {b.models.map((m) => (
                          <span className="model-chip" key={m.name}>
                            {m.name} · {fmtM(m.asp)}
                          </span>
                        ))}
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function SampleTooltip({ active, payload, label }) {
  if (!active || !payload || !payload.length) return null;
  return (
    <div className="tt">
      <div className="tt-title">출시 +{label}개월</div>
      <div style={{ fontSize: 12.5 }}>표본 모델 {payload[0].value}개</div>
    </div>
  );
}

function ChartTooltip({ active, payload, label, titleFor, valueFmt, showSample }) {
  if (!active || !payload || !payload.length) return null;
  const fmt = valueFmt || ((v) => (v / 1e6).toFixed(2));
  const items = payload
    .filter((p) => p.value != null)
    .sort((a, b) => b.value - a.value);
  const row = payload[0] && payload[0].payload;
  return (
    <div className="tt">
      <div className="tt-title">{titleFor ? titleFor(label) : label}</div>
      {showSample && row && (
        <div style={{ fontSize: 11, color: "var(--muted)", marginBottom: 6, marginTop: -2 }}>
          표본: 모델 {row._models}개 · {Math.round(row._units).toLocaleString("ko-KR")}대
        </div>
      )}
      {items.map((p) => (
        <div className="tt-row" key={p.name}>
          <span className="swatch" style={{ background: p.stroke }} />
          <span className="nm">{p.name}</span>
          <span className="vl">{fmt(p.value)}</span>
        </div>
      ))}
    </div>
  );
}
