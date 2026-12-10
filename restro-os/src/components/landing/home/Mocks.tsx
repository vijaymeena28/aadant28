import { Check } from "lucide-react";
import { TONE, type Mock } from "./content";
import s from "./home3d.module.css";

// Khaas features ke chalte namune — navy dabbe ke andar (dabba khud 3D mein jhoolta hai, HomeLanding mein)

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const mono = "font-mono";

function QrArt() {
  return (
    <svg width="112" height="112" viewBox="0 0 21 21" fill="#0B2545" aria-hidden="true">
      <path fillRule="evenodd" d="M0 0h7v7H0zM1 1h5v5H1zM2 2h3v3H2zM14 0h7v7h-7zM15 1h5v5h-5zM16 2h3v3h-3zM0 14h7v7H0zM1 15h5v5H1zM2 16h3v3H2z" />
      <path d="M9 0h1v1H9zM11 1h1v2h-1zM8 3h2v1H8zM12 4h1v1h-1zM9 6h3v1H9zM0 9h2v1H0zM3 8h1v2H3zM5 10h2v1H5zM8 8h1v1H8zM10 9h2v2h-2zM13 8h1v1h-1zM15 9h2v1h-2zM18 8h3v1h-3zM19 10h1v2h-1zM16 12h2v1h-2zM8 12h1v2H8zM11 13h2v1h-2zM9 15h1v1H9zM12 16h2v1h-2zM14 14h1v3h-1zM17 15h1v1h-1zM19 14h2v1h-2zM16 18h2v1h-2zM20 17h1v4h-1zM9 18h3v1H9zM13 19h2v2h-2zM10 20h1v1h-1z" />
    </svg>
  );
}

