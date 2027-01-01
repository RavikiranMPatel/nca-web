import type { DrillAssessment } from "../../api/drillService";

type Props = {
  value?: DrillAssessment;
  onChange: (assessment: DrillAssessment) => void;
  disabled?: boolean;
};

const CHIPS: {
  value: DrillAssessment;
  label: string;
  active: string;
  idle: string;
}[] = [
  {
    value: "IMPROVED",
    label: "Improved",
    active: "bg-emerald-600 text-white border-emerald-600",
    idle: "bg-white text-slate-500 border-slate-200 hover:border-emerald-400 hover:text-emerald-600",
  },
  {
    value: "IMPROVING",
    label: "Improving",
    active: "bg-amber-500 text-white border-amber-500",
    idle: "bg-white text-slate-500 border-slate-200 hover:border-amber-400 hover:text-amber-600",
  },
  {
    value: "NOT_IMPROVING",
    label: "Not Improving",
    active: "bg-red-500 text-white border-red-500",
    idle: "bg-white text-slate-500 border-slate-200 hover:border-red-400 hover:text-red-600",
  },
];

/** One tap, no confirmation. 44px tall explicitly (h-11), matching
 * AttendanceRow's w-11 h-11 rather than a min-height a content change could
 * shrink below the tap-target floor. Label text stays visible at every width
 * — "Not Improving" is the data the chip exists to show, not decoration to
 * hide below a breakpoint. */
function DrillAssessmentChips({ value, onChange, disabled = false }: Props) {
  return (
    <div className="flex gap-1.5 w-full">
      {CHIPS.map((chip) => {
        const isActive = value === chip.value;
        return (
          <button
            key={chip.value}
            type="button"
            disabled={disabled}
            onClick={() => onChange(chip.value)}
            aria-pressed={isActive}
            className={`flex-1 h-11 min-w-0 px-1 rounded-lg border flex items-center justify-center text-center leading-tight text-[11px] font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
              isActive ? chip.active : chip.idle
            }`}
          >
            {chip.label}
          </button>
        );
      })}
    </div>
  );
}

export default DrillAssessmentChips;
