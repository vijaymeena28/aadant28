// Meal plans — EP (sirf room), CP (+ nashta), MAP (+ nashta + ek khana), AP (+ teeno khane).
// Rate har guest, har raat ka extra; room type pe khaali = woh plan nahi milta. Client aur server dono use karte hain.

export const MEAL_PLANS = ["EP", "CP", "MAP", "AP"] as const;
export type MealPlan = (typeof MEAL_PLANS)[number];

export const MEAL_LABEL: Record<MealPlan, string> = {
  EP: "Room only (EP)",
  CP: "With breakfast (CP)",
  MAP: "Breakfast + one meal (MAP)",
  AP: "All meals (AP)",
};

// Bill / kitchen ke liye chhota naam
export const MEAL_SHORT: Record<MealPlan, string> = { EP: "Room only", CP: "Breakfast", MAP: "Breakfast + one meal", AP: "All meals" };

export const isMealPlan = (v: unknown): v is MealPlan => MEAL_PLANS.includes(v as MealPlan);

type Rates = { cpRate: unknown; mapRate: unknown; apRate: unknown };

// Room type pe us plan ka rate (har guest har raat) — EP = 0, plan na mile toh null
export function planRate(t: Rates, plan: MealPlan): number | null {
  if (plan === "EP") return 0;
  const v = plan === "CP" ? t.cpRate : plan === "MAP" ? t.mapRate : t.apRate;
  return v == null || v === "" ? null : Number(v);
}

// Room type ke milne wale plans (EP hamesha)
export const plansOf = (t: Rates) => MEAL_PLANS.filter((p) => planRate(t, p) != null);

// Kaunse khane shamil — kitchen ki ginti ke liye (MAP ka ek khana raat ka khana maana)
export function mealsOf(plan: string) {
  return { breakfast: plan === "CP" || plan === "MAP" || plan === "AP", lunch: plan === "AP", dinner: plan === "MAP" || plan === "AP" };
}
