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
:root{--accent:#77ccff;--on:#031e35;--card:#131d2b;--bg:#08111d;--inset:#1c2a3c;--hint:#a3b6ce;--line:#c5e1ff1a}
body{background:radial-gradient(ellipse 500px 360px at 85% 0,#0067a733,transparent) no-repeat var(--bg)}
.brand{padding:16px 2px}.brand svg{filter:hue-rotate(-28deg)}.brand .plan{color:#a7dfff;background:#5ab7ff15;border-color:#72c6ff32}

:root{--surface:linear-gradient(147deg,#182a40,#101d2e 80%);--raised:linear-gradient(130deg,#204769,#132941);--action:linear-gradient(115deg,#89e3ff,#60bfff);--radius:20px}
body{padding-top:var(--tg-content-safe-area-inset-top,0px)}
body :is(.ptrade,.pcompare,.pcheckout,.nlock,.ncard,.nform,.ngraph,.bc,.nest,.nhero,.chart,.coin,.stats div,.sale,#converter,#list,.tmRule,#tmRows article,main form,main article){
 background:var(--surface);border:1px solid var(--line);border-radius:var(--radius);box-shadow:0 6px 20px #0000000c}
body :is(.nsum,.cover,#market){background:var(--raised);border:1px solid #80d5ff33;border-radius:var(--radius)}
body :is(.nadd,.buy,main form>button,#tmSave.fill,#tmTrack){background:var(--action);color:var(--on);border:0;border-radius:15px;min-height:48px;font-weight:700}
body :is(.nsub,.bsub,.note,.tmSub,small){line-height:1.45}
body :is(.hero h1,.bv h2,.nv h2,main h1,.pcard h1){letter-spacing:-.045em;font-weight:740}
body :is(.brand .plan,.pr tr .g,.pr thead th:last-child,main strong){color:var(--accent)}
body .brand{padding-bottom:15px}
body .brand svg{filter:hue-rotate(-28deg) drop-shadow(0 3px 8px #46baff55)}
body .brand .plan{border-color:#72c6ff32;background:#5ab7ff15}
body .hero:has(h1[hidden]):has(#backTop[hidden]){margin:0}
body :is(.av,.nimg,.bc .bh img){background:radial-gradient(ellipse,#68c7ff18,transparent 72%)}
body :is(button,input,select):focus-visible{outline:2px solid var(--accent);outline-offset:2px}
@media(prefers-reduced-motion:reduce){
  *,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}
}
`;
export const brand = `<div class="brand"><a href="/app" aria-label="NFT Tracker, маркет">
<svg viewBox="0 0 32 32" aria-hidden="true"><path fill="#dfe7ff" d="M1 12 9 4h14l8 8-15 17Z"/>
<path fill="#94aaff" d="M1 12h30L16 29Z"/><path fill="#5d69e8" d="M9 12h14l-7 17Z"/>
<path fill="#fff" d="m9 12 7-8 7 8Z"/><path fill="#808fff" d="M1 12 9 4v8Zm30 0-8-8v8Z"/></svg>
NFT Tracker</a><a class="plan" href="/tariff">Premium</a></div>`;
