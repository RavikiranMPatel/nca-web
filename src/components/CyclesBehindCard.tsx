import { AlertTriangle } from "lucide-react";

type Props = {
  cycles: number;
  players: number;
  amount: number;
  inactiveCycles: number;
  inactivePlayers: number;
  inactiveAmount: number;
  excusedCycles: number;
  excusedAmount: number;
  onClick?: () => void;
};

function CyclesBehindCard({
  cycles,
  players,
  amount,
  inactiveCycles,
  inactivePlayers,
  inactiveAmount,
  excusedCycles,
  excusedAmount,
  onClick,
}: Props) {
  return (
    <div
      onClick={onClick}
      className={`bg-white p-5 rounded-lg shadow hover:shadow-lg transition ${
        onClick ? "cursor-pointer active:scale-95" : ""
      }`}
    >
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-gray-500">Cycles Behind</p>
          <p className="text-2xl font-bold text-gray-800">
            {cycles} behind
            {excusedCycles > 0 ? ` · ${excusedCycles} excused` : ""}
          </p>
          <p className="text-xs text-gray-400 mt-0.5">
            {players} players · ₹{amount.toLocaleString("en-IN")} missed
          </p>
          <p className="text-xs text-gray-400">
            unpaid cycles past their due date
          </p>
          {excusedCycles > 0 && (
            <p className="text-xs text-amber-600 font-medium mt-1">
              {excusedCycles} cycle{excusedCycles !== 1 ? "s" : ""} excused — ₹
              {excusedAmount.toLocaleString("en-IN")}, waived not absorbed
            </p>
          )}
          {inactivePlayers > 0 && (
            <p className="text-[11px] text-gray-300 mt-1.5 pt-1.5 border-t border-gray-100">
              +{inactiveCycles} cycles · {inactivePlayers} players (₹
              {inactiveAmount.toLocaleString("en-IN")}) excluded — inactive players
            </p>
          )}
        </div>

        <AlertTriangle className="h-8 w-8 text-red-600 flex-shrink-0" />
      </div>
    </div>
  );
}

export default CyclesBehindCard;
