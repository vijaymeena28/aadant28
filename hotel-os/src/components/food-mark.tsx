// India ka official veg / non-veg / egg nishan — chaukor border, andar gola (veg) ya triangle (non-veg)
export function FoodMark({ type, className = "" }: { type: string; className?: string }) {
  const veg = type === "VEG";
  const egg = type === "EGG";
  const color = veg ? "border-green-600" : egg ? "border-yellow-500" : "border-red-600";
  const label = veg ? "Veg" : egg ? "Egg" : "Non-veg";
  return (
    <span role="img" aria-label={label} title={label}
      className={`inline-flex w-3.5 h-3.5 shrink-0 items-center justify-center border-[1.5px] rounded-[3px] align-[-0.15em] ${color} ${className}`}>
      {veg ? (
        <span className="w-1.5 h-1.5 rounded-full bg-green-600" />
      ) : egg ? (
        <span className="w-1.5 h-1.5 rounded-full bg-yellow-500" />
      ) : (
        <span className="w-0 h-0 border-l-[3.5px] border-r-[3.5px] border-b-[6px] border-l-transparent border-r-transparent border-b-red-600" />
      )}
    </span>
  );
}
