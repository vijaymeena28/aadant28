// IndexNow — live sitemap ke saare URLs Bing (aur IndexNow wale baaki search engines) ko ek saath bhejo
// Key file: public/<key>.txt (live site pe https://www.aadant28.in/<key>.txt). Deploy ke baad chalao:
// npx tsx scripts/indexnow.ts
const SITE = "https://www.aadant28.in";
const KEY = "9cf51e6936bc56714c8a3bfeb3b17d82";

async function main() {
  // Key file live pe na ho toh IndexNow request maan-ta nahi
  const keyRes = await fetch(`${SITE}/${KEY}.txt`);
  if (!keyRes.ok || (await keyRes.text()).trim() !== KEY) throw new Error("Key file live site pe nahi mili — pehle deploy karo");

  const xml = await (await fetch(`${SITE}/sitemap.xml`)).text();
  const urlList = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  if (!urlList.length) throw new Error("Sitemap mein koi URL nahi mila");

  const res = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host: new URL(SITE).host, key: KEY, keyLocation: `${SITE}/${KEY}.txt`, urlList }),
  });
  // 200 / 202 = mil gaya
  console.log(`${urlList.length} URLs bheje — IndexNow: ${res.status} ${res.statusText}`);
  if (!res.ok) process.exit(1);
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});

export {};
