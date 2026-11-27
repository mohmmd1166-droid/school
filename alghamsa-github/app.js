'use strict';
const byId = id => document.getElementById(id);
const date = byId('date');
date.value = new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Muscat', year:'numeric', month:'2-digit', day:'2-digit'}).format(new Date());
const storageKey = 'madrasati-v1';
const hash=new URLSearchParams(location.hash.slice(1));
const adminToken=!hash.has('class');
const classToken=hash.get('class');
const period=byId('period');
const data={classes:[]};
let selected, rosterRequest=0;
const setNotice=message=>{
  byId('notice').hidden=!message;
  byId('notice').textContent=message || '';
};

function rosterPath(path,day=date.value,c=selected){
  return path+'?'+new URLSearchParams({class:adminToken?c.id:'',day});
}
async function loadRoster(){
  if(!date.value || (adminToken && !selected))return;
  const seq=++rosterRequest;
  const roster=await api(rosterPath('roster'));
  if(seq!==rosterRequest)return;
  selected={...selected,...roster};
  render();
}
let timer;
function tell(message){
  const toast=byId('toast');
  toast.textContent=message;
  toast.hidden=false;
  clearTimeout(timer);
  timer=setTimeout(()=>toast.hidden=true,3200);
}
function node(tag,content,cls){
  const e=document.createElement(tag);
  if(content!==undefined)e.textContent=content;
  if(cls)e.className=cls;
  return e;
}
function button(title,cls,callback){
  const b=node('button',title,cls);
  b.type='button';
  b.onclick=callback;
  return b;
}
function classLink(){
  const url=new URL(location.href);
  url.hash=new URLSearchParams({class:selected.code});
  return url.href;
}
function selectClass(c){
  selected=c;
  byId('search').value='';
  render();
  loadRoster().catch(error=>tell(error.message));
}
function showQR(){
  byId('printClass').textContent=selected.name;
  const qr=new QRCode(-1,0);
  qr.addData(classLink());
  qr.make();
  const count=qr.getModuleCount();
  const canvas=node('canvas');
  const scale=6;
  canvas.width=canvas.height=(count+8)*scale;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='white';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.fillStyle='#111';
  for(let y=0;y<count;y++)for(let x=0;x<count;x++)if(qr.isDark(y,x))ctx.fillRect((x+4)*scale,(y+4)*scale,scale,scale);
  byId('qr').replaceChildren(canvas);
}
function render(){
  byId('heading').textContent=selected.name;
  byId('subtitle').textContent=(selected.period==='night'?'الليلي':'النهاري')+' · سجّل الحضور والغياب لطلاب هذا الصف.';
  const list=byId('classList');
  list.replaceChildren(...data.classes.map(c=>{
    const b=button(c.name,'classButton',()=>selectClass(c));
    b.setAttribute('aria-current',String(c.id===selected.id));
    b.append(node('small',c.students.length+' طالب'));
    return b;
  }));
  if(adminToken)showQR();
  renderRows();
}
function getStatus(s){return s.status || '';}
const activeMarks=new Set();
async function mark(s,status){
  if(!date.value){tell('اختر تاريخ الحضور أولًا.');return;}
  const c=selected, day=date.value;
  const key=c.id+'/'+day+'/'+s.id;
  if(activeMarks.has(key))return;
  activeMarks.add(key);
  try{
    const result=await api(rosterPath('mark',day,c),{id:s.id,status});
    if(status==='absent' && selected?.id===c.id && date.value===day){
      notify({...s,phone:result.phone},s.status==='absent');
    }else{
      tell(status==='present'?'تم تسجيل الحضور.':'تم تسجيل الغياب.');
    }
    if(selected?.id===c.id && date.value===day)await loadRoster();
  }catch(error){tell(error.message);}
  finally{activeMarks.delete(key);}
}
function openDialog(title,fields,onSubmit,submitText='حفظ'){
  byId('dialogTitle').textContent=title;
  byId('fields').replaceChildren(...fields);
  byId('submit').textContent=submitText;
  byId('form').onsubmit=async event=>{
    event.preventDefault();
    const submit=byId('submit');
    submit.disabled=true;
    try{if(await onSubmit()!==false)byId('dialog').close();}
    catch(error){tell(error.message);}
    finally{submit.disabled=false;}
  };
  byId('dialog').showModal();
}
function field(title,props){
  const label=node('label',title);
  const input=node('input');
  Object.assign(input,props);
  label.append(input);
  return {label,input};
}
function notify(s,alreadyAbsent){
  const message='ولي الأمر الكريم، نفيدكم بأن الطالب '+s.name+' من صف '+selected.name+' لم يحضر إلى المدرسة بتاريخ '+date.value+'. إدارة المدرسة.';
  if(!s.phone){
    const hint=adminToken
      ? 'أضف رقم واتساب ولي الأمر من زر تعديل، ثم اضغط «غائب» لتجهيز الإشعار.'
      : 'رقم واتساب ولي الأمر غير مسجّل. أبلغ إدارة المدرسة لإضافته.';
    openDialog('الغياب مسجّل',[node('p',hint)],()=>{},'تم');
    return;
  }
  const messageLink=node('a','فتح تطبيق واتساب');
  const digits=s.phone.replace(/\D/g,'');
  const phone=digits.length===8?'968'+digits:digits.replace(/^00/,'');
  const draft=new URLSearchParams({phone,text:message});
  messageLink.href='whatsapp://send?'+draft;
  messageLink.className='whatsappLink';
  const webLink=node('a','فتح عبر المتصفح');
  webLink.href='https://api.whatsapp.com/send?'+draft;
  const copy=button('نسخ الرسالة','outline',async()=>{
    try{await navigator.clipboard.writeText(message);copy.textContent='تم النسخ';}
    catch{copy.textContent='اضغط مطولًا على النص لنسخه';}
  });
  const links=node('div',undefined,'actions');
  links.append(messageLink,webLink,copy);
  openDialog(alreadyAbsent?'مسودة إشعار الغياب':'تم تسجيل الغياب',[node('p',message),links,node('p','راجع الرسالة واضغط إرسال في واتساب.')],()=>{},'إغلاق');
}
function renderRows(){
  const students=selected.students;
  const present=students.filter(s=>getStatus(s)==='present').length;
  const absent=students.filter(s=>getStatus(s)==='absent').length;
  byId('stats').replaceChildren(...[['حاضر',present],['غائب',absent],['بانتظار التسجيل',students.length-present-absent]].map(([title,value])=>{
    const box=node('div',title,'stat');
    box.append(node('strong',value));
    return box;
  }));
  byId('count').textContent=students.length+' طالب في الصف';
  const query=byId('search').value.trim().toLowerCase();
  const filtered=students.filter(s=>s.name.toLowerCase().includes(query));
  byId('rows').replaceChildren(...(filtered.length?filtered.map(s=>{
    const row=node('div',undefined,'row');
    const info=node('div',undefined,'student');
    const details=node('div');
    details.append(node('strong',s.name));
    if(adminToken)details.append(node('small',s.phone?'رقم ولي الأمر مسجّل':'أضف رقم ولي الأمر'));
    info.append(node('span',s.name[0],'avatar'),details);
    const actions=node('div',undefined,'actions');
    for(const [label,status] of [['حاضر','present'],['غائب','absent']]){
      const b=button(label,status,()=>mark(s,status));
      b.setAttribute('aria-pressed',String(getStatus(s)===status));
      b.setAttribute('aria-label',label+' '+s.name);
      actions.append(b);
    }
    const edit=button('تعديل','outline',()=>editStudent(s));
    edit.setAttribute('aria-label','تعديل بيانات '+s.name);
    if(adminToken)actions.append(edit);
    row.append(info,actions);
    return row;
  }):[node('p',query?'ما حصلنا طالب بهذا الاسم.':'أضف أول طالب لهذا الصف.','empty')]));
}
function editStudent(existing){
  const name=field('الاسم الكامل',{required:true,maxLength:100,value:existing?.name || ''});
  const phone=field('رقم واتساب ولي الأمر',{type:'tel',placeholder:'+968XXXXXXXX',value:existing?.phone || ''});
  phone.input.pattern='\\+?[0-9]{8,15}';
  openDialog(existing?'تعديل بيانات الطالب':'إضافة طالب',[name.label,phone.label],async()=>{
    const trimmed=name.input.value.trim();
    if(!trimmed){tell('اكتب اسم الطالب.');return false;}
    let number=phone.input.value.trim();
    if(number.length===8)number='+968'+number;
    await api('student',{classId:selected.id,id:existing?.id || crypto.randomUUID(),name:trimmed,phone:number});
    await refreshClasses(selected.id);
  });
}
byId('addClass').onclick=()=>{
  const name=field('اسم الصف',{required:true,maxLength:70,placeholder:'مثال: السابع / ب'});
  const label=node('label','الفترة الدراسية');
  const choice=period.cloneNode(true);
  choice.removeAttribute('id');
  choice.value=period.value;
  label.append(choice);
  openDialog('إضافة صف',[name.label,label],async()=>{
    const trimmed=name.input.value.trim();
    if(!trimmed){tell('اكتب اسم الصف.');return false;}
    const c=await api('class',{name:trimmed,period:choice.value});
    period.value=c.period;
    await refreshClasses(c.id);
  });
};
byId('addStudent').onclick=()=>editStudent();
byId('copyLink').onclick=async()=>{
  try{await navigator.clipboard.writeText(classLink());tell('تم نسخ رابط الصف.');}
  catch{tell('تعذّر النسخ. انسخ الرابط من شريط العنوان بعد اختيار الصف.');}
};
byId('close').onclick=()=>byId('dialog').close();
byId('print').onclick=()=>window.print();
byId('classes').onclick=()=>byId('classList').scrollIntoView({behavior:'smooth',block:'center'});
byId('search').oninput=renderRows;
date.onchange=()=>loadRoster().catch(error=>tell(error.message));
const dashboard=byId('dashboard');
const roster=byId('layout');
const side=byId('sidebar');
const gradeNames=['الأول','الثاني','الثالث','الرابع','الخامس','السادس','السابع','الثامن','التاسع','العاشر','الحادي عشر','الثاني عشر'];
const classNames=new Intl.Collator('ar',{numeric:true});
function compareClasses(first,second){
  const gradeRank=name=>{
    const index=gradeNames.indexOf(name.split('/')[0].trim());
    return index<0?gradeNames.length:index;
  };
  return gradeRank(first.name)-gradeRank(second.name) || classNames.compare(first.name,second.name);
}
async function refreshClasses(preferred){
  const classes=await api('admin');
  const preferredClass=classes.find(c=>c.id===preferred);
  if(preferredClass)period.value=preferredClass.period || 'day';
  data.classes=classes.filter(c=>(c.period || 'day')===period.value).sort(compareClasses);
  if(!data.classes.length){
    rosterRequest++;
    selected=undefined;
    byId('heading').textContent='الحضور اليومي';
    byId('subtitle').textContent='اختر الصف وسجّل حضور الطلاب لهذا اليوم.';
    dashboard.hidden=false;
    roster.hidden=true;
    return;
  }
  dashboard.hidden=true;
  roster.hidden=false;
  selected=data.classes.find(c=>c.id===preferred)||data.classes[0];
  await loadRoster();
}
period.onchange=()=>refreshClasses().catch(error=>tell(error.message));
byId('firstClass').onclick=byId('addClass').onclick;
byId('import').onclick=()=>{
  const {label,input}=field('ملف سجل الحضور (JSON)',{type:'file',accept:'.json,application/json'});
  input.required=true;
  openDialog('استيراد السجل',[label],async()=>{
    const imported=JSON.parse(await input.files[0].text());
    const count=await api('import',imported);
    await refreshClasses(imported.classes[0].id);
    tell('تم استيراد '+count+' صفوف.');
  },'استيراد');
};
byId('export').onclick=()=>{
  try{
    const link=node('a');
    link.href=URL.createObjectURL(new Blob([JSON.stringify(readRegister(),null,2)],{type:'application/json'}));
    link.download='attendance-'+date.value+'.json';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  }catch(error){tell(error.message);}
};
async function start(){
  try{
    if(adminToken){
      await refreshClasses();
      byId('periodLabel').hidden=false;
      side.hidden=false;
      byId('classes').hidden=false;
      byId('addStudent').hidden=false;
      byId('import').hidden=false;
      byId('export').hidden=false;
      setNotice('تُحفظ البيانات في هذا المتصفح. صدّر السجل للاحتفاظ بنسخة احتياطية أو نقله إلى جهاز آخر.');
    }else{
      await loadRoster();
      roster.hidden=false;
      roster.classList.add('teacher');
      setNotice('');
    }
    byId('dateLabel').hidden=false;
  }catch(error){setNotice(error.message);}
}
start();
