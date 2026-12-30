// EV Academy v2 — Vercel Node.js Function. Location in repository: api/training.js
// Keep TRAINING_KEY in Vercel's server-side environment, never in this file.
'use strict';
const DEFAULT_APP = 'https://script.google.com/macros/s/AKfycbw66xG03dNHUle1UrNszezqtMie1pL_iKjJT1baJrL51SBWr7rc6GKSiYJ7n6px2Xrbaw/exec';
const ACTIONS = new Set(['login','logout','password','home','media','done','sync','material','saveUser','deleteUser']);
function configuration() {
  const url = process.env.APPS_SCRIPT_URL?.trim() || DEFAULT_APP;
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url))
    return {issue:'U01 · Format APPS_SCRIPT_URL salah. Gunakan URL Web app yang berakhir /exec.'};
  let key = process.env.TRAINING_KEY?.trim();
  if (!key) return {issue:'K01 · TRAINING_KEY belum terbaca pada deployment ini. Cek Production dan deploy ulang.'};
  // Accept paste artifacts, but never substitute a fallback credential.
  key = key.replace(/^[\u200B-\u200D\uFEFF]+|[\u200B-\u200D\uFEFF]+$/gu,'').trim();
  if ((key.startsWith('"') && key.endsWith('"')) || (key.startsWith("'") && key.endsWith("'")))
    key = key.slice(1,-1).trim();
  if (!/^[0-9a-f]{64}$/.test(key))
    return {issue:'K02 · Format TRAINING_KEY tidak sesuai. Salin ulang hanya kolom Value dari Script Properties.'};
  return {key,url};
}
module.exports = async function handler(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  const fail=(status,error)=>res.status(status).json({ok:false,error});
  const cfg=configuration();
  // This read-only check never contacts Google or displays credentials.
  if (req.method==='GET') {
    return res.status(cfg.issue?503:200).json({
      version:'EV Academy v2',
      status:cfg.issue || 'OK · Format konfigurasi Vercel valid. Silakan uji login untuk memastikan koneksi ke Google.'
    });
  }
  if(req.method!=='POST')return fail(405,'Gunakan POST.');
  const h=req.headers;
  if(!/^application\/json\b/i.test(h['content-type']||'')||
     (h.origin && h.origin!=='https://'+h.host)||
     (h['sec-fetch-site'] && h['sec-fetch-site']!=='same-origin'))return fail(403,'Permintaan ditolak.');
  if(cfg.issue)return fail(503,cfg.issue);
  const input=req.body;
  if(!input||!ACTIONS.has(input.action)||JSON.stringify(input).length>4096)return fail(400,'Data tidak valid.');
  const cookie=(value,ttl)=>res.setHeader('Set-Cookie','__Host-evsession='+value+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age='+ttl);
  const token=(h.cookie||'').match(/(?:^|;\s*)__Host-evsession=([a-f0-9]{64})(?:;|$)/)?.[1]||'';
  if(input.action==='logout')cookie('',0);
  if(!token&&input.action!=='login')return fail(401,'SESI');
  try {
    const r=await fetch(cfg.url,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},
      body:JSON.stringify({...input,key:cfg.key,token}),redirect:'follow',signal:AbortSignal.timeout(80000)});
    if(!r.ok)return fail(502,'G01 · Web app Google gagal merespons. Cek URL dan akses deployment Apps Script.');
    const out=await r.json();
    if(typeof out?.ok!=='boolean')throw Error();
    if(out.error==='Kunci aplikasi tidak cocok.')return fail(503,'K03 · Google menolak kunci. Samakan TRAINING_KEY dengan Script Properties dari proyek yang di-deploy.');
    if(out.ok&&input.action==='login'){
      if(!/^[a-f0-9]{64}$/.test(out.data?.token||''))throw Error();
      cookie(out.data.token,14400);
      out.data.token='active';
    }
    if(out.error==='SESI'||(out.ok&&input.action==='password'))cookie('',0);
    return res.status(200).json(out);
  }catch{return fail(502,'G02 · Respons Google tidak terbaca. Cek deployment Web app dan izin akses Apps Script.')}
};
