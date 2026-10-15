// "Table T4" — par parcel/delivery token ("Parcel #12", "Zomato #3") pe "Table" nahi. Client + server dono.
const TOKEN = /^(Parcel|Delivery|Zomato|Swiggy) #\d+$/;

export const isTokenLabel = (label: string | null | undefined) => !!label && TOKEN.test(label);

export function placeLabel(label: string | null | undefined) {
  if (!label) return "—";
  return isTokenLabel(label) ? label : `Table ${label}`;
}
