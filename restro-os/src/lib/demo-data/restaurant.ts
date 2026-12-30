import { DEMO_BUSINESS, seedStaff, type Kit } from "./kit";
import { seedAreas, seedMenu, seedOffersAndLoyalty, seedOrders, seedStock, type Menu } from "./food";

const MENU: Menu = [
  { cat: "Starters", hi: "स्टार्टर", items: [
    { name: "Paneer Tikka", hi: "पनीर टिक्का", price: 320, best: true, spice: 1, variants: [["Half", 220], ["Full", 320]], addons: [["Extra mint chutney", 20]] },
    { name: "Chicken Tikka", hi: "चिकन टिक्का", price: 380, food: "NON_VEG", best: true, spice: 2, variants: [["Half", 260], ["Full", 380]] },
    { name: "Crispy Corn", price: 240, spice: 1 },
    { name: "Veg Manchurian", price: 260, spice: 1, variants: [["Dry", 260], ["Gravy", 280]] },
  ] },
  { cat: "Main Course", hi: "मुख्य भोजन", items: [
    { name: "Dal Makhani", hi: "दाल मखनी", price: 280, best: true, desc: "Slow-cooked black lentils with butter" },
    { name: "Paneer Butter Masala", hi: "पनीर बटर मसाला", price: 320, best: true },
    { name: "Butter Chicken", hi: "बटर चिकन", price: 420, food: "NON_VEG", spice: 1 },
    { name: "Mix Veg", price: 240 },
    { name: "Egg Curry", price: 260, food: "EGG", spice: 2 },
  ] },
  { cat: "Breads & Rice", hi: "रोटी और चावल", items: [
    { name: "Butter Naan", hi: "बटर नान", price: 60 },
    { name: "Tandoori Roti", hi: "तंदूरी रोटी", price: 30 },
    { name: "Jeera Rice", price: 180 },
    { name: "Veg Biryani", hi: "वेज बिरयानी", price: 280, best: true, spice: 1 },
  ] },
  { cat: "Pizza & Burgers", hi: "पिज़्ज़ा और बर्गर", items: [
    { name: "Margherita Pizza", price: 280, variants: [["Regular", 280], ["Medium", 420]], addons: [["Extra cheese", 60]] },
    { name: "Paneer Burger", price: 180, addons: [["Cheese slice", 30]] },
    { name: "French Fries", price: 130, variants: [["Regular", 130], ["Peri Peri", 150]] },
  ] },
  { cat: "Beverages", hi: "पेय", items: [
    { name: "Masala Chai", hi: "मसाला चाय", price: 40, best: true },
    { name: "Cold Coffee", price: 140, addons: [["Ice cream scoop", 40]] },
    { name: "Sweet Lassi", hi: "मीठी लस्सी", price: 90 },
    { name: "Fresh Lime Soda", price: 90 },
  ] },
  { cat: "Desserts", hi: "मिठाई", items: [
    { name: "Gulab Jamun", hi: "गुलाब जामुन", price: 80 },
    { name: "Brownie with Ice Cream", price: 190 },
  ] },
];

export async function seedRestaurant(k: Kit) {
  const { tx, R, O, U } = k;
  const items = await seedMenu(k, MENU);
  const seats = await seedAreas(k, [["Ground Floor", "G", 10], ["Rooftop", "R", 6], ["Family Hall", "F", 4]]);
  const { customers, bills, sessions } = await seedOrders(k, {
    items, seats, business: DEMO_BUSINESS.RESTAURANT.name, taxPercent: 5, perDay: [16, 22], openAt: 11 * 60, closeAt: 22 * 60 + 30, regulars: 60,
    live: ["NEW", "NEW", "ACCEPTED", "PREPARING", "READY"],
  });
  await seedOffersAndLoyalty(k, customers, items.find((d) => d.name === "Gulab Jamun")!);
  await seedStock(k, items, [
    ["Paneer", "kg", "Dairy", 3, 5, 380], ["Milk", "l", "Dairy", 24, 10, 62], ["Butter", "kg", "Dairy", 6, 3, 520], ["Cheese", "kg", "Dairy", 2, 3, 480],
    ["Atta", "kg", "Grocery", 60, 25, 38], ["Maida", "kg", "Grocery", 28, 10, 36], ["Basmati Rice", "kg", "Grocery", 32, 10, 95], ["Urad Dal", "kg", "Grocery", 14, 5, 130],
    ["Onion", "kg", "Vegetables", 30, 15, 35], ["Potato", "kg", "Vegetables", 26, 10, 25], ["Chicken", "kg", "Meat", 9, 5, 240], ["Sugar", "kg", "Grocery", 12, 5, 44],
  ], {
    "Paneer Tikka": [["Paneer", 0.2], ["Onion", 0.05]], "Paneer Butter Masala": [["Paneer", 0.18], ["Butter", 0.03]], "Dal Makhani": [["Urad Dal", 0.08], ["Butter", 0.03]],
    "Chicken Tikka": [["Chicken", 0.25]], "Butter Chicken": [["Chicken", 0.25], ["Butter", 0.03]], "Butter Naan": [["Maida", 0.1], ["Butter", 0.01]], "Tandoori Roti": [["Atta", 0.06]],
    "Jeera Rice": [["Basmati Rice", 0.15]], "Veg Biryani": [["Basmati Rice", 0.18], ["Onion", 0.05]], "French Fries": [["Potato", 0.25]], "Masala Chai": [["Milk", 0.1], ["Sugar", 0.01]],
    "Margherita Pizza": [["Maida", 0.15], ["Cheese", 0.1]],
  });
  await seedStaff(k, [["Ramesh Saini", "Head Chef", 28000], ["Mukesh Kumar", "Tandoor Chef", 18000], ["Sunil Meena", "Waiter", 12000], ["Rinku Sharma", "Cashier", 15000], ["Govind Yadav", "Helper", 10000]]);

  await tx.reservation.createMany({
    data: [
      { restaurantId: R, outletId: O, type: "RESERVATION", status: "BOOKED", name: k.person(), phone: k.phone(), partySize: 4, time: k.at(0, 20 * 60 + 30), tableId: seats[12].id, createdBy: U },
      { restaurantId: R, outletId: O, type: "RESERVATION", status: "BOOKED", name: k.person(), phone: k.phone(), partySize: 6, time: k.at(1, 20 * 60), note: "Birthday, needs a cake table", createdBy: U },
      { restaurantId: R, outletId: O, type: "RESERVATION", status: "BOOKED", name: k.person(), phone: k.phone(), partySize: 2, time: k.at(2, 13 * 60), createdBy: U },
      { restaurantId: R, outletId: O, type: "WAITLIST", status: "WAITING", name: k.person(), phone: k.phone(), partySize: 3, time: new Date(Date.now() - 8 * 60_000), createdBy: U },
    ],
  });
  const words: [number, string][] = [[5, "Loved the dal makhani!"], [4, "Good food, quick service"], [2, "Food came late"], [5, "Great place for family"]];
  await tx.guestFeedback.createMany({
    data: words.map(([rating, comment], i) => {
      const b = bills[bills.length - 1 - i * 3];
      return { restaurantId: R, outletId: O, source: "RESTAURANT", invoiceId: b.id, rating, comment, guestName: b.customerName, guestPhone: b.customerPhone, createdAt: b.createdAt };
    }),
  });
  const open = sessions.filter((s) => s.status === "ACTIVE");
  await tx.tableCall.createMany({ data: open.slice(-2).map((s, i) => ({ restaurantId: R, outletId: O, tableId: s.tableId, type: ["WATER", "BILL"][i] })) });
}
