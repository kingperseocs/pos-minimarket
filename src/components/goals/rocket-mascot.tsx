import type { GoalMood } from "@/domain/entities/sales-goal";
import { cn } from "@/lib/utils";

// The goal's mascot: a rocket flying toward the moon (a fire engine racing
// to the fire in "modo bombero"). The emoji points up
// and to the right; it is turned to point along the bar. Each mood has its
// own motion (CSS keyframes in globals.css keyed by data-mood): parked and
// still with no sales, a growing flame as the month advances, a loop of
// take-offs once the goal is reached.
export function RocketMascot({
  mood,
  className,
  title,
}: {
  mood: GoalMood;
  className?: string;
  title?: string;
}) {
  return (
    <span
      data-mood={mood}
      className={cn("goal-rocket relative inline-flex items-center justify-center", className)}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      title={title}
    >
      <span className="rocket-flame" aria-hidden />
      <span className="rocket-body leading-none">🚀</span>
      {/* "Modo bombero": a fire engine instead (CSS picks one by theme). */}
      <span className="truck-body leading-none" aria-hidden>
        🚒
      </span>
    </span>
  );
}
