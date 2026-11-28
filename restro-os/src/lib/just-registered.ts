// Register ke turant baad login page ko batane ke liye (email pehle se bharna, trial code ka result).
// Sirf isi tab ke sessionStorage mein — login hote hi hata dete hain.
export const JUST_REGISTERED_KEY = "aadant28-just-registered";

export interface JustRegistered {
  email?: string;
  trialDays?: number;
  trialError?: string;
  trialCode?: string;
}
