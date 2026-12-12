// Synchronized with the server-rendered Industries document, eliminating stale shared CSS.
export const industryPageStyles = `
/* Dedicated industries directory: editorial photography and industry-specific workflows. */
.ml-industries-page:has(.ml-container){background:#faf9f6;color:#12243e}
.ml-industries-header{border-bottom:0;max-width:1640px;padding-inline:clamp(20px,3vw,52px)}
.ml-industries-header .ml-brand{font-size:33px;color:#111216}
.ml-industries-header nav a[aria-current=page]{color:#1745ed}
.ml-industries-main{max-width:1640px;padding-inline:clamp(20px,3vw,52px);padding-top:12px}
.mi-hero{box-sizing:border-box;display:grid;grid-template-columns:minmax(0,.88fr) minmax(0,1.12fr);align-items:center;gap:clamp(25px,4vw,65px);padding:clamp(28px,4.3vw,70px);border-radius:24px;background:radial-gradient(ellipse at 85% 30%,#1e52a0 0,transparent 62%),linear-gradient(115deg,#081a36,#112c57 70%,#143a75);color:#fff;overflow:hidden}
.mi-eyebrow{color:#b9d7ff;font-size:11px;letter-spacing:1.7px;font-weight:750}.mi-eyebrow:before{content:"";display:inline-block;width:7px;height:7px;border-radius:50%;background:#51a9ff;margin-right:8px}
.mi-hero h1{font:600 clamp(40px,4.8vw,76px)/1.04 Georgia,serif;letter-spacing:-.049em;margin:18px 0 22px}.mi-hero h1 em{color:#79bcff;font-style:normal}
.mi-hero-copy>p{color:#d7e5f8;font-size:clamp(17px,1.45vw,22px);line-height:1.55;margin:0 0 25px;max-width:550px}
.mi-hero .ml-button{background:#277dff;padding:15px 20px;border:1px solid #549cff}
.mi-text-link{display:inline-flex;align-items:center;padding:10px;color:#fff;font-weight:650;text-decoration:none;font-size:14px}.mi-text-link:hover{text-decoration:underline}
.mi-hero-sub{font-size:11px;color:#aec7e7;margin-top:22px}
.mi-mosaic{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));grid-auto-rows:1fr;gap:7px;min-width:0;padding:7px;background:#071b3966;border:1px solid #a1c0ea30;border-radius:16px;box-shadow:0 18px 60px #04122740}
.mi-mosaic-item{display:block;position:relative;overflow:hidden;border-radius:7px;aspect-ratio:1.28;min-width:0;isolation:isolate;background:#14335c}
.mi-mosaic-item img{height:100%;width:100%;object-fit:cover;position:absolute;inset:0;transition:transform .25s ease,filter .25s ease}
.mi-mosaic-item span{position:absolute;inset:auto 0 0;padding:18px 6px 7px;font-size:clamp(9px,.9vw,12px);line-height:1.15;color:#fff;font-weight:700;background:linear-gradient(transparent,#06152eea);opacity:0;transition:opacity .2s;text-align:center}
.mi-mosaic-item:hover img,.mi-mosaic-item:focus-visible img{transform:scale(1.045);filter:brightness(.9)}
.mi-mosaic-item:hover span,.mi-mosaic-item:focus-visible span{opacity:1}
.mi-mosaic-item:focus-visible{outline:2px solid #a7d8ff;outline-offset:2px;z-index:2}
.mi-intro{text-align:center;max-width:800px;margin:clamp(38px,5vw,75px) auto 30px;scroll-margin-top:20px}
.mi-intro h2,.mi-kai h2{font:600 clamp(32px,3.9vw,55px)/1.1 Georgia,serif;letter-spacing:-.04em;margin:12px 0;color:#102443}.mi-intro p,.mi-kai p{font-size:17px;color:#54647b;line-height:1.6;margin:0}
.mi-directory{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px}
.mi-card{min-width:0;display:flex;flex-direction:column;background:white;border:1px solid #dce3ee;border-radius:16px;overflow:hidden;box-shadow:0 5px 20px #152e5010}
.mi-photo{position:relative;display:block;overflow:hidden;aspect-ratio:1.6;background:#e2e8f2;isolation:isolate}
.mi-photo img{width:100%;height:100%;object-fit:cover;display:block;transition:transform .35s}.mi-photo:hover img{transform:scale(1.035)}
.mi-category{position:absolute;bottom:14px;left:15px;right:auto;max-width:calc(100% - 30px);box-sizing:border-box;font-size:10px;font-weight:750;text-transform:uppercase;letter-spacing:.7px;border-radius:6px;padding:8px 10px;background:#10264de8;color:#fff;box-shadow:0 3px 10px #0003}
.mi-card-body{display:flex;flex-direction:column;align-items:flex-start;padding:25px;flex:1}
.mi-card h3{font-size:23px;color:#152b4a;letter-spacing:-.5px;margin:0 0 11px;line-height:1.2}.mi-card p{font-size:14px;color:#52647c;line-height:1.6;margin:0 0 16px}
.mi-card ul{display:flex;flex-wrap:wrap;gap:7px;padding:0;margin:0 0 22px;list-style:none}
.mi-card li{background:#edf4ff;color:#25528f;padding:5px 9px;border-radius:5px;font-size:11px;font-weight:600}
.mi-card-martial-arts li,.mi-card-fitness-wellness li,.mi-card-gymnastics li{background:#e0f4ed;color:#196747}.mi-card-real-estate li{background:#fff0d9;color:#88551c}.mi-card-insurance li{background:#f5e8e1;color:#885137}.mi-card-professional-services li{background:#f0e9fb;color:#624492}.mi-card-small-business li{background:#fbe9d9;color:#995321}.mi-card-public-sector li{background:#e5eff2;color:#356a78}
.mi-card-link{display:flex;gap:9px;align-items:center;margin-top:auto;color:#1458cd;font-size:14px;font-weight:700;text-decoration:none}.mi-card-link:hover{text-decoration:underline}.mi-card-link span{font-size:20px;line-height:1}
.mi-card-martial-arts{grid-column:span 2;display:grid;grid-template-columns:1.08fr 1fr}.mi-card-martial-arts .mi-photo{aspect-ratio:auto;min-height:310px}.mi-card-martial-arts .mi-photo img{position:absolute;inset:0}.mi-card-martial-arts .mi-card-body{justify-content:center;padding:clamp(23px,3vw,42px)}.mi-card-martial-arts h3{font:600 clamp(28px,3vw,42px)/1.15 Georgia,serif}.mi-card-martial-arts .mi-card-link{margin-top:5px}
.mi-waiver{display:grid;grid-template-columns:1fr 1fr;align-items:stretch;overflow:hidden;margin-top:45px;border-radius:18px;background:#102b54;color:#fff;min-height:330px}
.mi-waiver-photo{background:url('/industry-images/recreation-waivers.webp') center/cover no-repeat;min-height:300px}.mi-waiver>div:last-child{padding:clamp(25px,4vw,55px)}.mi-waiver h2{font:600 clamp(31px,3.4vw,50px)/1.12 Georgia,serif;letter-spacing:-.04em;margin:13px 0}.mi-waiver p{color:#d6e3f6;font-size:16px;line-height:1.6;margin:0 0 20px}
.mi-kai{display:grid;grid-template-columns:minmax(0,.45fr) minmax(0,1fr);align-items:center;gap:clamp(25px,4vw,50px);background:#fff;border:1px solid #dce3ee;border-radius:18px;overflow:hidden;padding:25px;margin-top:24px}
.mi-kai-mark{display:grid;overflow:hidden;place-items:center;min-height:205px;background:radial-gradient(ellipse at 50% 45%,#2267ae,#102b54);border-radius:12px}.mi-kai-mark img{width:100%;height:auto;max-height:260px;object-fit:contain}.mi-kai h2{font-size:clamp(28px,3vw,43px)}.mi-kai p{margin-bottom:18px;font-size:15px}.mi-kai small{display:block;color:#63748c;font-size:11px;margin-top:10px}
.ml-industries-page .ml-photo-note{margin-top:20px}
@media(max-width:1050px){.mi-hero{padding:35px;gap:25px}.mi-directory{grid-template-columns:repeat(2,minmax(0,1fr))}.mi-card-martial-arts{grid-column:1/-1}.ml-industries-header nav{gap:14px}}
@media(max-width:760px){.mi-hero{grid-template-columns:1fr;gap:25px}.mi-hero h1{font-size:clamp(40px,8vw,66px)}.mi-waiver{grid-template-columns:1fr}.mi-waiver-photo{min-height:220px}.mi-kai{grid-template-columns:1fr;gap:20px}.mi-kai-mark{min-height:180px}.mi-kai-mark img{max-height:210px}.ml-industries-header .ml-brand{font-size:27px}}
@media(max-width:540px){.ml-industries-main{padding-inline:16px;padding-top:6px}.ml-industries-header{padding-inline:16px}.ml-industries-header nav{row-gap:8px;column-gap:11px;justify-content:flex-start}.mi-hero{padding:24px 20px;border-radius:15px}.mi-hero h1{font-size:clamp(39px,9.5vw,52px);margin:15px 0}.mi-hero-copy>p{font-size:16px}.mi-hero .ml-actions{flex-direction:column}.mi-text-link{justify-content:center;border:1px solid #5575a6;border-radius:8px}.mi-hero-sub{line-height:1.4}.mi-mosaic{gap:4px;padding:4px;border-radius:10px}.mi-mosaic-item{border-radius:4px}.mi-mosaic-item span{font-size:9px;padding:12px 3px 4px}.mi-directory{grid-template-columns:1fr;gap:13px}.mi-intro{text-align:left;margin-bottom:20px}.mi-intro p{font-size:15px}.mi-card-martial-arts{grid-column:auto;display:flex}.mi-card-martial-arts .mi-photo{min-height:0;aspect-ratio:1.6}.mi-card-body,.mi-card-martial-arts .mi-card-body{padding:21px}.mi-card-martial-arts h3{font:700 23px/1.2 system-ui,sans-serif}.mi-waiver{margin-top:25px}.mi-waiver-photo{min-height:190px}.mi-kai{padding:15px}}
@media(prefers-reduced-motion:reduce){.mi-photo img,.mi-mosaic-item img,.mi-mosaic-item span{transition:none}}

.mi-directory-nav{display:flex;justify-content:center;gap:12px;flex-wrap:wrap;margin:20px auto 35px}
.mi-group{scroll-margin-top:22px;margin:0 0 45px}
.mi-group-heading{margin:0 0 20px}.mi-group-heading h2{font:600 clamp(27px,3.4vw,43px)/1.15 Georgia,serif;letter-spacing:-.035em;color:#102443;margin:8px 0}.mi-group-heading p{font-size:15px;color:#54647b;margin:0}
.mi-card-dance-studios li,.mi-card-cheerleading li{background:#f0e9fb;color:#624492}.mi-card-swim-schools li,.mi-card-climbing-centers li{background:#e5eff2;color:#356a78}.mi-card-summer-camps li,.mi-card-trampoline-parks li,.mi-card-skating-rinks li{background:#fff1dc;color:#8a581d}
@media(max-width:540px){.mi-directory-nav{justify-content:stretch;margin:16px 0 28px;gap:8px}.mi-directory-nav a{width:100%}.mi-group{margin-bottom:28px}}
`;
