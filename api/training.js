// Vercel Node.js Function. Only forward portal actions to the configured Apps Script.
module.exports = async function handler(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  const fail=(code,error)=>res.status(code).json({ok:false,error});
  if(req.method!=='POST')return fail(405,'Gunakan POST.');
  const h=req.headers;
  if(!/^application\/json\b/i.test(h['content-type']||'')||
      (h.origin && h.origin!=='https://'+h.host)||
      (h['sec-fetch-site'] && h['sec-fetch-site']!=='same-origin'))return fail(403,'Permintaan ditolak.');
  const url=process.env.APPS_SCRIPT_URL?.trim(),key=process.env.TRAINING_KEY?.trim();
  if(!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url||'')||!/^[a-f0-9]{64}$/.test(key||''))return fail(503,'Admin perlu memeriksa konfigurasi Vercel.');
  const input=req.body;
  if(!input||typeof input!=='object'||!['login','logout','password','home','media','done','sync','material','saveUser','deleteUser'].includes(input.action)||JSON.stringify(input).length>4096)return fail(400,'Data tidak valid.');
  const cookie=(token,ttl)=>res.setHeader('Set-Cookie','__Host-evsession='+token+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age='+ttl);
  const token=(h.cookie||'').match(/(?:^|;\s*)__Host-evsession=([a-f0-9]{64})(?:;|$)/)?.[1]||'';
  if(input.action==='logout')cookie('',0);
  if(!token&&input.action!=='login')return fail(401,'SESI');
  try{
    const r=await fetch(url,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({...input,key,token}),redirect:'follow',signal:AbortSignal.timeout(80000)});
    if(!r.ok)throw Error();
    const out=await r.json();
    if(out.ok&&input.action==='login'){
      if(!/^[a-f0-9]{64}$/.test(out.data?.token||''))throw Error();
      cookie(out.data.token,14400);
      out.data.token='active';
    }
    if(out.error==='SESI'||(out.ok&&input.action==='password'))cookie('',0);
    return res.status(200).json(out);
  }catch{return fail(502,'Periksa deployment Apps Script dan akses Web app.')}
};
