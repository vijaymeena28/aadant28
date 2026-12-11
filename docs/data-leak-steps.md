# Data leak ho jaye to kya karna hai (AADANT28)

Ye checklist tab kholni hai jab lage ki kisi ka personal data galat haathon me gaya hai, ya ja sakta hai.
Kanoon: DPDP Act 2023 aur DPDP Rules 2025 (Rule 7). Ye niyam 13 May 2027 se lagu hote hain, par abhi se isi tarah chalein.

Zimmedaar: Vijay Meena (Grievance Officer) · support@aadant28.in · +91 90577 03502

## "Data leak" kise maanein

- Kisi bahar wale ne database, admin panel, Vercel, Neon, Razorpay ya email account khol liya.
- Koi chaabi (password, API key, database ka pata) bahar chali gayi: chat, screenshot, GitHub ya kho gaye laptop se.
- Ek business ko doosre business ka data dikha.
- Grahakon ka data (naam, phone, ID photo) galat jagah bhej diya gaya ya public ho gaya.
- Laptop ya phone kho gaya jisme login khula tha.

Shak ho to bhi ise leak maan kar neeche ke kadam shuru karein. Baad me galat nikle to koi nuksaan nahi.

## Pehla ghanta: rokna

1. **Samay likh lein:** kab pata chala. 72 ghante ki ginti yahin se shuru hoti hai.
2. **Raasta band karein**, jo bhi lagu ho:
   - Admin ya owner ka password badlein. Password badalte hi purane sab login band ho jaate hain.
   - Database ka password badlein: Neon → production branch → Roles → Reset password. Naya pata chaaron Vercel projects me daal kar redeploy karein.
   - Jo chaabi bahar gayi use naya banayein: Razorpay keys, Resend key, Blob token, `SESSION_SECRET`.
   - `PAYMENT_ENCRYPTION_KEY` ko seedha **mat badlein**. Isse band data nahi khulega. Pehle Claude se poochhein.
   - Kisi ek business ka account kharab ho to admin panel se use band karein.
3. **Saboot na mitayein:** logs, alert email aur screenshot sambhal kar rakhein.

## Pehla din: samajhna

4. Kya gaya, kitne logon ka, kab se kab tak:
   - Alert email: support@aadant28.in ke inbox me "AADANT28 alert".
   - Vercel → project → Logs (us samay ke aas-paas).
   - Admin ke kaam ka record: database ki `audit_logs` table me `ADMIN_` se shuru hone wali lines.
   - Neon → Monitoring, aur Neon ki 7 din ki history se us samay ka data dekha ja sakta hai.
5. Tay karein kiska data hai:
   - **Owners, staff, sales partners:** hum zimmedaar hain. Hum khud unhe batayenge.
   - **Kisi business ke grahak** (guest, hotel guest, gym member): us business ko turant batayein. Grahakon ko batana us business ka kaam hai, hum madad karenge.

## Batana (kanoon ki samay-seema)

6. **Jin logon ka data gaya, unhe bina der kiye batayein** (email, zaroorat ho to phone). Saaf aur chhoti bhasha me:
   - kya hua, kab hua, kaunsa data gaya;
   - isse unhe kya nuksaan ho sakta hai;
   - humne kya kadam uthaye;
   - wo khud kya karein (jaise password badlein);
   - kisse baat karein: support@aadant28.in aur phone.
7. **Data Protection Board of India ko bina der kiye pehli soochna dein:** kya hua, kab, kitna bada, kya asar ho sakta hai.
8. **Pata chalne ke 72 ghante ke andar Board ko poori report dein:**
   - poori ghatna aur uski wajah;
   - kya asar hua;
   - rokne aur sudhaarne ke liye kya kiya;
   - aage aisa na ho, iske liye kya badla;
   - logon ko kab aur kaise bataya.
   72 ghante me na ho paaye to Board se **likhit me** zyada samay maangein.
9. Board ko soochna dene ka tareeka us samay ki sarkari website (MeitY / Data Protection Board) se dekh lein. Ek vakil ya CA se baat kar lein.

## Baad me

10. Jo kamzori thi use theek karein, aur dekhein ki wahi kami kahin aur to nahi.
11. Is file ke neeche ek chhota note jodein: tareekh, kya hua, kya seekha.

## Ghatnaon ka record

(abhi tak koi nahi)
