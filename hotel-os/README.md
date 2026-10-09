# hotel-os

AADANT28 ka **hotel** product: rooms, bookings, check-in/out, GST bill, housekeeping, staff aur attendance.
Restaurant product alag folder `../restro-os` mein hai.

- Website: `aadant28.in/hotel/...`. Home page aur `/hotel` ka rewrite restro-os karta hai, isliye yahan `basePath: "/hotel"` hai.
- Login: wahi email/password jo restaurant mein. Cookie alag (`hotelos-session`). Subscription alag (`product = HOTEL`).
- Database: restro-os wala hi. **Schema sirf `restro-os/prisma/schema.prisma` mein badlo** aur `db push` wahin se chalao.
  `npm install` / `npm run sync-schema` us schema ko yahan copy karta hai.
- Plan payment ka webhook restro-os mein hai. Wo dono products ke plan activate karta hai.

## Local

```bash
npm install
npm run dev        # http://localhost:3001/hotel
```

restro-os (`npm run dev`, port 3000) `localhost:3000/hotel` ko yahan bhejta hai (`HOTEL_OS_URL`, default `http://localhost:3001`).
