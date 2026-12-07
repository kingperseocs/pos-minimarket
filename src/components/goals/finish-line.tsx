import { cn } from "@/lib/utils";

// The finish at the end of the bar: the moon the rocket flies to. It glows
// softly while waiting; once the goal is reached it pulses with stars.
export function FinishLine({
  reached,
  className,
}: {
  reached: boolean;
  className?: string;
}) {
  const label = reached ? "¡Meta cumplida!" : "Meta del mes";
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={cn(
        "goal-moon relative inline-flex shrink-0 items-center justify-center leading-none",
        reached && "goal-moon-reached",
        className,
      )}
    >
      <span className="moon-body">🌙</span>
      {/* "Modo bombero": the fire the engine races to. */}
      <span className="fire-body" aria-hidden>
        🔥
      </span>
      {reached && (
        <>
          <span className="moon-star moon-star-a" aria-hidden>✨</span>
          <span className="moon-star moon-star-b" aria-hidden>✨</span>
        </>
      )}
    </span>
  );
}