export function MockView({ mock }: { mock: Mock }) {
  switch (mock.kind) {
    case "print":
      return (
        <div className="absolute inset-0 flex flex-col items-center pt-8">
          <div className="w-[72%] h-5 rounded-[10px] bg-[#1E3A5F] shadow-[inset_0_-5px_0_#0E1E33]" />
          <div className="w-[60%] h-[250px] overflow-hidden -mt-1">
            <div className={`${s.slide} ${mono} bg-white rounded-b-[10px] p-4 text-[13px] text-[#0B2545] shadow-[0_16px_30px_-16px_rgba(0,0,0,0.6)]`}>
              <div className="flex justify-between font-bold"><span>{mock.title}</span><span>{mock.tag}</span></div>
              <div className="border-t border-dashed border-[#9FB3CC] my-2.5" />
              {mock.lines.map((l) => (
                <div key={l.a} className="flex justify-between py-0.5"><span>{l.a}</span><span>{l.b}</span></div>
              ))}
              <div className="border-t border-dashed border-[#9FB3CC] my-2.5" />
              <div className="font-bold text-[#0E7A4F]">{mock.total}</div>
            </div>
          </div>
        </div>
      );
    case "scan":
      return (
        <div className="absolute inset-0 flex items-center justify-center gap-5 px-4">
          <div className="relative w-[168px] h-[270px] rounded-[26px] bg-[#0E1E33] p-2 shadow-[0_24px_40px_-20px_rgba(0,0,0,0.8),inset_0_0_0_1px_rgba(255,255,255,0.14)] shrink-0">
            <div className="relative w-full h-full rounded-[20px] bg-white overflow-hidden flex flex-col items-center justify-center gap-2.5">
              <span className="text-xs font-bold text-[#0B2545]">{mock.title}</span>
              <QrArt />
              <span className="text-[11px] text-[#5B6B82]">{mock.tag}</span>
              {/* Scan line: wrapper (12% se 80% tak ki oonchai) transform se chalta hai — `top` badalne se phone ka processor har frame page naapta tha */}
              <span className={`${s.scanl} absolute left-[10%] right-[10%] top-[12%] h-[68%] pointer-events-none`}>
                <span className="absolute inset-x-0 top-0 h-[3px] rounded bg-[#1E6FD9] shadow-[0_0_14px_3px_rgba(30,111,217,0.55)]" />
              </span>
            </div>
          </div>
          <div className={`${s.pop} bg-white rounded-2xl px-3.5 py-3 text-[13px] font-bold text-[#0E7A4F] shadow-[0_18px_30px_-16px_rgba(0,0,0,0.6)]`} style={{ animationDelay: "1s" }}>
            {mock.note}
          </div>
        </div>
      );
    case "board":
      return (
        <div className="absolute inset-0 p-6 flex flex-col gap-3.5">
          <span className="text-sm font-bold text-white">{mock.title}</span>
          <div className="flex-1 grid grid-cols-3 gap-2.5 [perspective:600px]">
            {mock.tiles.map((t, i) => (
              <div
                key={`${t.a}-${i}`}
                className={`${t.flip ? s.tflip : ""} ${TONE[t.tone]} rounded-xl p-2.5 flex flex-col justify-between`}
                style={{ animationDelay: `${(i * 0.4).toFixed(1)}s` }}
              >
                <span className="text-[15px] font-extrabold">{t.a}</span>
                <span className="text-[11px] font-semibold">{t.b}</span>
              </div>
            ))}
          </div>
        </div>
      );
    case "timer":
      return (
        <div className="absolute inset-0 flex items-center justify-center gap-7 p-6">
          <div className="relative w-[150px] h-[150px] shrink-0">
            <svg width="150" height="150" viewBox="0 0 120 120" aria-hidden="true" className="-rotate-90">
              <circle cx="60" cy="60" r="54" fill="none" stroke="rgba(255,255,255,.12)" strokeWidth="8" />
              <circle className={s.dash} cx="60" cy="60" r="54" fill="none" stroke="#7DB8F5" strokeWidth="8" strokeLinecap="round" strokeDasharray="339" />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-white">
              <span className={`${mono} text-[22px] font-bold`}>{mock.big}</span>
              <span className={`${s.live} text-[11px] font-bold text-[#7DB8F5]`}>● RUNNING</span>
            </div>
          </div>
          <div className="flex flex-col gap-2.5 min-w-0">
            <span className="text-sm font-bold text-white">{mock.title}</span>
            {mock.lines.map((l, i) => (
              <span key={l.a} className={`${s.pop} flex justify-between gap-3.5 bg-white/[.08] rounded-[10px] px-3 py-2 text-[13px] text-[#DCE7F5]`} style={{ animationDelay: `${i}s` }}>
                <span>{l.a}</span>
                <b className="text-white">{l.b}</b>
              </span>
            ))}
          </div>
        </div>
      );
    case "chart": {
      const max = Math.max(...mock.bars);
      return (
        <div className="absolute inset-0 p-6 flex flex-col gap-2">
          <span className="text-[13px] font-semibold text-[#8FA6C4]">{mock.title}</span>
          <span className="font-[family-name:var(--font-display)] text-[34px] font-extrabold text-white leading-none">{mock.big}</span>
          <div className="flex-1 flex items-end gap-3 pt-3 border-b border-white/20">
            {mock.bars.map((h, i) => (
              <div
                key={i}
                className={`${s.grow} flex-1 rounded-t-lg rounded-b-sm`}
                style={{ height: `${h}%`, background: h === max ? "#7DB8F5" : "#1E6FD9", animationDelay: `${(i * 0.15).toFixed(2)}s` }}
              />
            ))}
          </div>
          <div className="flex gap-3 text-[11px] text-[#8FA6C4]">
            {DAYS.map((d) => (
              <span key={d} className="flex-1 text-center">{d}</span>
            ))}
          </div>
        </div>
      );
    }
    case "chat":
      return (
        <div className="absolute inset-0 px-6 py-5 flex flex-col gap-2.5 bg-[#0E2A2A]">
          <div className="flex items-center gap-2.5 pb-2 border-b border-white/[.12]">
            <span className="w-[34px] h-[34px] rounded-full bg-[#25D366] inline-flex items-center justify-center text-white font-extrabold text-sm">W</span>
            <span className="text-sm font-bold text-white">{mock.title}</span>
          </div>
          {mock.lines.map((l, i) => (
            <div
              key={l}
              className={`${s.pop} self-start max-w-[84%] bg-[#DCF8C6] text-[#0B2545] rounded-[4px_14px_14px_14px] px-3 py-2 text-[13px] leading-snug shadow-[0_8px_16px_-10px_rgba(0,0,0,0.6)]`}
              style={{ animationDelay: `${(i * 1.2).toFixed(1)}s` }}
            >
              {l}
            </div>
          ))}
        </div>
      );
    case "list":
      return (
        <div className="absolute inset-0 p-6 flex flex-col gap-3">
          <span className="text-sm font-bold text-white">{mock.title}</span>
          {mock.lines.map((l, i) => (
            <div key={l.a} className="flex items-center gap-3 bg-white rounded-2xl px-3.5 py-3">
              <span className={`${s.pop} w-[26px] h-[26px] shrink-0 rounded-full bg-[#16A34A] inline-flex items-center justify-center`} style={{ animationDelay: `${(i * 1.2).toFixed(1)}s` }}>
                <Check className="w-3.5 h-3.5 text-white" strokeWidth={3} aria-hidden="true" />
              </span>
              <span className="flex-1 text-sm font-semibold text-[#0B2545]">{l.a}</span>
              <span className="text-xs text-[#5B6B82]">{l.b}</span>
            </div>
          ))}
        </div>
      );
  }
}
