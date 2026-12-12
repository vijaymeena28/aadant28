import { promises as dns } from "dns";
import { z } from "zod";
import { db } from "@/lib/db";
import { DEFAULT_COUNTRY, cleanPhone, findCountry } from "@/lib/phone-countries";

// Nakli sign-up rokne ki jaanch — "code bhejo" aur "account banao" dono isi se guzarte hain.
// Asli user ko kuch naya nahi dikhta: sirf galat / nakli email-number pe saaf message.

export const signupSchema = z.object({
  name: z.string().trim().min(2, "Please enter your name").max(80),
  email: z.string().trim().toLowerCase().email("Please enter a valid email").max(200),
  password: z.string().min(8, "Password must be at least 8 characters").max(100),
  // Phone zaroori hai (email ki tarah). Desh ke hisaab se check neeche cleanPhone mein —
  // "98765 43210" / "+91-98765-43210" / Nepal "98XXXXXXXX" sab chalte hain
  phone: z
    .string()
    .optional()
    .transform((v) => (v ?? "").trim())
    .refine((v) => v !== "", "Please enter your mobile number"),
  // Mobile kis desh ka (ISO jaise "IN", "NP") — purana form bheje bina toh India
  country: z.string().trim().max(2).optional(),
  // Admin ka diya trial code (optional) — account bante hi trial lag jaata hai
  trialCode: z.string().trim().max(40).optional(),
  // Email pe aaya 6 ank ka code + "code bhejo" ka diya token (account banate waqt)
  code: z.string().trim().max(10).optional(),
  verifyToken: z.string().trim().max(200).optional(),
  // DPDP — Terms + Privacy Policy pe marzi (sign-up page ka checkbox). Purana page / seedha API bina iske nahi chalta
  consent: z.literal(true, { message: "Please tick the box to agree to the Terms and the Privacy Policy" }),
});

export type SignupDetails = {
  name: string;
  email: string;
  password: string;
  phone: string;
  trialCode?: string;
  code?: string;
  verifyToken?: string;
};

type Checked = { ok: true; data: SignupDetails } | { ok: false; error: string; status: number };

export async function checkSignupDetails(body: unknown): Promise<Checked> {
  const parsed = signupSchema.safeParse(body);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message || "Invalid details", status: 400 };
  const { name, email, password, trialCode, code, verifyToken } = parsed.data;

  // India = 10 ank (pehle jaisa), doosra desh = "+977..." (code ke saath)
  const iso = parsed.data.country || DEFAULT_COUNTRY;
  const checked = cleanPhone(iso, parsed.data.phone);
  if ("error" in checked) return { ok: false, error: checked.error, status: 400 };
  if (fakePhone(iso, checked.phone)) return { ok: false, error: "Please enter your real mobile number", status: 400 };

  const bad = emailProblem(email);
  if (bad) return { ok: false, error: bad, status: 400 };

  const existingUser = await db.user.findUnique({ where: { email }, select: { id: true } });
  if (existingUser) return { ok: false, error: "An account with this email already exists. Please log in.", status: 409 };

  if (await cannotReceiveMail(email)) {
    return { ok: false, error: "This email address can't receive mail. Please check the spelling.", status: 400 };
  }

  return { ok: true, data: { name, email, password, phone: checked.phone, trialCode, code, verifyToken } };
}

// ---------- Nakli number ----------
// 9999999999, 1234567890 / 9876543210 (seedhi ginti), 9898989898 (do ank baar baar)
export function fakePhone(iso: string, phone: string) {
  const c = findCountry(iso);
  // Doosre desh ka number "+<code><number>" save hota hai — sirf number wala hissa dekho
  const d = phone.startsWith("+") && c ? phone.slice(1 + c.dial.length) : phone.replace(/\D/g, "");
  if (d.length < 6) return false;
  if (d === d.slice(0, 2).repeat(Math.ceil(d.length / 2)).slice(0, d.length)) return true; // 9898989898 / 9999999999
  const steps = new Set<number>();
  for (let i = 1; i < d.length; i++) steps.add((Number(d[i]) - Number(d[i - 1]) + 10) % 10);
  return steps.size === 1 && (steps.has(1) || steps.has(9)); // 1234567890 / 9876543210
}

// ---------- Email: spelling ki galti + temporary email ----------
const TYPOS: Record<string, string> = {
  "gmial.com": "gmail.com", "gmai.com": "gmail.com", "gamil.com": "gmail.com", "gmil.com": "gmail.com",
  "gnail.com": "gmail.com", "gmaill.com": "gmail.com", "gmal.com": "gmail.com", "gmali.com": "gmail.com",
  "gimal.com": "gmail.com", "gmail.co": "gmail.com", "gmail.con": "gmail.com", "gmail.cm": "gmail.com",
  "gmail.om": "gmail.com", "gmail.comm": "gmail.com",
  "yaho.com": "yahoo.com", "yahooo.com": "yahoo.com", "yahoo.con": "yahoo.com", "yhoo.com": "yahoo.com",
  "hotmial.com": "hotmail.com", "hotmai.com": "hotmail.com", "hotmail.con": "hotmail.com", "hotmal.com": "hotmail.com",
  "outlok.com": "outlook.com", "outllook.com": "outlook.com", "outlook.con": "outlook.com",
  "redifmail.com": "rediffmail.com", "rediffmail.con": "rediffmail.com", "iclod.com": "icloud.com", "icloud.con": "icloud.com",
};

