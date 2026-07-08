"use client";
import { useState } from "react";

export default function MultiFilter({ dim, options, selected, onToggle, onClear, defaultOpen }) {
  const [open, setOpen] = useState(!!defaultOpen);
  const [q, setQ] = useState("");

  const total = options.reduce((a, o) => a + o.count, 0);
  const showSearch = dim.search && options.length > 8;
  const filtered = showSearch && q
    ? options.filter((o) => o.value.toLowerCase().includes(q.toLowerCase()))
    : options;

  if (dim.const) {
    return (
      <div className="filter">
        <div className="filter-head" onClick={() => setOpen(!open)}>
          <div>
            <span className="label">{dim.label}</span>
            <span className="col">{dim.col}</span>
          </div>
          <span className="chev">{open ? "▲" : "▼"}</span>
        </div>
        {open && (
          <div className="filter-body">
            {options.map((o) => (
              <div key={o.value} className="opt-single">
                {o.value} <span className="oc">({o.count.toLocaleString()})</span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="filter">
      <div className="filter-head" onClick={() => setOpen(!open)}>
        <div>
          <span className="label">{dim.label}</span>
          <span className="col">{dim.col}</span>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {selected.size > 0 && <span className="count">{selected.size} 선택</span>}
          <span className="chev">{open ? "▲" : "▼"}</span>
        </div>
      </div>
      {open && (
        <div className="filter-body">
          {showSearch && (
            <input
              className="filter-search"
              placeholder={`검색 (${options.length}개)`}
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          )}
          {selected.size > 0 && (
            <div
              className="opt"
              style={{ color: "var(--muted)", fontSize: 11.5 }}
              onClick={() => onClear(dim.key)}
            >
              선택 해제
            </div>
          )}
          <div className="opt-list">
            {filtered.map((o) => (
              <label key={o.value} className="opt">
                <input
                  type="checkbox"
                  checked={selected.has(o.value)}
                  onChange={() => onToggle(dim.key, o.value)}
                />
                <span>{o.value === "" ? "(빈값)" : o.value}</span>
                <span className="oc">{o.count.toLocaleString()}</span>
              </label>
            ))}
            {filtered.length === 0 && (
              <div className="opt-single" style={{ color: "var(--muted)" }}>결과 없음</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
