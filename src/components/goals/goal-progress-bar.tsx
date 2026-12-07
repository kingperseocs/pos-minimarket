import { StarIcon } from "lucide-react";
import { GOAL_MILESTONES, type GoalMood } from "@/domain/entities/sales-goal";
import { cn } from "@/lib/utils";
import { RocketMascot } from "./rocket-mascot";
import { FinishLine } from "./finish-line";
import { GOAL_MOOD_LABELS } from "./goal-copy";

// Centered on its spot, but kept inside the track at both ends.
function rocketShift(shown: number) {
  if (shown < 8) return -15;
  if (shown > 92) return -85;
  return -50;
}

const SIZES = {
  // Fits the 56px admin header.
  xs: { track: "h-2", rocket: "h-6 w-8 text-lg", rocketBox: "pt-6", finish: "h-8 w-8 text-2xl", star: "size-2" },
  sm: { track: "h-2.5", rocket: "h-6 w-8 text-lg", rocketBox: "pt-6", finish: "h-8 w-8 text-2xl", star: "size-2.5" },
  md: { track: "h-3", rocket: "h-8 w-10 text-2xl", rocketBox: "pt-8", finish: "h-10 w-10 text-3xl", star: "size-3" },
  lg: { track: "h-5", rocket: "h-12 w-14 text-4xl", rocketBox: "pt-12", finish: "h-14 w-14 text-5xl", star: "size-3.5" },
};

// Navy progress bar with the rocket flying on it toward the moon. The fill
// and the rocket grow from 0 when mounted (CSS only).
export function GoalProgressBar({
  percent,
  mood,
  expectedPercent,
  size = "md",
  milestones = size === "md" || size === "lg",
  className,
}: {
  percent: number;
  mood: GoalMood;
  // Marker of where the bar "should" be today.
  expectedPercent?: number;
  size?: keyof typeof SIZES;
  milestones?: boolean;
  className?: string;
}) {
  const s = SIZES[size];
  const shown = Math.min(Math.max(percent, 0), 100);
  const reached = percent >= 100;

  return (
    <div className={cn("flex items-end gap-1.5", className)}>
      <div className={cn("relative min-w-0 flex-1", s.rocketBox)}>
        {/* The rocket rides on the bar; it never leaves the track. */}
        <div className="goal-runner absolute top-0" style={{ left: `${shown}%` }}>
          <div style={{ translate: `${rocketShift(shown)}% 0` }}>
            <RocketMascot mood={mood} className={s.rocket} title={GOAL_MOOD_LABELS[mood]} />
          </div>
        </div>
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.floor(shown)}
          aria-label="Avance de la meta del mes"
          className={cn(
            "relative w-full overflow-hidden rounded-full bg-blue-100 bombero:bg-red-100 ring-1 ring-blue-200/70 bombero:ring-red-200/70 ring-inset dark:bg-blue-950/60 dark:ring-blue-900",
            s.track,
          )}
        >
          <div
            className={cn(
              "goal-fill goal-shimmer h-full rounded-full bg-linear-to-r",
              reached
                ? "from-[#13274f] via-blue-600 to-sky-400"
                : "from-blue-600 to-[#13274f]",
            )}
            style={{ width: `${shown}%` }}
          />
          {expectedPercent !== undefined && expectedPercent < 100 && (
            <div
              className="absolute inset-y-0 w-0.5 bg-foreground/35"
              style={{ left: `${expectedPercent}%` }}
              title="Donde deberías ir hoy"
              aria-hidden
            />
          )}
          {milestones &&
            GOAL_MILESTONES.map((m) => (
              <StarIcon
                key={m}
                aria-hidden
                className={cn(
                  "absolute top-1/2 -translate-x-1/2 -translate-y-1/2 transition-colors",
                  s.star,
                  shown >= m ? "fill-white text-white drop-shadow-sm" : "text-blue-300 bombero:text-red-300 dark:text-blue-800",
                )}
                style={{ left: `${m}%` }}
              />
            ))}
        </div>
      </div>
      <FinishLine reached={reached} className={s.finish} />
    </div>
  );
}
