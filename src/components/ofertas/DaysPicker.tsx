"use client";

import { DIAS_FULL_LABELS, DIAS_LABELS } from "@/lib/business-logic";
import { DIAS_SEMANA } from "@/lib/validators";

interface DaysPickerProps {
  value: string[];
  onChange: (days: string[]) => void;
}

export function DaysPicker({ value, onChange }: DaysPickerProps) {
  const toggleDay = (day: string) => {
    if (value.includes(day)) {
      onChange(value.filter((d) => d !== day));
    } else {
      onChange([...value, day]);
    }
  };

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-7 gap-1.5">
        {DIAS_SEMANA.map((day) => {
          const selected = value.includes(day);
          return (
            <button
              key={day}
              type="button"
              aria-pressed={selected}
              title={DIAS_FULL_LABELS[day]}
              onClick={() => toggleDay(day)}
              className={`flex h-11 flex-col items-center justify-center rounded-xl border text-sm font-bold transition ${
                selected
                  ? "border-slate-900 bg-slate-900 text-white shadow-sm"
                  : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              <span>{DIAS_LABELS[day]}</span>
            </button>
          );
        })}
      </div>
      <p className="text-xs text-slate-500">
        Seleccionados:{" "}
        {value.length > 0
          ? value.map((d) => DIAS_FULL_LABELS[d]).join(", ")
          : "Ninguno"}
      </p>
    </div>
  );
}
