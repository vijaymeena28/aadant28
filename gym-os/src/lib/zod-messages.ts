import { z } from "zod";

// zod 4 ke apne galti-message ("Invalid input: expected string, received undefined") zod 3 jaise hi rakho, taaki
// app mein dikhne wala text na badle. Jo message schema mein khud likha hai ("Please enter your name") woh pehle
// ki tarah sabse upar chalta hai — yeh sirf bina message wale khaanon ke liye. Server shuru hote hi instrumentation.ts lagata hai
// (zod yeh setting globalThis pe rakhta hai, isliye har route pe lagti hai).
const kind = (v: unknown) => (v === null ? "null" : Array.isArray(v) ? "array" : typeof v);

export function setupZodMessages() {
  z.config({
    customError: (iss) => {
      switch (iss.code) {
        case "invalid_type":
          return iss.input === undefined ? "Required" : `Expected ${iss.expected}, received ${kind(iss.input)}`;
        case "too_small": {
          const n = Number(iss.minimum);
          if (iss.origin === "string") return `String must contain at least ${n} character(s)`;
          if (iss.origin === "array") return `Array must contain at least ${n} element(s)`;
          if (iss.origin === "number") return `Number must be greater than ${iss.inclusive ? "or equal to " : ""}${n}`;
          return undefined;
        }
        case "too_big": {
          const n = Number(iss.maximum);
          if (iss.origin === "string") return `String must contain at most ${n} character(s)`;
          if (iss.origin === "array") return `Array must contain at most ${n} element(s)`;
          if (iss.origin === "number") return `Number must be less than ${iss.inclusive ? "or equal to " : ""}${n}`;
          return undefined;
        }
        case "invalid_format":
          if (iss.format === "email") return "Invalid email";
          if (iss.format === "url") return "Invalid url";
          if (iss.format === "uuid") return "Invalid uuid";
          if (iss.format === "regex") return "Invalid";
          return undefined;
        case "invalid_value":
          return `Invalid enum value. Expected ${iss.values.map((v) => `'${String(v)}'`).join(" | ")}, received '${String(iss.input)}'`;
        default:
          return undefined;
      }
    },
  });
}
