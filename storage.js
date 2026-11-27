'use strict';

function readRegister(){
  const saved=localStorage.getItem(storageKey);
  return saved ? JSON.parse(saved) : {classes:[],records:{}};
}

async function api(path,body){
  const register=readRegister();
  const [action,query]=path.split('?');
  const params=new URLSearchParams(query);
  const day=params.get('day');
  const save=()=>localStorage.setItem(storageKey,JSON.stringify(register));

  switch(action){
    case 'admin':
      return register.classes;
    case 'class': {
      if(register.classes.some(c=>c.name===body.name&&(c.period || 'day')===body.period))throw new Error('يوجد صف بهذا الاسم.');
      const id=crypto.randomUUID();
      const classroom={id,code:id,name:body.name,period:body.period,students:[]};
      register.classes.push(classroom);
      save();
      return classroom;
    }
    case 'student': {
      const classroom=register.classes.find(c=>c.id===body.classId);
      if(!classroom)throw new Error('الصف غير موجود.');
      const {id,name,phone}=body;
      const index=classroom.students.findIndex(s=>s.id===id);
      if(index<0)classroom.students.push({id,name,phone});
      else classroom.students[index]={id,name,phone};
      save();
      return;
    }
    case 'roster':
    case 'mark': {
      const classroom=register.classes.find(c=>adminToken?c.id===params.get('class'):c.code===classToken);
      if(!classroom)throw new Error('الصف غير موجود في سجل هذا المتصفح.');
      if(action==='roster'){
        return {...classroom,students:classroom.students.map(s=>({...s,status:register.records[[classroom.id,day,s.id].join('/')] || ''}))};
      }
      const student=classroom.students.find(s=>s.id===body.id);
      if(!student)throw new Error('الطالب غير موجود.');
      register.records[[classroom.id,day,student.id].join('/')]=body.status;
      save();
      return {phone:student.phone};
    }
    case 'import': {
      const {classes,records={}}=body;
      const validText=value=>typeof value==='string' && value.trim().length>0;
      if(!Array.isArray(classes)||!classes.length||classes.length>80||
        classes.some(c=>!c||!validText(c.id)||!validText(c.name)||(c.period!=null&&!['day','night'].includes(c.period))||!Array.isArray(c.students)||
          c.students.some(s=>!s||!validText(s.id)||!validText(s.name)||(s.phone!=null&&typeof s.phone!=='string')))){
        throw new Error('ملف الصفوف غير صالح.');
      }
      if(!records||typeof records!=='object'||Array.isArray(records)||
        Object.values(records).some(status=>status!=='present'&&status!=='absent')){
        throw new Error('سجلات الحضور في الملف غير صالحة.');
      }
      const classKey=c=>JSON.stringify([c.period || 'day',c.name]);
      if(new Set(classes.map(c=>c.id)).size!==classes.length||
        new Set(classes.map(classKey)).size!==classes.length||
        classes.some(c=>register.classes.some(saved=>classKey(saved)===classKey(c)&&saved.id!==c.id))){
        throw new Error('يتضمن الملف صفوفًا مكررة.');
      }
      for(const c of classes){
        const index=register.classes.findIndex(saved=>saved.id===c.id);
        const code=register.classes[index]?.code || c.id;
        const classroom={id:c.id,name:c.name,code,period:c.period || 'day',students:c.students.map(({id,name,phone})=>({id,name,phone:phone||''}))};
        if(index<0)register.classes.push(classroom);
        else register.classes[index]=classroom;
      }
      register.records={...register.records,...records};
      save();
      return classes.length;
    }
  }
  throw new Error('تعذّر تنفيذ العملية.');
}
