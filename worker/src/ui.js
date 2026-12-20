export const theme = `
:root{
  color-scheme:dark;
  --bg:#0b0d15; --fg:#f6f7ff; --hint:#a2a8c0; --card:#161925;
  --accent:#abb7ff; --on:#11162e; --up:#61deb9; --down:#ff879b;
  --line:#ffffff12; --inset:#202435;
}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
body{
  background:radial-gradient(ellipse 500px 320px at 85% 0,#7162ef24,transparent) no-repeat var(--bg);
  color:var(--fg);max-width:680px;margin:auto;
  padding:0 16px calc(30px + env(safe-area-inset-bottom));
  font:15px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif;
  font-variant-numeric:tabular-nums;-webkit-font-smoothing:antialiased
}
button,select,input{font-family:inherit}
button,select,a{cursor:pointer;touch-action:manipulation}
button,.brand a,select{transition:background-color .2s,color .2s,transform .15s}
.brand svg{filter:drop-shadow(0 3px 9px #728aff66);animation:gemIntro .7s ease-out}
@keyframes gemIntro{from{transform:translateY(-5px) rotate(-18deg) scale(.8);opacity:0}}
button:active,.brand a:active{transform:scale(.97)}
:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
[hidden]{display:none!important}
.brand{display:flex;align-items:center;gap:9px;padding:18px 0 22px;font-size:17px;font-weight:700;letter-spacing:-.55px}
.brand a{color:inherit;text-decoration:none;display:inline-flex;gap:8px;align-items:center}
.brand svg{width:29px;height:29px}
.brand .plan{margin-left:auto;font-size:12px;font-weight:600;color:#c1caff;letter-spacing:0;background:#949dff17;padding:7px 12px;border-radius:30px;border:1px solid #a5b1ff30}
h1,h2,h3{letter-spacing:-.035em;line-height:1.18}
h1{font-size:clamp(27px,7vw,33px);margin:0 0 18px}
.note{color:var(--hint);font-size:13px;margin-top:12px}
@media(prefers-reduced-motion:reduce){
  *,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}
}
`;
export const brand = `<div class="brand"><a href="/app" aria-label="NFT Tracker, коллекции">
<svg viewBox="0 0 32 32" aria-hidden="true"><path fill="#dfe7ff" d="M1 12 9 4h14l8 8-15 17Z"/>
<path fill="#94aaff" d="M1 12h30L16 29Z"/><path fill="#5d69e8" d="M9 12h14l-7 17Z"/>
<path fill="#fff" d="m9 12 7-8 7 8Z"/><path fill="#808fff" d="M1 12 9 4v8Zm30 0-8-8v8Z"/></svg>
NFT Tracker</a><a class="plan" href="/tariff">Premium</a></div>`;
