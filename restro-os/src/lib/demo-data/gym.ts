import { randomUUID } from "crypto";
import type { Prisma } from "@prisma/client";
import { DAY, seedStaff, token, type Kit } from "./kit";

export async function seedGym(k: Kit) {
  const { tx, R, O, U } = k;
  const own = { restaurantId: R, outletId: O };
  await tx.gymSettings.create({ data: { restaurantId: R, counterToken: token(), timings: "5 AM – 11 PM", referralReward: "15 days free for both", renewalOffer: "Renew early and get 10% off" } });

  const staff = await seedStaff(k, [["Vikram Rathore", "Trainer", 22000], ["Sana Khan", "Trainer", 20000], ["Mohit Jain", "Reception", 14000]]);
  const plans = [
    { name: "Monthly", category: "Gym", durationDays: 30, price: 1200, admissionFee: 300, ptSessions: 0, maxFreezeDays: 0 },
    { name: "Quarterly", category: "Gym", durationDays: 90, price: 3000, admissionFee: 300, ptSessions: 0, maxFreezeDays: 7 },
    { name: "Yearly", category: "Gym + Cardio", durationDays: 365, price: 9999, admissionFee: 0, ptSessions: 0, maxFreezeDays: 30 },
    { name: "Personal Training", category: "PT", durationDays: 30, price: 5000, admissionFee: 0, ptSessions: 12, maxFreezeDays: 0 },
  ].map((p, i) => ({ ...p, id: randomUUID(), ...own, sortOrder: i + 1 }));
  await tx.gymPlan.createMany({ data: plans });

  const members: Prisma.GymMemberCreateManyInput[] = [];
  const terms: Prisma.GymMembershipCreateManyInput[] = [];
  const pays: (Prisma.GymPaymentCreateManyInput & { createdAt: Date })[] = [];
  const visits: Prisma.GymAttendanceCreateManyInput[] = [];
  const pt: Prisma.GymPtSessionCreateManyInput[] = [];
  const progress: Prisma.GymProgressCreateManyInput[] = [];

  for (let i = 0; i < 70; i++) {
    const id = randomUUID();
    const plan = plans[[0, 0, 0, 1, 1, 2, 3][i % 7]];
    // Kuch ka plan khatam, kuch ka is hafte khatam hone wala, baaki chalu
    const endsIn = i % 8 === 0 ? -k.int(1, 25) : i % 6 === 0 ? k.int(0, 6) : k.int(8, Math.max(9, plan.durationDays - 2));
    const start = endsIn - plan.durationDays + 1;
    const membershipId = randomUUID();
    const total = plan.price + plan.admissionFee;
    const paid = i % 9 === 0 ? Math.round(total / 2) : total;
    const trainerId = plan.ptSessions ? staff[i % 2].id : null;
    const frozen = i === 10;
    const paidAt = k.at(start, 10 * 60 + k.int(0, 500));
    const ptUsed = plan.ptSessions && start < 0 ? Math.min(8, Math.floor(-start / 3)) : 0;

    let lastVisit: Date | null = null;
    // Har 11va member pehle aata tha, ab 9 din se nahi (Risk list)
    const until = frozen ? -6 : i % 11 === 5 ? -9 : 0;
    for (let d = -30; d <= until; d++) {
      if (d < start || d > endsIn || !k.chance(0.6)) continue;
      const m = k.pick([6, 7, 8, 17, 18, 19]) * 60 + k.int(0, 55);
      if (d === 0 && m > k.nowMin) continue;
      lastVisit = k.at(d, m);
      visits.push({ ...own, memberId: id, date: k.date(d), checkInAt: lastVisit, checkOutAt: d < 0 ? k.at(d, m + k.int(50, 90)) : null, source: k.chance(0.5) ? "QR" : "MANUAL" });
    }

    members.push({
      id, ...own, memberNo: i + 1, name: k.person(), phone: k.phone(), gender: k.pick(["Male", "Male", "Female"]), pin: String(k.int(1000, 9999)), portalToken: token(),
      // Do member ka aaj janamdin
      dob: i === 3 || i === 17 ? new Date(`${1994 + i / 17}-01-01T00:00:00Z`) : k.date(-k.int(7000, 15000)),
      trainerId, source: k.pick(["WALKIN", "REFERRAL", "QR"]), joinedAt: k.date(start), lastVisitAt: lastVisit, createdAt: paidAt, bloodGroup: k.pick(["A+", "B+", "O+", "AB+"]),
    });
    terms.push({
      id: membershipId, ...own, memberId: id, planId: plan.id, planName: plan.name, category: plan.category, startDate: k.date(start), endDate: k.date(endsIn), price: plan.price, admissionFee: plan.admissionFee,
      total, paid, ptSessions: plan.ptSessions, ptUsed, trainerId, maxFreezeDays: plan.maxFreezeDays, frozenFrom: frozen ? k.date(-5) : null, createdById: U, createdAt: paidAt,
    });
    pays.push({ ...own, memberId: id, membershipId, amount: paid, method: k.pick(["CASH", "UPI", "UPI", "CARD"]), createdById: U, createdAt: paidAt });
    for (let n = 0; n < ptUsed; n++) pt.push({ ...own, membershipId, memberId: id, byName: staff[i % 2].name, byStaffId: trainerId, createdAt: k.at(-n * 3 - 1, 18 * 60) });
    if (i < 6) [0, 1, 2].forEach((m) => progress.push({ restaurantId: R, memberId: id, date: k.date(-60 + m * 30), weight: 82 + i - m * 2, bodyFat: 24 - m, waist: 36 - m * 0.5, chest: 38 + m * 0.5, biceps: 13 + m * 0.3 }));
  }
  // Janamdin aaj ka (saal alag)
  for (const [i, year] of [[3, 1996], [17, 1999]] as const) members[i].dob = new Date(`${year}-${k.todayKey.slice(5) === "02-29" ? "02-28" : k.todayKey.slice(5)}T00:00:00Z`);

  const products = [["Whey Protein 1kg", 2400, 12], ["Creatine 250g", 900, 8], ["Shaker Bottle", 250, 20], ["Gym T-shirt", 499, 3]].map(([name, price, stock]) => ({ id: randomUUID(), ...own, name: String(name), price: Number(price), stock: Number(stock) }));
  await tx.gymProduct.createMany({ data: products });
  for (let n = 0; n < 10; n++) {
    const p = k.pick(products);
    const day = -k.int(1, 13);
    pays.push({ ...own, memberId: members[k.int(0, 60)].id, amount: p.price, method: "UPI", kind: "PRODUCT", productId: p.id, qty: 1, note: p.name, createdById: U, createdAt: k.at(day, k.int(600, 1200)) });
  }
  pays.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()).forEach((p, i) => (p.receiptNo = i + 1));
  // Member ne QR se "UPI kar diya" bola — staff ko pakka karna hai
  pays.push({ ...own, memberId: members[9].id, membershipId: terms[9].id as string, amount: 750, method: "UPI", status: "PENDING", utr: "512345678901", createdAt: new Date(Date.now() - 40 * 60_000) });

  await tx.gymMember.createMany({ data: members });
  await tx.gymMembership.createMany({ data: terms });
  await tx.gymPayment.createMany({ data: pays });
  await tx.gymAttendance.createMany({ data: visits });
  await tx.gymPtSession.createMany({ data: pt });
  await tx.gymProgress.createMany({ data: progress });

  const inquiries = ["HOT", "WARM", "WARM", "COLD", "HOT"].map((status, i) => ({
    id: randomUUID(), ...own, name: k.person(), phone: k.phone(), interest: k.pick(["Weight loss", "Muscle gain", "Zumba", "Personal training"]), source: k.pick(["WALKIN", "CALL", "SOCIAL"]), status,
    followUpAt: k.at(i < 3 ? 0 : i - 1, 17 * 60), createdById: U, createdAt: k.at(-k.int(1, 8), 700),
  }));
  await tx.gymInquiry.createMany({ data: inquiries });
  await tx.gymFollowUp.createMany({ data: inquiries.slice(0, 3).map((q) => ({ inquiryId: q.id, note: "Called, will visit with a friend", byName: "Mohit Jain", createdAt: new Date(q.createdAt.getTime() + DAY / 24) })) });
  await tx.gymJoinRequest.createMany({
    data: [0, 1].map((i) => ({ ...own, token: token(), name: k.person(), phone: k.phone(), gender: "Male", interest: "Muscle gain", planId: plans[i].id, planName: plans[i].name, amount: plans[i].price + plans[i].admissionFee, payMethod: "DESK", createdAt: new Date(Date.now() - (i + 1) * 3_600_000) })),
  });

  await tx.gymExpense.createMany({
    data: ([["Rent", 45000, -12], ["Electricity", 9800, -7], ["Repair", 2500, -4], ["Supplements", 15000, -2]] as const).map(([category, amount, d]) => ({ ...own, category, amount, method: "UPI", date: k.date(d), createdById: U })),
  });
  const classes = [
    { id: randomUUID(), ...own, name: "Zumba", weekdays: [1, 3, 5], startTime: "18:00", capacity: 20, trainerName: "Sana Khan" },
    { id: randomUUID(), ...own, name: "Yoga", weekdays: [0, 1, 2, 3, 4, 5, 6], startTime: "06:30", capacity: 15, trainerName: "Sana Khan" },
    { id: randomUUID(), ...own, name: "CrossFit", weekdays: [2, 4, 6], startTime: "19:00", capacity: 12, trainerName: "Vikram Rathore" },
  ];
  await tx.gymClass.createMany({ data: classes });
  await tx.gymClassBooking.createMany({ data: members.slice(20, 28).map((m) => ({ classId: classes[1].id, memberId: m.id!, date: k.date(0) })) });
  await tx.gymChart.createMany({
    data: [
      { ...own, kind: "WORKOUT", name: "Beginner – 3 days", createdById: U, days: [{ title: "Monday – Chest", items: ["Bench press 3x12", "Push-ups 3x15", "Chest fly 3x12"] }, { title: "Wednesday – Back", items: ["Lat pulldown 3x12", "Seated row 3x12"] }, { title: "Friday – Legs", items: ["Squats 3x12", "Leg press 3x12", "Calf raise 3x20"] }] },
      { ...own, kind: "DIET", name: "Weight loss – veg", createdById: U, days: [{ title: "Breakfast", items: ["Oats with milk", "1 fruit"] }, { title: "Lunch", items: ["2 roti, dal, salad", "Curd"] }, { title: "Dinner", items: ["Paneer bhurji", "Vegetable soup"] }] },
    ],
  });
  await tx.gymReview.createMany({ data: [{ ...own, name: "Karan", rating: 5, comment: "Best trainers in the area" }, { ...own, name: "Nisha", rating: 3, comment: "Gets crowded in the evening" }] });
  await tx.gymChallenge.create({ data: { ...own, name: "30 days, 25 visits", kind: "ATTENDANCE", target: 25, startDate: k.date(-10), endDate: k.date(19), reward: "Free shaker bottle" } });
}
