'use strict';
const $=id=>document.getElementById(id),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const opts=(items,value)=>items.map(s=>'<option '+(s===value?'selected':'')+'>'+esc(s)+'</option>').join('');
const safeLink=(href,text)=>'<a target="_blank" rel="noopener noreferrer" href="'+esc(href)+'">'+esc(text)+'</a>';
let token=sessionStorage.getItem('ev-session')||'',state,tab='Materi',timer,idle,version=0;
const box=$('box'),viewer=$('viewer'),isAdmin=()=>state?.me.role==='Admin';
const notify=msg=>{clearTimeout(timer);$('toast').hidden=false;$('toast').textContent=msg;timer=setTimeout(()=>$('toast').hidden=true,4500)};
function clearSession(msg=''){
 ++version;sessionStorage.removeItem('ev-session');token='';state=null;tab='Materi';clearTimeout(idle);
 viewer.close();box.close();box.innerHTML='';$('portal').hidden=true;$('login').hidden=false;$('sign').reset();$('warning').textContent=msg;
 for(const id of ['list','tabs','profile','manage','summary','model','status'])$(id).replaceChildren();
}
async function api(action,p={}){
 const url='./api/training';
 let r;const v=version;
 try{const res=await fetch(url,{method:'POST',credentials:'same-origin',redirect:'follow',headers:{'Content-Type':'application/json'},body:JSON.stringify({...p,action,token}),signal:AbortSignal.timeout(90000)});r=await res.json()}catch{throw Error('Gagal menghubungi server. Periksa koneksi dan pengaturan web app.')}
 if(v!==version)throw Error('Sesi berubah.');
 if(!r.ok){if(r.error==='SESI'){clearSession('Sesi berakhir. Silakan masuk kembali.');throw Error('Sesi berakhir.')}throw Error(r.error||'Permintaan gagal.')}
 if(r.data?.must&&action!=='login'){changePassword(true);throw Error('Ganti password terlebih dahulu.')}
 return r.data;
}
function showErr(e){
 if(box.open&&box.querySelector('.err'))box.querySelector('.err').textContent=e.message;
 else if(viewer.open)$('readerError').textContent=e.message;
 else if(!$('login').hidden)$('warning').textContent=e.message;
 else notify(e.message)
}
async function busy(btn,fn){
 if(btn?.disabled)return;const saved=btn?.textContent;
 if(btn){btn.disabled=true;btn.textContent='Tunggu…'}
 try{await fn()}catch(e){showErr(e)}finally{if(btn){btn.disabled=false;btn.textContent=saved}}
}
$('show').onclick=()=>{let i=$('sign').elements.pass;i.type=i.type==='password'?'text':'password';$('show').textContent=i.type==='text'?'Tutup':'Lihat'};
$('sign').onsubmit=e=>{e.preventDefault();$('warning').textContent='';busy(e.target.querySelector('.primary'),async()=>{
 const a=await api('login',Object.fromEntries(new FormData(e.target)));e.target.elements.pass.value='';e.target.elements.pass.type='password';$('show').textContent='Lihat';token=a.token;sessionStorage.setItem('ev-session',token);startTimeout();
 if(a.must)changePassword(true);else await home(true)
})};
function startTimeout(){clearTimeout(idle);idle=setTimeout(()=>clearSession('Sesi berakhir. Silakan masuk kembali.'),14400000)}
function logout(){api('logout').catch(()=>{});clearSession()}
function modal(title,body,submit,save='Simpan',required=false){
 box.oncancel=required?e=>{e.preventDefault();logout()}:null;
 box.innerHTML='<div class="row"><h2>'+esc(title)+'</h2><button id="closeBox">'+(required?'Keluar':'Tutup')+'</button></div><form>'+body+'<span role="alert" class="err"></span>'+(submit?'<button class="primary wide">'+esc(save)+'</button>':'')+'</form>';
 $('closeBox').onclick=()=>required?logout():box.close();
 box.querySelector('form').onsubmit=e=>{e.preventDefault();if(submit)busy(e.target.querySelector('.primary'),()=>submit(Object.fromEntries(new FormData(e.target))))};
 if(!box.open)box.showModal()
}
const field=(label,name,value='',attrs='required')=>'<label>'+label+'<input name="'+name+'" value="'+esc(value)+'" '+attrs+'></label>';
const choice=(title,key,items,selected)=>'<label>'+title+'<select name="'+key+'">'+opts(items,selected)+'</select></label>';
const pw='type="password" minlength="12" maxlength="72" autocomplete="new-password"';
function changePassword(must=false){
 modal('Ganti password',(must?'<p>Buat password pribadi sebelum membuka materi.</p>':'')+field('Password sekarang','old','','type="password" autocomplete="current-password" required')+field('Password baru (minimal 12 karakter)','pass','',pw+' required')+field('Ulangi password baru','again','',pw+' required'),async x=>{
 if(x.pass!==x.again)throw Error('Password baru tidak sama.');await api('password',{old:x.old,pass:x.pass});clearSession('Password berhasil diubah. Masuk dengan password baru.')
 },'Ganti password',must)
}
$('profile').onclick=()=>{modal(state.me.name,'<p>'+esc(state.me.user)+' · '+esc(state.me.role)+'</p><button type="button" id="pw" class="wide">Ganti password</button><button type="button" class="wide danger" id="out">Keluar</button>');$('pw').onclick=()=>changePassword();$('out').onclick=logout};
function account(a={}){
 let self=a.id===state.me.id;
 modal(a.id?'Edit akun':'Tambah akun',field('Username','user',a.user,'required maxlength="40" autocapitalize="none" pattern="[a-zA-Z][a-zA-Z0-9._\\-]{2,39}"')+field('Nama','name',a.name,'required maxlength="90"')+choice('Peran','role',self?['Admin']:['Peserta','Admin'],a.role)+choice('Status','status',self?['Aktif']:['Aktif','Nonaktif'],a.status)+(self?'':field(a.id?'Reset password (kosongkan jika tetap)':'Password sementara (min. 12 karakter)','pass','',pw+(a.id?'':' required'))),
 async x=>{await api('saveUser',{...x,id:a.id});box.close();await home();notify('Akun disimpan.')})
}
function deleteUser(a){
 modal('Hapus akun?','<p>Akun <b>'+esc(a.user)+'</b> dan semua progresnya akan dihapus. Pilih Nonaktif di menu Edit jika progres perlu disimpan.</p>',async()=>{await api('deleteUser',{id:a.id});box.close();await home();notify('Akun dihapus.')},'Hapus permanen')
}
function material(d={}){
 modal(d.id?'Edit materi':'Tambah video YouTube',(!d.id?field('Link YouTube','url','','type="url" required'):'')+field('Judul materi','title',d.title,'required maxlength="180"')+field('Model charger','model',d.model||'Umum','required maxlength="80"')+choice('Topik','topic',state.topics,d.topic)+choice('Status','status',['Draf','Aktif','Arsip'],d.status),async x=>{
 if(!d.id){const u=new URL(x.url),host=u.hostname.replace(/^(www\.|m\.)/,'');if(host==='youtu.be')x.yt=u.pathname.slice(1).split('/')[0];else if(host==='youtube.com')x.yt=u.searchParams.get('v')||u.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]+)/)?.[1];if(!/^[\w-]{11}$/.test(x.yt||''))throw Error('Link YouTube tidak valid.');delete x.url}
 await api('material',{...x,id:d.id,rev:d.rev});box.close();await home();notify('Materi disimpan.')
 })
}
async function home(reset=false){
 state=await api('home');$('login').hidden=true;$('portal').hidden=false;$('profile').textContent=state.me.user;
 if(!isAdmin()&&tab==='Akun')tab='Materi';page(reset)
}
$('reload').onclick=e=>busy(e.currentTarget,()=>home());
function page(reset=true){
 const people=tab==='Akun',admin=isAdmin(),active=state.docs.filter(d=>d.status==='Aktif'),done=active.filter(d=>d.done).length;
 $('title').textContent=people?'Kelola akun':tab==='Materi'?'Training EV Charging':tab;
 $('role').textContent=state.me.role.toUpperCase();$('summary').textContent=people?state.users.length+' akun terdaftar':done+' dari '+active.length+' materi aktif selesai';
 $('progress').hidden=people;$('progress').max=active.length||1;$('progress').value=done;
 $('tabs').innerHTML=['Materi','Maintenance','Troubleshooting','Video',...(admin?['Akun']:[])].map(t=>'<button class="'+(tab===t?'active':'')+'">'+t+'</button>').join('');
 $('tabs').onclick=e=>{if(e.target.tagName==='BUTTON'){tab=e.target.textContent;page()}};
 $('manage').innerHTML=!admin?'':people?'<button class="primary" id="add">Tambah akun</button>':'<button id="sync" class="primary">Sinkronkan</button><button id="yt">Tambah video</button>'+safeLink(state.pdf,'Folder PDF')+safeLink(state.video,'Folder video');
 if(admin&&people)$('add').onclick=()=>account();
 if(admin&&!people){$('yt').onclick=()=>material();$('sync').onclick=e=>busy(e.currentTarget,async()=>{let m=await api('sync');await home(true);notify(m)})}
 if(reset)$('search').value='';$('search').placeholder=people?'Cari nama atau username':'Cari judul, topik, atau model';
 $('model').innerHTML=opts(people?['Semua peran','Admin','Peserta']:['Semua model',...new Set(state.docs.map(d=>d.model))],reset?'':$('model').value);
 $('status').innerHTML=opts(people?['Semua status','Aktif','Nonaktif']:['Semua status','Belum selesai','Selesai',...(admin?['Draf','Aktif','Arsip']:[])],reset?'':$('status').value);
 render();
}
function render(){
 const q=$('search').value.trim().toLowerCase(),filter=$('model').selectedIndex>0?$('model').value:'',status=$('status').selectedIndex>0?$('status').value:'',people=tab==='Akun';
 const results=(people?state.users:state.docs).filter(a=>{
 if(tab==='Video'&&a.kind==='pdf'||tab==='Maintenance'&&!/maintenance/i.test(a.topic)||tab==='Troubleshooting'&&a.topic!=='Troubleshooting')return false;
 if(filter&&(people?a.role:a.model)!==filter)return false;
 if(status&&status!==(a.done?'Selesai':'Belum selesai')&&status!==a.status)return false;
 return (people?[a.user,a.name]:[a.model,a.topic,a.title]).join(' ').toLowerCase().includes(q)
 });
 $('count').textContent=results.length+(people?' akun':' materi');
 $('list').innerHTML=results.map((a,i)=>people?
 '<article><div class="row"><span class="tag">'+esc(a.role)+'</span>'+esc(a.status)+'</div><h3>'+esc(a.name)+'</h3><p>'+esc(a.user)+'</p><div class="actions"><button data-i="'+i+'">Edit akun</button>'+(a.id===state.me.id?'':'<button class="danger" data-i="'+i+'">Hapus</button>')+'</div></article>':
 '<article><div class="row"><span class="tag '+(a.kind==='pdf'?'':'vid')+'">'+(a.kind==='pdf'?'PDF':a.kind==='video'?'MP4':'YouTube')+(a.mb?' · '+esc(a.mb)+' MB':'')+'</span>'+esc(a.status==='Aktif'?(a.done?'✓ Selesai':'Belum selesai'):a.status)+'</div><h3>'+esc(a.title)+'</h3><p>'+esc(a.model)+' · '+esc(a.topic)+'</p><div class="actions"><button class="primary" data-i="'+i+'">'+(a.kind==='pdf'?'Baca PDF':'Putar video')+'</button>'+(isAdmin()?'<button data-i="'+i+'">Edit</button>':'')+'</div></article>').join('')||'<div class="empty"><img src="station.svg" alt=""><h3>'+(q||filter||status?'Tidak ada hasil yang cocok':'Belum ada materi di sini')+'</h3><p>'+(q||filter||status?'Coba kata kunci lain atau hapus filter.':isAdmin()?'Unggah file ke folder PDF atau video, lalu pilih Sinkronkan.':'Materi akan muncul setelah admin menerbitkannya.')+'</p><button id="reset">Tampilkan semua</button></div>';
 $('list').onclick=e=>{
 let b=e.target.closest('button');if(!b)return;if(b.id==='reset'){tab=people?'Akun':'Materi';return page()}
 let a=results[+b.dataset.i];if(!a)return;
 if(people)return b.textContent==='Hapus'?deleteUser(a):account(a);
 if(b.textContent==='Edit')return material(a);
 openMedia(a).catch(showErr);
 }
}
$('search').oninput=render;$('model').onchange=$('status').onchange=render;
let generation=0,pdf,blobURL,task,resize;
viewer.onclose=()=>{generation++;clearTimeout(resize);task?.cancel();pdf?.destroy();pdf=null;task=null;if(blobURL)URL.revokeObjectURL(blobURL);blobURL=null;$('reader').replaceChildren()};
async function openMedia(a){
 const gen=++generation,live=()=>gen===generation&&viewer.open;
 $('reader').innerHTML='<div class="row"><strong>'+esc(a.title)+'</strong><button id="closeView">Tutup</button></div><div id="canvas"><p id="load">Membuka materi…</p></div><span class="err" id="readerError" role="alert"></span><div class="bar" id="bar"><button class="primary" hidden id="done">'+(a.done?'Batalkan selesai':'Tandai selesai')+'</button></div>';
 viewer.showModal();$('closeView').onclick=()=>viewer.close();
 $('done').onclick=e=>busy(e.currentTarget,async()=>{await api('done',{id:a.id,rev:a.rev,done:!a.done});if(live()){viewer.close();a.done=!a.done;page(false);notify('Progres tersimpan.')}});
 const area=$('canvas');
 if(a.kind==='youtube'){
 const key=a.id.slice(3);if(!/^[\w-]{11}$/.test(key))throw Error('ID video salah.');
 area.innerHTML='<iframe title="Video panduan" referrerpolicy="strict-origin-when-cross-origin" allow="fullscreen; picture-in-picture" allowfullscreen src="https://www.youtube-nocookie.com/embed/'+key+'"></iframe>';
 $('bar').insertAdjacentHTML('afterbegin',safeLink('https://www.youtube.com/watch?v='+key,'Buka YouTube'));$('done').hidden=false;return;
 }
 let bytes,at=0;
 do{
 const r=await api('media',{id:a.id,rev:a.rev,at});if(!live())return;
 if(r.external){if(!/^https:\/\/drive\.google\.com\//.test(r.external))throw Error('Link tidak valid.');area.innerHTML='<p>File lebih dari 64 MB. Buka di Google Drive dengan akun Google yang memiliki akses.</p>'+safeLink(r.external,'Buka di Drive');$('done').hidden=false;return}
 if(!bytes)bytes=new Uint8Array(r.size);const raw=atob(r.data);
 if(!raw.length||r.size!==bytes.length)throw Error('File berubah. Buka kembali materi.');
 for(let i=0;i<raw.length;i++)bytes[at+i]=raw.charCodeAt(i);at+=raw.length;
 $('load').textContent='Memuat '+Math.round(100*at/bytes.length)+'%';
 }while(at<bytes.length);
 blobURL=URL.createObjectURL(new Blob([bytes],{type:a.kind==='pdf'?'application/pdf':'video/mp4'}));
 if(a.kind==='video'){
 area.innerHTML='<video controls playsinline preload="metadata"></video>';const v=area.firstChild;
 v.onerror=()=>{$('readerError').textContent='Format video tidak didukung perangkat ini.'};v.src=blobURL;$('done').hidden=false;return;
 }
 try{
 const lib=await import('./vendor/pdf.min.mjs');if(!live())return;
 lib.GlobalWorkerOptions.workerSrc=new URL('vendor/pdf.worker.min.mjs',document.baseURI).href;
 const doc=await lib.getDocument({data:bytes,wasmUrl:new URL('vendor/wasm/',document.baseURI).href,standardFontDataUrl:new URL('vendor/standard_fonts/',document.baseURI).href,cMapUrl:new URL('vendor/cmaps/',document.baseURI).href,cMapPacked:true,isEvalSupported:false,enableXfa:false}).promise;
 if(!live()){doc.destroy();return}pdf=doc;
 const position='ev-page:'+state.me.id+':'+a.id+':'+a.rev;
 let n=Math.min(doc.numPages,Math.max(1,+sessionStorage.getItem(position)||1)),zoom=1,seq=0;
 $('bar').insertAdjacentHTML('afterbegin','<button id="prev" aria-label="Halaman sebelumnya">‹</button><input type="number" id="num" aria-label="Halaman" min="1" max="'+doc.numPages+'"><span>/ '+doc.numPages+'</span><button id="next" aria-label="Halaman berikutnya">›</button><button id="minus" aria-label="Perkecil">−</button><button id="plus" aria-label="Perbesar">+</button>');
 async function draw(){
 if(!live())return;const run=++seq;
 task?.cancel();$('num').value=n;$('prev').disabled=n===1;$('next').disabled=n===doc.numPages;$('minus').disabled=zoom<=1;$('plus').disabled=zoom>=3;
 const page=await doc.getPage(n);if(!live()||run!==seq)return;
 const w=Math.max(210,area.clientWidth-12)*zoom,unscaled=page.getViewport({scale:1}),ratio=Math.min(window.devicePixelRatio||1,2,Math.sqrt(7000000/(w*w*unscaled.height/unscaled.width)));
 const viewport=page.getViewport({scale:w*ratio/unscaled.width}),c=document.createElement('canvas');c.width=viewport.width;c.height=viewport.height;c.style.width=w+'px';
 area.replaceChildren(c);area.scrollTo(0,0);
 task=page.render({canvasContext:c.getContext('2d'),viewport});try{await task.promise}catch(e){if(e.name!=='RenderingCancelledException')throw e}
 if(live()&&run===seq)sessionStorage.setItem(position,n)
 }
 const repaint=()=>draw().catch(showErr);
 $('next').onclick=()=>{if(n<doc.numPages){n++;repaint()}};$('prev').onclick=()=>{if(n>1){n--;repaint()}};
 $('num').onchange=e=>{n=Math.min(doc.numPages,Math.max(1,Math.round(+e.target.value)||1));repaint()};
 $('plus').onclick=()=>{zoom=Math.min(3,zoom+.5);repaint()};$('minus').onclick=()=>{zoom=Math.max(1,zoom-.5);repaint()};
 window.onresize=()=>{clearTimeout(resize);if(live())resize=setTimeout(repaint,200)};$('done').hidden=false;await draw();
 }catch(e){if(!live())return;area.innerHTML='<p>Gunakan pembaca PDF di perangkat ini.</p>'+safeLink(blobURL,'Buka PDF');$('done').hidden=false}
}
if(token){startTimeout();home(true).catch(showErr)}
