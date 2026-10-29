# billiard-os

AADANT28 ka **billiard / snooker club** product. Har game table ka QR hai. Customer scan karke game shuru karta hai, players jodta hai, apna hisaab karta hai aur khana bhi order karta hai.
Har player ka timer alag chalta hai, rate per player per ghanta hota hai, aur game ka minimum bill lagta hai.
Restaurant wale saare features (menu, KOT, billing, GST, inventory, staff, loyalty) bhi yahin hain, kyunki ye restro-os ki copy hai.

- Website: `aadant28.in/billiard/...`. `/billiard` ka rewrite restro-os karta hai (`BILLIARD_OS_URL`), isliye yahan `basePath: "/billiard"` hai.
  `fetch()`, `<a href>`, `<img src>` aur `window.location` me `/billiard` khud lagana padta hai. `<Link>`, `router.push` aur `redirect()` ise apne aap jodte hain.
- Login: wahi email/password jo restaurant/hotel me hai. Cookie alag hai (`billiardos-session`, path `/billiard`) aur subscription bhi alag hai (`product = BILLIARD`).
- Database: restro-os wala hi. **Schema sirf `restro-os/prisma/schema.prisma` me badlo** aur `db push` wahin se chalao.
  `npm install` / `npm run sync-schema` us schema ko yahan copy karta hai.
- Plan payment aur Razorpay ke webhooks restro-os me hain.

## Game ka code

- `src/lib/game-calc.ts`: hisaab ka code (minute, paisa, minimum, GST). Server aur browser dono yahi use karte hain.
- `src/lib/game.ts`: shuru karna, player jodna/rokna, settle, payment confirm. Sab kuch table lock ke andar chalta hai.
- `src/app/api/games`: staff ke liye. `src/app/api/public/game`: customer ke QR ke liye. `src/app/api/game-tables`: setup ke liye.
- `src/app/dashboard/games`: Live board, History aur Setup. `src/components/game-panel.tsx`: QR page ka game panel.
- `src/app/print/game/[id]`: thermal printer ke liye game bill.

## Local

```bash
npm install
npm run dev        # http://localhost:3002/billiard
```

`.env` restro-os jaisi hi chahiye (wahi DATABASE_URL, SESSION_SECRET waghera).
restro-os (`npm run dev`, port 3000) `localhost:3000/billiard` ko yahan bhejta hai (`BILLIARD_OS_URL`, default `http://localhost:3002`).
