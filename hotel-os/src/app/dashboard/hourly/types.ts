// Ghante wale stays page ke types — /hotel/api/hourly ka jawab
import type { BookingStatus, RoomStatus } from "@/lib/hotel/ui";
import type { HourlyRates } from "@/lib/hotel/hourly-calc";
import type { TaxSettings } from "@/lib/hotel/tax";

export interface HourlyStay {
  id: string;
  stayNumber: string;
  status: BookingStatus;
  source: string;
  roomId: string;
  roomNumber: string;
  roomTypeId: string;
  roomType: string;
  fullDayRate: number;
  guestId: string;
  guestName: string;
  guestPhone: string;
  idType: string | null;
  idNumber: string | null;
  address: string | null;
  start: string;
  end: string;
  hours: number;
  adults: number;
  children: number;
  rate: number;
  notes: string | null;
  checkedInAt: string | null;
  checkedOutAt: string | null;
  billNumber: string | null;
  roomCharges: number | null;
  rateLabel: string | null;
  discount: number;
  taxAmount: number | null;
  total: number | null;
  paid: number;
  due: number | null;
}

export interface HourlyRoomType {
  id: string;
  name: string;
  baseRate: number;
  maxAdults: number;
  maxChildren: number;
}

export interface HourlyRoom {
  id: string;
  number: string;
  floor: string | null;
  status: RoomStatus;
  roomTypeId: string;
}

export interface HourlyData {
  today: string;
  date: string;
  now: string;
  enabled: boolean;
  rates: HourlyRates;
  graceMinutes: number;
  canEditRates: boolean;
  canDiscount: boolean;
  tax: TaxSettings;
  roomTypes: HourlyRoomType[];
  rooms: HourlyRoom[];
  stays: HourlyStay[];
  upcoming: HourlyStay[];
  // Purani (raat wali) / OTA bookings — time-line pe grey
  blocks: { roomId: string; start: string; end: string; label: string }[];
}
