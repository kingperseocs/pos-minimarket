"use client";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { CashierGoalProgress } from "@/domain/entities/sales-goal";
import { RocketMascot } from "./rocket-mascot";
import { GoalCelebration } from "./goal-celebration";
import { GOAL_MOOD_MESSAGES, goalMonthName } from "./goal-copy";
import { GoalProgressBar } from "./goal-progress-bar";

// The team's goal at the till: only the rocket on its way, no amounts nor
// percentages. It comes with the page, so offline it shows the last known
// value.
export function GoalChip({
  goal,
  align = "end",
}: {
  goal: CashierGoalProgress;
  // Where the detail opens: "start" when the chip sits on the left (header).
  align?: "start" | "end";
}) {
  if (!goal.hasGoal) {
    // No goal this month yet: the rocket stays parked until the admin sets one.
    return (
      <span
        title="El administrador aún no fijó la meta de este mes"
        className="flex h-8 items-center gap-1.5 rounded-full border border-dashed px-2 text-xs font-medium text-muted-foreground"
      >
        <RocketMascot mood="sleeping" className="h-5 w-6 shrink-0 text-sm" />
        <span className="hidden sm:inline">Sin meta este mes</span>
      </span>
    );
  }
  const month = goalMonthName(goal.month);

  return (
    <>
      <Popover>
        <PopoverTrigger
          aria-label={`Meta de ${month}`}
          className="flex h-8 items-center gap-1.5 rounded-full border border-blue-200 bombero:border-red-200 bg-blue-50/70 bombero:bg-red-50/70 px-2 text-sm font-semibold text-[#13274f] bombero:text-red-800 tabular-nums transition-colors hover:bg-blue-100 bombero:hover:bg-red-100 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-100"
        >
          <RocketMascot mood={goal.mood} className="h-5 w-6 shrink-0 text-sm" />
          <span className="hidden sm:inline">Meta</span>
        </PopoverTrigger>
        <PopoverContent align={align} className="w-80 max-w-[calc(100vw-2rem)] gap-3 p-4">
          <p className="text-sm font-semibold">
            Meta de Corpac-Hco · <span className="capitalize">{month}</span>
          </p>
          <GoalProgressBar percent={goal.percent} mood={goal.mood} size="md" />
          <p className="text-sm text-muted-foreground">{GOAL_MOOD_MESSAGES[goal.mood]}</p>
        </PopoverContent>
      </Popover>
      <GoalCelebration month={goal.month} reached={goal.percent >= 100} />
    </>
  );
}
