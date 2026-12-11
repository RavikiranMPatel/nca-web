import { AlertTriangle } from "lucide-react";

type Props = {
  cycles: number;
  players: number;
  amount: number;
  inactiveCycles: number;
  inactivePlayers: number;
  inactiveAmount: number;
  onClick?: () => void;
};

function CyclesBehindCard({
  cycles,
  players,
  amount,
  inactiveCycles,
  inactivePlayers,
  inactiveAmount,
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
            {cycles} cycles · {players} players
          </p>
          <p className="text-xs text-gray-400 mt-0.5">
            ₹{amount.toLocaleString("en-IN")} missed
          </p>
          <p className="text-xs text-gray-400">
            a full billing cycle or more behind
          </p>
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
