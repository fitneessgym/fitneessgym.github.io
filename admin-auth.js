const ADMIN_SESSION='fitnessGymAdminSession_v1';
const ADMIN_EMAIL='shakarnah2004@gmail.com';

function isAdminLoggedIn(){return sessionStorage.getItem(ADMIN_SESSION)==='1';}

async function verifyAdminSession(){
  if(!window.supabaseClient) return false;
  const {data,error}=await window.supabaseClient.auth.getUser();
  if(error || !data?.user) return false;
  const {data:admin,error:adminError}=await window.supabaseClient.from('admin_users').select('user_id,email,role').eq('user_id',data.user.id).maybeSingle();
  return !adminError && !!admin;
}

function protectAdminPage(){
  // This is only a fast client-side guard. Real authorization is enforced by
  // Supabase Auth + RLS and verifyAdminSession() below.
  return true;
}

async function logoutAdmin(){
  try{ await window.supabaseClient?.auth?.signOut(); }catch(e){}
  sessionStorage.removeItem(ADMIN_SESSION);
  window.location.replace('admin-login.html');
}

async function initAdminAuth(){
  if(!window.supabaseClient) return;
  const ok=await verifyAdminSession();
  if(!ok){
    sessionStorage.removeItem(ADMIN_SESSION);
    if(document.body?.classList.contains('admin-page') && !document.getElementById('loginForm')) window.location.replace('admin-login.html');
    return false;
  }
  sessionStorage.setItem(ADMIN_SESSION,'1');
  return true;
}

const PASSWORD_RESET_URL = 'https://fitneessgym.github.io/reset-password.html';

async function requestPasswordReset(email){
  if(!window.supabaseClient) throw new Error('لم يتم تحميل Supabase.');
  const {error}=await window.supabaseClient.auth.resetPasswordForEmail(email,{redirectTo:PASSWORD_RESET_URL});
  if(error) throw error;
}

const loginForm=document.getElementById('loginForm');
if(loginForm){
  loginForm.addEventListener('submit',async e=>{
    e.preventDefault();
    const email=document.getElementById('email').value.trim().toLowerCase();
    const password=document.getElementById('password').value;
    const error=document.getElementById('loginError');
    const btn=loginForm.querySelector('button[type="submit"]');
    error.textContent='';
    btn.disabled=true;
    btn.textContent='جاري تسجيل الدخول...';
    try{
      if(!window.supabaseClient) throw new Error('لم يتم تحميل Supabase.');
      const {data,error:authError}=await window.supabaseClient.auth.signInWithPassword({email,password});
      if(authError) throw authError;
      if(!data?.session) throw new Error('تعذر إنشاء جلسة الدخول.');
      const {data:admin,error:adminError}=await window.supabaseClient.from('admin_users').select('user_id,role').eq('user_id',data.session.user.id).maybeSingle();
      if(adminError || !admin) { await window.supabaseClient.auth.signOut(); throw new Error('هذا الحساب ليس مضافًا إلى طاقم إدارة FITNESS GYM.'); }
      sessionStorage.setItem(ADMIN_SESSION,'1');
      window.location.replace('admin.html');
    }catch(err){
      console.warn('Admin login failed');
      error.textContent='تعذر تسجيل الدخول. تحقق من البيانات وصلاحية الحساب.';
      btn.disabled=false;
      btn.textContent='تسجيل الدخول';
    }
  });
}else{
  initAdminAuth();
  document.getElementById('logoutBtn')?.addEventListener('click',logoutAdmin);
}

/* Passkeys: Supabase verifies WebAuthn and issues the normal Auth session.
   Existing admin membership check remains mandatory. */
(function setupAdminPasskeys(){
  const auth=window.supabaseClient?.auth;
  const login=document.getElementById('adminPasskeyLogin');
  const manage=document.getElementById('adminPasskeyManage');
  if(!window.isSecureContext || !window.PublicKeyCredential || !auth) return;
  if(login && typeof auth.signInWithPasskey==='function'){
    login.hidden=false;
    login.addEventListener('click',async()=>{
      const msg=document.getElementById('loginError');
      const submit=loginForm.querySelector('button[type="submit"]');
      login.disabled=true; submit.disabled=true; msg.textContent='';
      try{
        const {data,error}=await auth.signInWithPasskey();
        if(error || !data?.session) throw error || new Error('No session');
        if(!await verifyAdminSession()){
          await auth.signOut();
          sessionStorage.removeItem(ADMIN_SESSION);
          throw new Error('Not an admin');
        }
        sessionStorage.setItem(ADMIN_SESSION,'1');
        window.location.replace('admin.html');
      }catch(e){
        msg.textContent='تعذر الدخول بمفتاح الدخول. يمكنك المحاولة مجددًا أو استخدام كلمة المرور.';
      }finally{login.disabled=false;submit.disabled=false;}
    });
  }
  if(!manage || typeof auth.registerPasskey!=='function' || !auth.passkey) return;
  const panel=document.getElementById('adminPasskeyPanel');
  const status=document.getElementById('adminPasskeyStatus');
  const list=document.getElementById('adminPasskeyList');
  const register=document.getElementById('adminPasskeyRegister');
  let busy=false;
  async function refresh(){
    const {data,error}=await auth.passkey.list();
    if(error) throw error;
    list.replaceChildren();
    for(const key of data||[]){
      const row=document.createElement('p');
      const label=document.createElement('span');
      label.textContent=(key.friendly_name||'مفتاح دخول')+' ';
      const remove=document.createElement('button');
      remove.type='button';remove.className='btn outline';remove.textContent='حذف';
      remove.addEventListener('click',async()=>{
        if(busy || !confirm('حذف مفتاح الدخول هذا؟')) return;
        busy=true;remove.disabled=true;
        try{
          if(!await verifyAdminSession()) throw new Error('Unauthorized');
          const {error}=await auth.passkey.delete({passkeyId:key.id});
          if(error) throw error;
          await refresh();status.textContent='تم حذف مفتاح الدخول.';
        }catch(e){status.textContent='تعذر حذف مفتاح الدخول.';}
        finally{busy=false;remove.disabled=false;}
      });
      row.append(label,remove);list.append(row);
    }
  }
  verifyAdminSession().then(ok=>{if(ok) manage.hidden=false;}).catch(()=>{});
  manage.addEventListener('click',async()=>{
    if(busy) return;
    panel.hidden=!panel.hidden;
    if(panel.hidden) return;
    try{if(!await verifyAdminSession()) throw new Error('Unauthorized');await refresh();}
    catch(e){status.textContent='تعذر تحميل مفاتيح الدخول.';}
  });
  register.addEventListener('click',async()=>{
    if(busy) return;
    busy=true;register.disabled=true;
    try{
      if(!await verifyAdminSession()) throw new Error('Unauthorized');
      const {error}=await auth.registerPasskey();
      if(error) throw error;
      status.textContent='تم تفعيل مفتاح الدخول بنجاح.';
      await refresh();
    }catch(e){const name=String(e?.name||'Error');const code=String(e?.code||'');const message=String(e?.message||'Unknown error').slice(0,300);console.warn('Passkey registration failed:',name,code,message);status.textContent='تعذر تفعيل مفتاح الدخول: '+name+' '+code+' — '+message;}
    finally{busy=false;register.disabled=false;}
  });
})();
