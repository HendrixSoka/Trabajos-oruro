"use client";

export const MESES_ES = [
  { value: "01", label: "Enero" },
  { value: "02", label: "Febrero" },
  { value: "03", label: "Marzo" },
  { value: "04", label: "Abril" },
  { value: "05", label: "Mayo" },
  { value: "06", label: "Junio" },
  { value: "07", label: "Julio" },
  { value: "08", label: "Agosto" },
  { value: "09", label: "Septiembre" },
  { value: "10", label: "Octubre" },
  { value: "11", label: "Noviembre" },
  { value: "12", label: "Diciembre" },
] as const;

export function parseYearMonth(value: string): { year: string; month: string } {
  const match = value.match(/^(\d{4})-(0[1-9]|1[0-2])$/);
  if (!match) return { year: "", month: "" };
  return { year: match[1], month: match[2] };
}

interface MonthYearPickerProps {
  year: string;
  month: string;
  onChange: (next: { year: string; month: string }) => void;
  idPrefix?: string;
}

export function MonthYearPicker({
  year,
  month,
  onChange,
  idPrefix = "fecha",
}: MonthYearPickerProps) {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;

  const years: string[] = Array.from({ length: 10 }, (_, i) =>
    String(currentYear - i)
  );
  // Si al editar una reseña el año guardado es anterior al rango, se conserva visible.
  if (year && !years.includes(year)) {
    years.push(year);
  }

  const selectedYearNum = year ? Number(year) : null;

  const handleMonthChange = (nextMonth: string) => {
    onChange({ year, month: nextMonth });
  };

  const handleYearChange = (nextYear: string) => {
    const isFutureMonth =
      nextYear === String(currentYear) &&
      month !== "" &&
      Number(month) > currentMonth;
    onChange({
      year: nextYear,
      month: isFutureMonth ? "" : month,
    });
  };

  return (
    <div className="grid grid-cols-2 gap-2">
      <select
        id={`${idPrefix}-mes`}
        aria-label="Mes"
        value={month}
        onChange={(e) => handleMonthChange(e.target.value)}
        className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
      >
        <option value="">Mes...</option>
        {MESES_ES.map((m) => {
          const disabled =
            selectedYearNum === currentYear && Number(m.value) > currentMonth;
          return (
            <option key={m.value} value={m.value} disabled={disabled}>
              {m.label}
            </option>
          );
        })}
      </select>

      <select
        id={`${idPrefix}-anio`}
        aria-label="Año"
        value={year}
        onChange={(e) => handleYearChange(e.target.value)}
        className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
      >
        <option value="">Año...</option>
        {years.map((y) => (
          <option key={y} value={y}>
            {y}
          </option>
        ))}
      </select>
    </div>
  );
}
