"use client";

import { useRef, useState } from "react";

interface AlarmClockPickerProps {
  label: string;
  value: string; // HH:MM
  onChange: (nextValue: string) => void;
}

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

function parseTime(val: string): { hour: number; minute: number } {
  const [hStr, mStr] = val.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  return {
    hour: Number.isFinite(h) && h >= 0 && h <= 23 ? h : 8,
    minute: Number.isFinite(m) && m >= 0 && m <= 59 ? m : 0,
  };
}

export function AlarmClockPicker({
  label,
  value,
  onChange,
}: AlarmClockPickerProps) {
  const { hour, minute } = parseTime(value);
  const [mode, setMode] = useState<"hour" | "minute">("hour");
  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingRef = useRef(false);

  const outerHours = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const innerHours = [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23];
  const minuteMarks = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

  const handlePointer = (clientX: number, clientY: number, isFinal: boolean) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const maxR = rect.width / 2;

    let angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
    if (angleDeg < 0) angleDeg += 360;

    if (mode === "hour") {
      const step = Math.round(angleDeg / 30) % 12;
      const isInner = dist < maxR * 0.62;
      const nextHour = isInner ? step + 12 : step;
      onChange(`${pad2(nextHour)}:${pad2(minute)}`);
      if (isFinal) setMode("minute");
    } else {
      const nextMinute = Math.round(angleDeg / 6) % 60;
      onChange(`${pad2(hour)}:${pad2(nextMinute)}`);
    }
  };

  const handAngle =
    mode === "hour" ? (hour % 12) * 30 : minute * 6;
  const handRadius =
    mode === "hour" ? (hour >= 12 ? 56 : 86) : 86;
  const rad = ((handAngle - 90) * Math.PI) / 180;
  const handX = 110 + handRadius * Math.cos(rad);
  const handY = 110 + handRadius * Math.sin(rad);

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          {label}
        </span>
        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setMode("hour")}
            className={`rounded px-2 py-0.5 font-mono text-base font-bold ${
              mode === "hour"
                ? "bg-slate-900 text-white"
                : "text-slate-700 hover:bg-slate-200"
            }`}
          >
            {pad2(hour)}
          </button>
          <span className="font-mono font-bold text-slate-500">:</span>
          <button
            type="button"
            onClick={() => setMode("minute")}
            className={`rounded px-2 py-0.5 font-mono text-base font-bold ${
              mode === "minute"
                ? "bg-slate-900 text-white"
                : "text-slate-700 hover:bg-slate-200"
            }`}
          >
            {pad2(minute)}
          </button>
        </div>
      </div>

      <div className="flex flex-col items-center">
        <svg
          ref={svgRef}
          viewBox="0 0 220 220"
          className="h-48 w-48 select-none touch-none"
          onPointerDown={(e) => {
            draggingRef.current = true;
            handlePointer(e.clientX, e.clientY, false);
          }}
          onPointerMove={(e) => {
            if (!draggingRef.current) return;
            handlePointer(e.clientX, e.clientY, false);
          }}
          onPointerUp={(e) => {
            if (!draggingRef.current) return;
            draggingRef.current = false;
            handlePointer(e.clientX, e.clientY, true);
          }}
        >
          <circle cx="110" cy="110" r="104" fill="#f1f5f9" stroke="#cbd5e1" />
          <line
            x1="110"
            y1="110"
            x2={handX}
            y2={handY}
            stroke="#d97706"
            strokeWidth="2.5"
          />
          <circle cx="110" cy="110" r="4" fill="#d97706" />
          <circle cx={handX} cy={handY} r="14" fill="#d97706" />

          {mode === "hour" ? (
            <>
              {outerHours.map((h, i) => {
                const a = ((i * 30 - 90) * Math.PI) / 180;
                const x = 110 + 86 * Math.cos(a);
                const y = 110 + 86 * Math.sin(a);
                const active = hour === h;
                return (
                  <text
                    key={h}
                    x={x}
                    y={y}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize="11"
                    fontWeight="700"
                    fill={active ? "#ffffff" : "#1e293b"}
                  >
                    {pad2(h)}
                  </text>
                );
              })}
              {innerHours.map((h, i) => {
                const a = ((i * 30 - 90) * Math.PI) / 180;
                const x = 110 + 56 * Math.cos(a);
                const y = 110 + 56 * Math.sin(a);
                const active = hour === h;
                return (
                  <text
                    key={h}
                    x={x}
                    y={y}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize="10"
                    fontWeight="600"
                    fill={active ? "#ffffff" : "#64748b"}
                  >
                    {pad2(h)}
                  </text>
                );
              })}
            </>
          ) : (
            minuteMarks.map((m, i) => {
              const a = ((i * 30 - 90) * Math.PI) / 180;
              const x = 110 + 86 * Math.cos(a);
              const y = 110 + 86 * Math.sin(a);
              const active = minute === m;
              return (
                <text
                  key={m}
                  x={x}
                  y={y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize="11"
                  fontWeight="700"
                  fill={active ? "#ffffff" : "#1e293b"}
                >
                  {pad2(m)}
                </text>
              );
            })
          )}
        </svg>

        <input
          type="time"
          aria-label={`${label} manual`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="mt-2 rounded-lg border border-slate-200 px-2.5 py-1 font-mono text-xs text-slate-600"
        />
      </div>
    </div>
  );
}
