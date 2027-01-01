import PlayerAvatar from "../player/PlayerAvatar";
import DrillAssessmentChips from "./DrillAssessmentChips";
import type { DrillAssessment } from "../../api/drillService";

type Props = {
  player: {
    id: string;
    displayName: string;
    gender?: string;
    photoUrl?: string;
  };
  value?: DrillAssessment;
  onChange: (playerId: string, assessment: DrillAssessment) => void;
};

function DrillBatchRow({ player, value, onChange }: Props) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-3 space-y-2">
      <div className="flex items-center gap-3">
        <PlayerAvatar
          displayName={player.displayName}
          photoUrl={player.photoUrl}
          gender={player.gender}
          size="sm"
        />
        <p className="flex-1 min-w-0 font-semibold text-slate-900 text-sm truncate">
          {player.displayName}
        </p>
      </div>
      <DrillAssessmentChips
        value={value}
        onChange={(assessment) => onChange(player.id, assessment)}
      />
    </div>
  );
}

export default DrillBatchRow;
