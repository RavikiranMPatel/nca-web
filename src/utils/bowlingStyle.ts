/**
 * Single source of truth for bowling style options — used by the registration/
 * update form's dropdown, the player listing filter, and the player info
 * display. One list so the filter can never drift from what the form offers.
 *
 * RIGHT_ARM_SPIN and LEFT_ARM_SPIN are retired from new selections (replaced
 * by the detailed off-spin/leg-spin/chinaman/mystery options below) but stay
 * valid, readable values on existing records — off-spin vs leg-spin isn't
 * recoverable from "Right-arm Spin", so those records are never guessed into
 * one of the new specific values, only labelled as legacy wherever they're
 * shown.
 */
export const BOWLING_STYLE_OPTIONS: { value: string; label: string }[] = [
  { value: "RIGHT_ARM_FAST", label: "Right-arm Fast" },
  { value: "LEFT_ARM_FAST", label: "Left-arm Fast" },
  { value: "RIGHT_ARM_OFF_SPIN", label: "Right-arm Off Spin" },
  { value: "RIGHT_ARM_LEG_SPIN", label: "Right-arm Leg Spin" },
  { value: "LEFT_ARM_OFF_SPIN", label: "Left-arm Off Spin" },
  { value: "LEFT_ARM_CHINAMAN", label: "Left-arm Chinaman" },
  { value: "RIGHT_ARM_MYSTERY", label: "Right-arm Mystery Bowler" },
  { value: "NONE", label: "Not a Bowler" },
];

export const LEGACY_BOWLING_STYLE_LABELS: Record<string, string> = {
  RIGHT_ARM_SPIN: "Right-arm Spin (legacy)",
  LEFT_ARM_SPIN: "Left-arm Spin (legacy)",
};

export const BOWLING_STYLE_LABELS: Record<string, string> = {
  ...Object.fromEntries(BOWLING_STYLE_OPTIONS.map((o) => [o.value, o.label])),
  ...LEGACY_BOWLING_STYLE_LABELS,
};

export function formatBowlingStyle(value?: string | null): string {
  if (!value || !value.trim()) return "—";
  return BOWLING_STYLE_LABELS[value] ?? value;
}
