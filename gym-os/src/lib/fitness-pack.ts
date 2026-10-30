// Fitness Corner ka taiyaar content — owner ek button se jodta hai, phir apne hisaab se badle / hataye.
// Aam jaankari hai, ilaaj nahi — public page pe "doctor / trainer se poochein" likha jaata hai.

export interface PackItem {
  kind: "WORKOUT" | "DIET" | "TIPS";
  name: string;
  days: { title: string; items: string[] }[];
}

export const FITNESS_PACK: PackItem[] = [
  {
    kind: "WORKOUT",
    name: "Beginner — first month (3 days a week)",
    days: [
      { title: "Before every workout", items: ["5–10 min warm-up: brisk walk / cycle", "Arm circles, leg swings, light squats", "Start light — learn the right form first"] },
      { title: "Day 1 — Full body", items: ["Bodyweight squats 3 x 12", "Push-ups (knees ok) 3 x 8–10", "Lat pulldown 3 x 12", "Plank 3 x 20–30 sec", "Treadmill walk 10–15 min"] },
      { title: "Day 2 — Full body", items: ["Leg press 3 x 12", "Dumbbell chest press 3 x 10", "Seated cable row 3 x 12", "Glute bridge 3 x 15", "Cycling 10–15 min"] },
      { title: "Day 3 — Full body", items: ["Walking lunges 3 x 10 each leg", "Dumbbell shoulder press 3 x 10", "Dumbbell row 3 x 12", "Dead bug 3 x 10", "Cross trainer 10–15 min"] },
      { title: "After workout", items: ["5 min stretching", "Drink water", "Rest day in between — muscles grow while resting"] },
    ],
  },
  {
    kind: "WORKOUT",
    name: "Fat loss — 4 days",
    days: [
      { title: "Mon — Lower body + cardio", items: ["Goblet squat 4 x 12", "Romanian deadlift 3 x 12", "Step-ups 3 x 10 each", "Incline walk 20 min"] },
      { title: "Tue — Upper body + core", items: ["Push-ups 3 x max", "Lat pulldown 3 x 12", "Dumbbell shoulder press 3 x 12", "Plank 3 x 40 sec", "Mountain climbers 3 x 30 sec"] },
      { title: "Thu — Circuit (3 rounds)", items: ["Kettlebell swing 15", "Jump squats / squats 15", "Push-ups 10", "Battle rope / skipping 30 sec", "Rest 1 min after each round"] },
      { title: "Sat — Long cardio", items: ["Brisk walk / cycle / swim 40–45 min", "Stretching 10 min"] },
      { title: "Daily", items: ["8,000–10,000 steps", "Sleep 7–8 hours"] },
    ],
  },
  {
    kind: "WORKOUT",
    name: "Muscle gain — 5 day split",
    days: [
      { title: "Mon — Chest + triceps", items: ["Bench press 4 x 8–10", "Incline dumbbell press 3 x 10", "Cable fly 3 x 12", "Rope pushdown 3 x 12"] },
      { title: "Tue — Back + biceps", items: ["Deadlift 4 x 6", "Pull-ups / lat pulldown 4 x 8–10", "Barbell row 3 x 10", "Barbell curl 3 x 10"] },
      { title: "Wed — Legs", items: ["Squats 4 x 8", "Leg press 3 x 12", "Leg curl 3 x 12", "Calf raise 4 x 15"] },
      { title: "Fri — Shoulders + abs", items: ["Overhead press 4 x 8", "Lateral raise 4 x 12", "Rear delt fly 3 x 15", "Hanging leg raise 3 x 12"] },
      { title: "Sat — Arms + weak parts", items: ["Close-grip bench 3 x 10", "Hammer curl 3 x 12", "Skull crusher 3 x 10", "Preacher curl 3 x 12"] },
    ],
  },
  {
    kind: "DIET",
    name: "Veg Indian diet — fat loss",
    days: [
      { title: "Morning", items: ["1 glass warm water", "5 soaked almonds + 2 walnuts"] },
      { title: "Breakfast", items: ["Besan chilla 2 + mint chutney", "or Poha with peanuts + sprouts", "Tea / coffee with less sugar"] },
      { title: "Lunch", items: ["2 roti (no ghee on top) or 1 bowl rice", "1 bowl dal / rajma / chole", "Big bowl salad + curd"] },
      { title: "Evening", items: ["Roasted chana / makhana", "Green tea or buttermilk (chaas)"] },
      { title: "Dinner (2–3 hours before sleep)", items: ["Paneer bhurji / tofu 100 g + sabzi", "1–2 roti", "Avoid fried food & sweets at night"] },
    ],
  },
  {
    kind: "DIET",
    name: "Non-veg Indian diet — muscle gain",
    days: [
      { title: "Breakfast", items: ["4 egg whites + 1 whole egg omelette", "2 brown bread or 1 bowl oats with milk", "1 banana"] },
      { title: "Mid-morning", items: ["Handful of peanuts / dry fruits", "1 glass milk or curd"] },
      { title: "Lunch", items: ["Rice 1 bowl + 2 roti", "Chicken curry / fish 150 g", "Dal + salad"] },
      { title: "Pre-workout", items: ["Banana + black coffee", "or Peanut butter toast"] },
      { title: "Post-workout", items: ["Protein: 3–4 egg whites / chicken / paneer / whey (if trainer says)", "Some carbs: rice / roti / fruit"] },
      { title: "Dinner", items: ["Grilled chicken / egg bhurji / paneer", "Sabzi + 2 roti", "Glass of milk at night (optional)"] },
    ],
  },
  {
    kind: "TIPS",
    name: "Daily health tips",
    days: [
      { title: "💧 Water", items: ["Drink 3–4 litres a day", "A little more on workout days and in summer", "Urine light yellow = enough water"] },
      { title: "😴 Sleep", items: ["7–8 hours every night", "Muscles repair and fat loss works best while you sleep", "Keep the phone away 30 min before bed"] },
      { title: "🥚 Protein", items: ["Some protein in every meal — dal, paneer, curd, eggs, chicken, soya", "Helps muscles recover and keeps you full"] },
      { title: "🔥 Warm-up & stretch", items: ["Always warm up 5–10 min — fewer injuries", "Stretch after workout, not before heavy lifting"] },
      { title: "🍬 Sugar & junk", items: ["Cut cold drinks, packaged juice, sweets", "Fried snacks at most once a week"] },
      { title: "🚶 Move daily", items: ["8,000+ steps even on rest days", "Take stairs, walk after meals"] },
    ],
  },
  {
    kind: "TIPS",
    name: "Why go to the gym — benefits",
    days: [
      { title: "❤️ Heart & sugar", items: ["Regular exercise helps blood pressure and blood sugar", "Good cholesterol goes up"] },
      { title: "💪 Strength", items: ["Stronger bones and muscles", "Less back and knee pain as you age"] },
      { title: "🧠 Mind", items: ["Less stress, better mood", "Better sleep and more energy all day"] },
      { title: "⚖️ Weight", items: ["Burns fat, builds muscle", "Muscle burns more calories even at rest"] },
      { title: "✅ Start right", items: ["3 days a week is enough to start", "Consistency beats heavy weights", "Ask the trainer to check your form"] },
    ],
  },
];
