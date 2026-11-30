(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? '').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[m]));
  const money = v => `₪${Number(v||0).toLocaleString('en-US')}`;
  const dateLabel = v => { if(!v) return '—'; try{return new Date(v+'T00:00:00').toLocaleDateString('ar-PS',{year:'numeric',month:'long',day:'numeric'});}catch(_){return v;} };
  const today = () => new Date().toISOString().slice(0,10);
  // Accept local Palestinian numbers (05xxxxxxxx) and international forms (+9705xxxxxxxx / 009705xxxxxxxx).
  const normalizePhone = value => {
    let d = String(value ?? '').replace(/\D/g,'');
    if(d.startsWith('00970')) d = d.slice(5);
    else if(d.startsWith('970')) d = d.slice(3);
    if(d.startsWith('5') && d.length === 9) d = '0' + d;
    return d;
  };
  const loginBox = $('playerLoginBox'), dash = $('playerDashboard'), form = $('playerLoginForm');
  let player = null, submitting = false;

  function workoutCard(w, future){
    const status = future ? '<span class="player-status upcoming">قادمة</span>' : '<span class="player-status done">منجزة</span>';
    return `<article class="player-workout-card"><div class="player-workout-top"><b>${esc(w.workout_title||'تمرين')}</b>${status}</div><div class="player-workout-date">📅 ${esc(dateLabel(w.workout_date))}${w.workout_day?' • '+esc(w.workout_day):''}</div><div class="player-workout-meta"><span>🔁 ${esc(w.sets_completed||0)} جولات</span><span>♻️ ${esc(w.reps||'—')}</span><span>🏋️ ${Number(w.weight||0)?esc(w.weight)+' كغ':'—'}</span><span>⏱ ${esc(w.duration||'—')}</span></div>${w.notes?`<p class="player-workout-notes">📝 ${esc(w.notes)}</p>`:''}</article>`;
  }

  function render(data){
    player=data.customer||{};
    $('playerName').textContent = [player.first_name,player.second_name,player.last_name].filter(Boolean).join(' ') || player.name || 'اللاعب';
    $('playerMembership').textContent = `الاشتراك: ${player.plan||'—'} • من ${dateLabel(player.start)} إلى ${dateLabel(player.end)}`;
    const logs=Array.isArray(data.workouts)?data.workouts.slice().sort((a,b)=>String(a.workout_date).localeCompare(String(b.workout_date))):[];
    const now=today();
    const upcoming=logs.filter(x=>String(x.workout_date)>=now);
    const history=logs.filter(x=>String(x.workout_date)<now).sort((a,b)=>String(b.workout_date).localeCompare(String(a.workout_date)));
    $('playerUpcoming').innerHTML=upcoming.length?upcoming.map(x=>workoutCard(x,true)).join(''):'<div class="player-empty">لا توجد تدريبات قادمة مسجلة لك حاليًا.</div>';
    $('playerHistory').innerHTML=history.length?history.map(x=>workoutCard(x,false)).join(''):'<div class="player-empty">لا يوجد سجل تمارين سابق بعد.</div>';
    const n=data.nutrition||null;
    const weekly=data.weekly_plan||null;
    const nutritionHtml=n?`<div class="player-nutrition-grid"><div><b>${Math.round(n.bmr||0)}</b><small>BMR</small></div><div><b>${Math.round(n.tdee||0)}</b><small>TDEE</small></div><div><b>${Math.round(n.target_calories ?? n.daily_calories ?? 0)}</b><small>السعرات المستهدفة</small></div><div><b>${Math.round(n.protein_g||0)}غ</b><small>بروتين</small></div><div><b>${Math.round(n.carbs_g||0)}غ</b><small>كربوهيدرات</small></div><div><b>${Math.round(n.fats_g||0)}غ</b><small>دهون</small></div></div>`:'<div class="player-empty">لم يتم حفظ ملف سعرات لك بعد.</div>';
    const menuHtml=weekly&&Array.isArray(weekly.days)?`<div class="player-weekly-head"><div><b>خطة الأكل لهذا الأسبوع</b><small>الهدف: ${esc(({build:'بناء عضل',cardio:'كارديو / لياقة',cut:'تنشيف / خسارة دهون'})[weekly.goal]||weekly.goal||'—')} • نوع الجسم: ${esc(({ectomorph:'نحيف',mesomorph:'رياضي',endomorph:'ممتلئ'})[weekly.body_type]||weekly.body_type||'—')}</small><small>تتحدث تلقائيًا مع بداية كل أسبوع</small></div><span class="weekly-plan-badge">${esc(weekly.week_start||'')}</span></div><div class="player-meal-days">${weekly.days.map(d=>`<article class="player-meal-day"><h4>${esc(d.day||'اليوم')} <small>${esc(d.date||'')}</small></h4>${(Array.isArray(d.meals)?d.meals:[]).map(m=>`<div class="player-meal"><div><b>${esc(m.name||'وجبة')}</b><span>${esc(m.food||'—')}</span></div><strong>${m.calories!=null?Math.round(Number(m.calories))+' kcal':''}</strong></div>`).join('')}</article>`).join('')}</div><p class="player-food-note">الخطة عامة للتوجيه وليست بديلًا عن تقييم اختصاصي تغذية. يمكن للإدارة تعديلها أسبوعيًا حسب احتياج اللاعب.</p>`:'<div class="player-empty">لا توجد خطة أكل أسبوعية محفوظة لك حاليًا.</div>';
    $('playerNutrition').innerHTML=nutritionHtml+`<div class="player-weekly-meals">${menuHtml}</div>`;
    $('playerSummary').innerHTML=`<div><b>${upcoming.length}</b><small>تمارين قادمة</small></div><div><b>${history.length}</b><small>تمارين سابقة</small></div><div><b>${esc(player.phone||'—')}</b><small>رقم اللاعب</small></div>`;
    loginBox.hidden=true; dash.hidden=false;
    location.hash='player-portal';
  }

  form?.addEventListener('submit',async e=>{
    e.preventDefault();
    if(submitting) return;
    const rawPhone=$('playerPhone').value;
    const phone=normalizePhone(rawPhone), pin=$('playerPin').value.trim(), msg=$('playerLoginMsg');
    if(!phone || !/^\d{7,15}$/.test(phone)){ msg.textContent='أدخل رقم الهاتف بشكل صحيح، مثال: 0524500450.'; return; }
    if(!/^\d{4,12}$/.test(pin)){ msg.textContent='أدخل PIN مكوّنًا من 4 إلى 12 رقمًا.'; return; }
    const supabase = window.supabaseClient;
    if(!supabase){msg.textContent='تعذر تحميل الاتصال بقاعدة البيانات. أعد تحميل الصفحة وحاول مرة أخرى.';return;}
    submitting=true; const button=form.querySelector('button[type=submit]'); if(button) button.disabled=true;
    msg.textContent='جاري التحقق...';
    try{
      const {data,error}=await supabase.rpc('player_login',{p_phone:phone,p_pin:pin});
      if(error){
        const code=String(error.code||'');
        const message=String(error.message||'');
        if(code==='PGRST202' || /player_login/i.test(message) && /does not exist|not found|schema cache/i.test(message))
          throw new Error('PLAYER_LOGIN_RPC_MISSING');
        if(code==='42501' || /permission denied|execute/i.test(message))
          throw new Error('PLAYER_LOGIN_RPC_DENIED');
        throw error;
      }
      if(!data?.customer)throw new Error('INVALID_LOGIN');

      // The player portal must read the current nutrition record from
      // customer_nutrition. Older player_login RPCs return the legacy
      // customer_nutrition_profiles record, so merge the current values here.
      try{
        const {data:currentNutrition, error:nutritionError}=await supabase
          .from('customer_nutrition')
          .select('*')
          .eq('customer_id', String(data.customer.id))
          .maybeSingle();
        if(!nutritionError && currentNutrition){
          data.nutrition = {
            ...(data.nutrition||{}),
            bmr: currentNutrition.bmr ?? data.nutrition?.bmr,
            tdee: currentNutrition.tdee ?? data.nutrition?.tdee,
            target_calories: currentNutrition.daily_calories ?? data.nutrition?.target_calories,
            protein_g: currentNutrition.protein_g ?? data.nutrition?.protein_g,
            carbs_g: currentNutrition.carbs_g ?? data.nutrition?.carbs_g,
            fats_g: currentNutrition.fat_g ?? currentNutrition.fats_g ?? data.nutrition?.fats_g
          };
        }
      }catch(_){ /* keep legacy RPC nutrition as fallback */ }

      sessionStorage.setItem('fitness_player_session','1');
      render(data); msg.textContent=''; form.reset();
    }catch(err){
      console.warn('Player login failed');
      const message=String(err?.message||'');
      msg.textContent=message.includes('TOO_MANY_PLAYER_LOGIN_ATTEMPTS')
        ? 'تم إيقاف محاولات الدخول مؤقتًا بسبب كثرة المحاولات. حاول مرة أخرى بعد 15 دقيقة.'
        : message.includes('PLAYER_LOGIN_RPC_MISSING')
        ? 'بوابة اللاعب غير مكتملة في قاعدة البيانات. يجب تشغيل قسم Player Portal من ملف supabase-schema.sql في Supabase ثم إعادة المحاولة.'
        : message.includes('PLAYER_LOGIN_RPC_DENIED')
        ? 'صلاحية تسجيل دخول اللاعب غير مفعّلة في Supabase. شغّل قسم Player Portal من ملف supabase-schema.sql ثم أعد المحاولة.'
        : 'بيانات الدخول غير صحيحة. تأكد من رقم الهاتف وPIN، وإذا كان PIN جديدًا فعيّنه من زر PIN في لوحة الإدارة.';
    } finally { submitting=false; if(button) button.disabled=false; }
  });
  $('playerLogout')?.addEventListener('click',()=>{player=null; ['playerName','playerMembership','playerSummary','playerUpcoming','playerHistory','playerNutrition'].forEach(id=>{const el=$(id);if(el)el.textContent='';}); form.reset();sessionStorage.removeItem('fitness_player_session');dash.hidden=true;loginBox.hidden=false;$('playerLoginMsg').textContent='تم تسجيل الخروج.';});

  if(form && window.isSecureContext && window.PublicKeyCredential && location.hostname==='fitgym.mooo.com'){
    const make=(label,parent)=>{const b=document.createElement('button');b.type='button';b.className='btn outline';b.textContent=label;parent.append(b);return b;};
    const login=make('الدخول باستخدام Face ID / Passkey',form);
    const panel=document.createElement('div');dash.prepend(panel);
    const reg=make('تفعيل Face ID / Passkey',panel),del=make('حذف جميع مفاتيح الدخول',panel);
    const status=document.createElement('p');status.setAttribute('aria-live','polite');panel.append(status);
    async function api(action,body={}){
      const res=await fetch(window.SUPABASE_URL+'/functions/v1/player-passkeys',{method:'POST',headers:{'Content-Type':'application/json',apikey:window.SUPABASE_ANON_KEY},body:JSON.stringify({action,...body})});
      const data=await res.json();if(!res.ok||data.error)throw Error('PASSKEY_FAILED');return data;
    }
    async function run(button,msg,fn){if(submitting)return;submitting=true;button.disabled=true;msg.textContent='جاري التحقق...';try{await fn();}catch(e){msg.textContent='تعذر تنفيذ العملية. حاول مرة أخرى أو استخدم رقم الهاتف وPIN.';}finally{submitting=false;button.disabled=false;}}
    const lib=()=>import('https://esm.sh/@simplewebauthn/browser@13.2.2?bundle');
    login.addEventListener('click',()=>run(login,$('playerLoginMsg'),async()=>{
      const w=await lib(), c=await api('login-options');
      const response=await w.startAuthentication({optionsJSON:c.options});
      const data=await api('login-verify',{challengeId:c.challengeId,response});
      if(!data.customer)throw Error('INVALID');sessionStorage.setItem('fitness_player_session','1');render(data);form.reset();$('playerLoginMsg').textContent='';
    }));
    reg.addEventListener('click',()=>run(reg,status,async()=>{
      if(!player?.phone)throw Error('LOGIN');
      const pin=prompt('أدخل PIN الحالي لتأكيد تفعيل مفتاح الدخول');if(pin===null){status.textContent='تم الإلغاء.';return;}
      const w=await lib(),c=await api('register-options',{phone:player.phone,pin});
      const response=await w.startRegistration({optionsJSON:c.options});
      await api('register-verify',{challengeId:c.challengeId,response});status.textContent='تم تفعيل مفتاح الدخول بنجاح.';
    }));
    del.addEventListener('click',()=>run(del,status,async()=>{
      if(!player?.phone||!confirm('حذف جميع مفاتيح الدخول لهذا الحساب؟')){status.textContent='تم الإلغاء.';return;}
      const pin=prompt('أدخل PIN الحالي لتأكيد الحذف');if(pin===null){status.textContent='تم الإلغاء.';return;}
      await api('delete-all',{phone:player.phone,pin});status.textContent='تم حذف مفاتيح الدخول.';
    }));
    $('playerLogout')?.addEventListener('click',()=>{status.textContent='';});
  }

  if(dash){
    const section=document.createElement('section'),button=document.createElement('button'),list=document.createElement('div');
    button.type='button';button.className='btn outline';button.textContent='🔔 إشعاراتي';section.append(button,list);dash.prepend(section);
    button.addEventListener('click',async()=>{
      if(!player?.phone)return;
      const pin=prompt('أدخل PIN لعرض إشعاراتك');if(pin===null)return;
      const owner=player.id;button.disabled=true;list.textContent='جاري التحميل...';
      const call=async(action,id)=>{const r=await fetch('https://tefrytkgzhaobwxwxvun.supabase.co/functions/v1/player-notifications',{method:'POST',headers:{'Content-Type':'application/json',apikey:'sb_publishable_hbHcu5xaNUUrCHxwuK7Uww_oQKwfEa8'},body:JSON.stringify({action,id,phone:player.phone,pin})});const d=await r.json();if(!r.ok)throw Error('FAILED');return d;};
      try{const d=await call('list');if(player?.id!==owner)return;list.replaceChildren();if(!d.notifications.length)list.textContent='لا توجد إشعارات.';
      for(const n of d.notifications){const item=document.createElement('article'),title=document.createElement('strong'),body=document.createElement('p');title.textContent=n.title;body.textContent=n.body;item.append(title,body);list.append(item);}
      }catch(_){if(player?.id===owner)list.textContent='تعذر عرض الإشعارات. تحقق من PIN.';}finally{button.disabled=false;}
    });
    $('playerLogout')?.addEventListener('click',()=>list.replaceChildren());
  }

  if(dash){
    const panel=document.createElement('div'),status=document.createElement('p');status.setAttribute('aria-live','polite');
    for(const enable of [true,false]){
      const b=document.createElement('button');b.type='button';b.className='btn outline';b.textContent=enable?'تفعيل إشعارات الهاتف':'إيقاف إشعارات الهاتف';panel.append(b);
      b.onclick=async()=>{if(!player?.phone)return;const phone=player.phone,pin=prompt('أدخل PIN للتأكيد');if(pin===null)return;b.disabled=true;
      const api=async(action,extra={})=>{const r=await fetch('https://tefrytkgzhaobwxwxvun.supabase.co/functions/v1/player-notifications',{method:'POST',headers:{'Content-Type':'application/json',apikey:'sb_publishable_hbHcu5xaNUUrCHxwuK7Uww_oQKwfEa8'},body:JSON.stringify({action,phone,pin,...extra})});const d=await r.json();if(!r.ok)throw Error('FAILED');return d;};
      try{if(!('serviceWorker' in navigator)||!('PushManager' in window))throw Error('UNSUPPORTED');if(enable&&await Notification.requestPermission()!=='granted')throw Error('PERMISSION');
      const reg=await navigator.serviceWorker.register('/sw.js');await navigator.serviceWorker.ready;let sub=await reg.pushManager.getSubscription();
      if(enable){const k=await api('push-key');const raw=atob(k.publicKey.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(k.publicKey.length/4)*4,'='));if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:Uint8Array.from(raw,c=>c.charCodeAt(0))});await api('subscribe',{subscription:sub.toJSON()});status.textContent='تم تسجيل الجهاز لاستقبال الإشعارات.';}
      else{if(sub){await api('unsubscribe',{endpoint:sub.endpoint});await sub.unsubscribe();}status.textContent='تم إيقاف إشعارات الجهاز.';}
      }catch(e){status.textContent=e.message==='UNSUPPORTED'?'أضف الموقع للشاشة الرئيسية وافتحه كتطبيق.':'تعذر تغيير إعداد الإشعارات. تحقق من الإذن وPIN.';}finally{b.disabled=false;}};
    }panel.append(status);dash.prepend(panel);$('playerLogout')?.addEventListener('click',()=>{status.textContent='';});
  }

  if(dash && window.FITNESS_REQUIRE_PUSH === true){
    const gate=document.createElement('div');gate.style.cssText='position:fixed;inset:0;z-index:99999;background:#111;color:white;display:none;align-items:center;justify-content:center;flex-direction:column;padding:24px;text-align:center';
    const msg=document.createElement('p'),btn=document.createElement('button'),exit=document.createElement('button');btn.className='btn orange';btn.textContent='تفعيل إشعارات الهاتف';exit.className='btn outline';exit.textContent='تسجيل الخروج';gate.append(msg,btn,exit);document.body.append(gate);
    async function inspect(){if(dash.hidden||!player){gate.style.display='none';return;}gate.style.display='flex';msg.textContent='يجب تفعيل الإشعارات للمتابعة. على iPhone افتح التطبيق من الشاشة الرئيسية.';try{const reg=await navigator.serviceWorker.getRegistration('/');const sub=await reg?.pushManager?.getSubscription();if(sub&&Notification.permission==='granted'&&sessionStorage.getItem('fitness_push_owner')===String(player.id))gate.style.display='none';}catch(_){}}
    new MutationObserver(inspect).observe(dash,{attributes:true,attributeFilter:['hidden']});
    exit.onclick=()=>{$('playerLogout').click();gate.style.display='none';};
    btn.onclick=async()=>{btn.disabled=true;try{if(!('Notification'in window)||!('PushManager'in window))throw Error('UNSUPPORTED');const permission=await Notification.requestPermission();if(permission!=='granted')throw Error('DENIED');const pin=prompt('أدخل PIN لتسجيل جهازك');if(pin===null)return;const owner=String(player.id),phone=player.phone;const call=async(action,body={})=>{const r=await fetch('https://tefrytkgzhaobwxwxvun.supabase.co/functions/v1/player-notifications',{method:'POST',headers:{'Content-Type':'application/json',apikey:'sb_publishable_hbHcu5xaNUUrCHxwuK7Uww_oQKwfEa8'},body:JSON.stringify({action,phone,pin,...body})});const d=await r.json();if(!r.ok)throw Error('FAILED');return d;};const k=await call('push-key');const reg=await navigator.serviceWorker.ready;const key=Uint8Array.from(atob(k.publicKey.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(k.publicKey.length/4)*4,'=')),c=>c.charCodeAt(0));const sub=await reg.pushManager.getSubscription()||await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});await call('subscribe',{subscription:sub.toJSON()});if(String(player?.id)===owner){sessionStorage.setItem('fitness_push_owner',owner);gate.style.display='none';}}catch(_){msg.textContent='تعذر التفعيل. اسمح بالإشعارات من إعدادات الهاتف وافتح التطبيق من الشاشة الرئيسية.';}finally{btn.disabled=false;}};
    $('playerLogout')?.addEventListener('click',()=>{sessionStorage.removeItem('fitness_push_owner');gate.style.display='none';});
  }
})();