// Kuch minute chalne wale "temporary" inbox — inse bane account asli grahak nahi hote
const TEMP_DOMAINS = new Set(
  `mailinator.com mailinator.net mailinator2.com notmailinator.com binkmail.com bobmail.info chammy.info devnullmail.com
  letthemeatspam.com mailinater.com mailismagic.com mailtothis.com monumentmail.com reallymymail.com reconmail.com
  safetymail.info sendspamhere.com sogetthis.com spambooger.com spamherelots.com spamhereplease.com spamthisplease.com
  streetwisemail.com suremail.info thisisnotmyrealemail.com tradermail.info veryrealemail.com zippymail.info
  yopmail.com yopmail.net yopmail.fr yomail.info cool.fr.nf jetable.org courriel.fr.nf moncourrier.fr.nf monemail.fr.nf
  monmail.fr.nf speed.1s.fr nospam.ze.tc nomail.xl.cx mega.zik.dj
  10minutemail.com 10minutemail.net 10minutemail.co.uk 10minemail.com 20minutemail.com 10mail.org 0-mail.com
  guerrillamail.com guerrillamail.net guerrillamail.org guerrillamail.biz guerrillamail.de guerrillamail.info
  guerrillamailblock.com sharklasers.com grr.la pokemail.net spam4.me
  temp-mail.org temp-mail.io temp-mail.ru tempmail.com tempmail.net tempmail.dev tempmail.plus tempmailo.com
  tempmailaddress.com tempail.com tempemail.net tempinbox.com temporaryemail.net temporaryinbox.com tempomail.fr
  tempr.email tempm.com tmpmail.org tmpmail.net mytemp.email emltmp.com tmpeml.com tmpbox.net
  throwawaymail.com getnada.com nada.email dispostable.com maildrop.cc mailnesia.com mintemail.com mohmal.com
  emailondeck.com fakeinbox.com fakemail.net emailfake.com email-fake.com generator.email
  trashmail.com trashmail.net trashmail.de trash-mail.com trashymail.com mytrashmail.com
  discard.email discardmail.com spamgourmet.com mailcatch.com inboxbear.com burnermail.io
  moakt.com moakt.cc 1secmail.com 1secmail.org 1secmail.net esiix.com wwjmp.com xojxe.com yoggm.com kzccv.com qiott.com dcctb.com
  dropmail.me mailpoof.com fexbox.org fexpost.com getairmail.com harakirimail.com incognitomail.org mailexpire.com
  meltmail.com spambox.us spamfree24.org trbvm.com wegwerfmail.de wegwerfmail.net einrot.com rhyta.com superrito.com
  teleworm.us armyspy.com cuvox.de dayrep.com fleckens.hu gustr.com jourrapide.com byom.de crazymailing.com
  mailnull.com objectmail.com proxymail.eu rcpt.at spamavert.com mailforspam.com anonbox.net owlymail.com
  inboxkitten.com mailsac.com mail7.io mailto.plus emailnax.com linshiyouxiang.net laste.ml correotemporal.org
  emailtemporanea.net mail.tm mailbox.in.ua tempmail.ninja minutemail.com luxusmail.org
  meetincome.com gamelug.com downwitch.net kruat.com mitsibishi.com`
    .split(/\s+/)
    .filter(Boolean)
);

function isTempDomain(domain: string) {
  // sub.mailinator.com jaise bhi pakdo
  const parts = domain.split(".");
  for (let i = 0; i < parts.length - 1; i++) if (TEMP_DOMAINS.has(parts.slice(i).join("."))) return true;
  return false;
}

export function emailProblem(email: string): string | null {
  const domain = (email.split("@")[1] || "").toLowerCase();
  if (TYPOS[domain]) return `Please check your email. Did you mean @${TYPOS[domain]}?`;
  if (isTempDomain(domain)) return "Please use your regular email (Gmail, Outlook or your business email).";
  return null;
}

// ---------- Email ka domain mail le sakta hai ya nahi (DNS) ----------
// Sirf tab roko jab pakka pata ho (domain hai hi nahi / mail lene ka record nahi). DNS atke ya dheema ho toh
// asli user ko nahi rokte — 3 second baad aage badh jaate hain.
export async function cannotReceiveMail(email: string): Promise<boolean> {
  const domain = (email.split("@")[1] || "").toLowerCase();
  if (!domain) return false;
  const codeOf = (e: unknown) => (e as NodeJS.ErrnoException)?.code;

  const look = async (): Promise<boolean> => {
    try {
      const mx = await dns.resolveMx(domain);
      if (mx.some((m) => m.exchange && m.exchange !== ".")) return false;
      // "Null MX" — domain ne khud likha hai ki yahan mail nahi aata
      if (mx.length > 0) return true;
    } catch (e) {
      if (codeOf(e) === "ENOTFOUND") return true; // domain hi nahi hai
      if (codeOf(e) !== "ENODATA") return false; // DNS ki dikkat — user ko mat roko
    }
    // MX nahi — purane tareeke se domain ke apne address pe bhi mail aa sakta hai
    try {
      await dns.resolve4(domain);
      return false;
    } catch (e) {
      const c = codeOf(e);
      if (c !== "ENOTFOUND" && c !== "ENODATA") return false;
    }
    try {
      await dns.resolve6(domain);
      return false;
    } catch (e) {
      const c = codeOf(e);
      return c === "ENOTFOUND" || c === "ENODATA";
    }
  };

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => resolve(false), 3000);
  });
  try {
    return await Promise.race([look(), timeout]);
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
