// Nakli Bluetooth printer — ESC/POS bytes ko text mein dikhata hai (asli printer ke bina layout check)
// Chalao: npx tsx scripts/bt-printer-preview.ts
const sent: number[] = [];
const fakeChar = { properties: { write: true, writeWithoutResponse: true }, writeValueWithoutResponse: async (b: Uint8Array) => void sent.push(...b), writeValue: async (b: Uint8Array) => void sent.push(...b) };
const store: Record<string, string> = {};
Object.assign(globalThis, {
  window: { dispatchEvent: () => true, addEventListener: () => {} },
  localStorage: { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => void (store[k] = v) },
  Event: class {},
});
Object.defineProperty(globalThis, "navigator", {
  value: { bluetooth: { requestDevice: async () => ({ name: "MTP-II", addEventListener: () => {}, gatt: { connected: true, disconnect() {}, connect: async () => ({ getPrimaryServices: async () => [{ getCharacteristics: async () => [fakeChar] }] }) } }) } },
});

function render(bytes: number[]) {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b === 0x1b || b === 0x1d) {
      const cmd = bytes[i + 1];
      if (b === 0x1d && cmd === 0x56) { out += "\n✂ ---- cut ----\n"; i += 2; continue; }
      i += cmd === 0x40 ? 1 : 2;
      continue;
    }
    out += String.fromCharCode(b);
  }
  return out;
}

async function main() {
  const p = await import("../src/lib/bt-printer");
  await p.connectPrinter();
  const kot = { kotNumber: 14, orderNumber: 23, tableLabel: "Zomato #13", time: "11/10/26, 10:42 am", customerName: "Rahul Sharma", instructions: "Pack separately, extra cutlery",
    items: [{ name: "Farmhouse Pizza", variant: "Medium", qty: 1, addons: ["Extra cheese"], instruction: "Well done" }, { name: "Paneer Butter Masala with Butter Naan Combo", variant: null, qty: 2, addons: [], instruction: null }] };
  const bill = { tableLabel: "Delivery #14", customerName: "QA Delivery", deliveryAddress: "12, Malviya Nagar, Jaipur",
    items: [{ name: "French Fries", variant: "Regular", addons: [], quantity: 2, total: 260 }, { name: "Paneer Butter Masala with Butter Naan Combo", variant: null, addons: [], quantity: 1, total: 449 }],
    invoice: { invoiceNumber: "INV-01209", createdAt: new Date().toISOString(), subtotal: 709, discount: 50, serviceCharge: 0, deliveryCharge: 40, taxAmount: 34.95, taxPercent: 5, taxLabel: "GST", total: 733.95, paidOnline: 0, paymentLabel: "Cash ₹300 + UPI ₹434", restaurantName: "vijay", restaurantAddr: "MI Road, Jaipur", restaurantGst: "08ABCDE1234F1Z5" },
    draft: null, restaurant: { name: "vijay", address: "MI Road", city: "Jaipur", phone: "9876543210", gstNumber: "08ABCDE1234F1Z5", taxLabel: "GST", taxPercent: 5 } };
  for (const w of [58, 80] as const) {
    p.savePrinterSettings({ width: w, autoKot: true, autoBill: true });
    sent.length = 0;
    await p.printKotBt(kot);
    console.log(`===== KOT ${w}mm =====\n${render(sent)}`);
    sent.length = 0;
    await p.printBillBt(bill);
    console.log(`===== BILL ${w}mm =====\n${render(sent)}`);
  }
}
main();
