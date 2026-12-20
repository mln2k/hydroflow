'use strict';
const $ = (q, r=document)=>r.querySelector(q);
const esc = v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const labels={planned:'Запланирован',active:'В работе',closed:'Завершён',new:'Новая',work:'В работе',review:'На проверке',done:'Завершена',draft:'Черновик',approved:'Согласовано',rejected:'Отклонено',low:'Низкий',medium:'Средний',high:'Высокий',critical:'Критический',analysis:'Анализ',dev:'Разработка',test:'Тестирование',doc:'Документация',ADMIN:'Администратор',PM:'Руководитель',ANALYST:'Аналитик',DEV:'Разработчик',QA:'Тестировщик',VIEWER:'Наблюдатель',TZ:'ТЗ',SRS:'Спецификация',Protocol:'Протокол',Report:'Отчёт',Other:'Другое',requirements:'Требования',tasks:'Задачи',documents:'Документы',stages:'Этапы'};
const badge=v=>`<span class="badge ${esc(v)}">${esc(labels[v]||v)}</span>`;
const date=v=>v?new Date(v.length===10?v+'T12:00:00':v).toLocaleDateString('ru-RU'):'—';
const today=()=>new Date().toLocaleDateString('sv-SE');
const overdue=t=>t.planned_end&&t.planned_end<today()&&t.status!=='done';
const state={user:null,csrf:'',projects:[],p:null,tab:'overview',users:[],search:'',taskView:'board',page:'projects'};
async function api(path,method='GET',data){
  let response;
  try{response=await fetch('/api'+path,{method,headers:{'Content-Type':'application/json','X-CSRF-Token':state.csrf},body:data===undefined?undefined:JSON.stringify(data)});}catch{throw new Error('Нет связи с сервером. Проверьте соединение и повторите действие.');}
  let result;try{result=await response.json();}catch{throw new Error('Сервер вернул некорректный ответ. Повторите действие.');}
  if(!response.ok){if(response.status===401&&path!=='/login'){state.user=null;renderLogin();}const error=new Error(result.error||'Ошибка запроса');error.status=response.status;throw error;}
  return result;
}
function toast(message){const t=$('#toast');t.textContent=message;t.hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>t.hidden=true,4500);}
function can(permission){return Boolean(state.p?.permissions?.[permission]&&!state.p.archived_at);}
function canTask(t){return can('tasks')||(can('task_status')&&t.assignee_ids.includes(state.user.id));}
function projectURL(){return '/projects/'+state.p.id;}
function options(values,current){return values.map(v=>`<option value="${esc(v)}" ${String(v)===String(current)?'selected':''}>${esc(labels[v]||v)}</option>`).join('');}
function field(label,key,value='',type='text',required=false){return `<label for="f-${esc(key)}">${esc(label)}${required?' <span class="required-mark" aria-hidden="true">*</span>':''}</label><input id="f-${esc(key)}" name="${esc(key)}" type="${esc(type)}" value="${esc(value)}" ${required?'required':''} ${type==='password'?'minlength="12" maxlength="128"':'maxlength="200"'}>`;}
function area(label,key,value='',required=false){return `<label for="f-${esc(key)}">${esc(label)}${required?' <span class="required-mark" aria-hidden="true">*</span>':''}</label><textarea id="f-${esc(key)}" name="${esc(key)}" maxlength="20000" ${required?'required':''}>${esc(value)}</textarea>`;}
function select(label,key,values,current){return `<label for="f-${esc(key)}">${esc(label)}</label><select id="f-${esc(key)}" name="${esc(key)}">${options(values,current)}</select>`;}
function modal(title,body){const d=$('#modal');d.innerHTML=`<div class="modal-head"><h2 id="modal-title">${esc(title)}</h2><button data-action="close" aria-label="Закрыть">×</button></div><div class="modal-body">${body}</div>`;if(!d.open)d.showModal();(d.querySelector('input,textarea,select')||d.querySelector('button'))?.focus();}
function formModal(title,body,onSubmit){
  modal(title,`<form id="editor">${body}<p class="error" role="alert"></p><div class="modal-footer"><button type="button" data-action="close">Отмена</button><button class="primary" type="submit">Сохранить</button></div></form>`);
  $('#editor').onsubmit=async e=>{
    e.preventDefault();const form=e.currentTarget;if(form.dataset.busy)return;
    form.dataset.busy='true';form.setAttribute('aria-busy','true');
    const buttons=[...$('#modal').querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);
    let saved=false;
    try{
      const next=await onSubmit(Object.fromEntries(new FormData(form)),form);
      if(typeof next==='function'){next();return;}
      saved=true;$('#modal').close();
    }
    catch(error){$('.error',form).textContent=error.message;}
    finally{delete form.dataset.busy;form.removeAttribute('aria-busy');buttons.forEach(b=>b.disabled=false);}
    if(saved){try{await refresh();toast('Изменения сохранены');}catch(error){toast('Изменения сохранены. Не удалось обновить список: '+error.message);}}
  };
}
function renderLogin(){const next=location.pathname==='/login'?new URLSearchParams(location.search).get('next'):location.pathname;if(location.pathname!=='/login')history.replaceState({},'', '/login?next='+encodeURIComponent(next));document.title='Вход · ГидроFlow';state.user=null;state.csrf='';state.p=null;$('#modal').close();$('#app').innerHTML=`<main class="login" id="main-content"><section class="login-art"><div class="brand">Гидро<span>Flow</span></div><div><div class="eyebrow">Управление разработкой</div><h1>От требования<br>до готового решения.</h1><p>Планируйте разработку приложений для гидротехнических работ. Контролируйте задачи, согласовывайте требования и храните документы проекта.</p></div><footer>Проектная система · Версия 1.0</footer></section><section class="login-box"><form id="login"><h2>Вход в систему</h2><p class="muted">Используйте учётную запись вашей команды.</p>${field('Электронная почта','email','','email',true)}${field('Пароль','password','','password',true)}<p class="error" role="alert"></p><button class="primary">Войти</button><p class="file-note">Учётные записи создаёт администратор системы.</p></form></section></main>`;$('#login').onsubmit=async e=>{e.preventDefault();const form=e.currentTarget;const button=$('button',form);button.disabled=true;try{const result=await api('/login','POST',Object.fromEntries(new FormData(form)));Object.assign(state,result);const next=new URLSearchParams(location.search).get('next');await navigate(next?.startsWith('/')&&!next.startsWith('//')?next:'/projects',true);}catch(error){$('.error',form).textContent=error.message;}finally{button.disabled=false;}};}
function renderProjects(){const available=state.projects.filter(p=>!p.archived_at);const archived=state.projects.filter(p=>p.archived_at);const total=available.reduce((n,p)=>n+p.task_count,0);shell(`<div class="heading"><div><div class="eyebrow">Портфель разработки</div><h1>Проекты</h1><p>Требования, сроки и работа команды в одном пространстве.</p></div>${state.user.permissions.projects?'<button class="primary" data-action="new-project">+ Новый проект</button>':''}</div><div class="stats"><div class="stat">Всего проектов<strong>${available.length}</strong><small>Доступны вашей учётной записи</small></div><div class="stat">Активных проектов<strong>${available.filter(p=>p.status==='active').length}</strong><small>Разработка продолжается</small></div><div class="stat">Задач в проектах<strong>${total}</strong><small>Все этапы разработки</small></div><div class="stat">Завершено задач<strong>${available.reduce((n,p)=>n+p.done_count,0)}</strong><small>За всё время</small></div></div><div class="projects">${available.map(p=>`<article class="project-card">${badge(p.status)}<h2>${esc(p.name)}</h2><p>${esc(p.description||'Описание проекта пока не добавлено.')}</p><div class="project-meta"><span>${esc(p.customer||'Заказчик не указан')}</span><span>${date(p.end_date)}</span></div><progress value="${p.done_count}" max="${p.task_count||1}" aria-label="Выполнение задач"></progress><div class="project-meta"><span>Завершено ${p.done_count} из ${p.task_count} задач</span><span>${p.task_count?Math.round(p.done_count/p.task_count*100):0}%</span></div><button data-action="open-project" data-id="${p.id}">Открыть проект →</button>
    ${state.user.permissions.projects?`<button data-action="copy-project" data-id="${p.id}">Копировать</button>`:''}</article>`).join('')||'<div class="empty">Проектов пока нет. Руководитель создаёт проект и добавляет участников.</div>'}</div>${archived.length?`<section class="panel panel-body archive-list">
    <h2>Архив проектов</h2>${archived.map(p=>`<div class="archive-row"><a data-nav href="/projects/${p.id}/overview">${esc(p.name)}</a>
      ${state.user.permissions.projects?`<button data-action="copy-project" data-id="${p.id}">Копировать</button>`:''}
      ${state.user.permissions.projects?`<button data-action="restore-project" data-id="${p.id}">Восстановить</button>`:''}${state.user.role==='ADMIN'?`<button class="danger" data-action="delete-project" data-id="${p.id}">Удалить навсегда</button>`:''}</div>`).join('')}</section>`:''}`);}
function stats(){const t=state.p.tasks;const done=t.filter(t=>t.status==='done').length;return `<div class="stats"><div class="stat">Выполнение задач<strong>${t.length?Math.round(done/t.length*100):0}%</strong><small>${done} из ${t.length} завершены</small></div><div class="stat">Требования<strong>${state.p.requirements.length}</strong><small>${state.p.requirements.filter(r=>r.status==='approved').length} согласовано</small></div><div class="stat alert">Просроченные задачи<strong>${t.filter(overdue).length}</strong><small>Требуют внимания</small></div><div class="stat">Команда проекта<strong>${state.p.members.length}</strong><small>Участников с доступом</small></div></div>`;}
function renderProject(){const p=state.p;const tabs={overview:'Обзор',requirements:'Требования',tasks:'Задачи',stages:'Этапы',documents:'Документы',members:'Команда',report:'Отчёты',audit:'История'};shell(`<div class="heading"><div><div class="eyebrow">Проект № ${p.id} · ${esc(p.customer||'Заказчик не указан')}</div><h1>${state.tab==='overview'?esc(p.name):esc(tabs[state.tab])+' · '+esc(p.name)}</h1><p>${date(p.start_date)} — ${date(p.end_date)} &nbsp; ${badge(p.status)} ${p.archived_at?'<span class="badge">В архиве</span>':''}</p></div><div class="actions">
  ${p.archived_at&&p.permissions.projects?`<button data-action="restore-project" data-id="${p.id}">Восстановить</button>`:''}${can('projects')?'<button data-action="edit-project">Настройки проекта</button>':''}</div></div><nav class="tabs" aria-label="Разделы проекта">${Object.entries(tabs).map(([key,title])=>`<button data-action="tab" data-tab="${key}" class="${state.tab===key?'active':''}">${title}</button>`).join('')}</nav><div id="tab-content">${renderTab()}</div>`);}
function renderTab(){const p=state.p;if(state.tab==='overview')return `${stats()}<div class="columns"><section class="panel"><div class="panel-header"><h2>Ближайшие задачи</h2><button class="link" data-action="tab" data-tab="tasks">Все задачи →</button></div>${[...p.tasks].filter(t=>t.status!=='done').sort((a,b)=>(a.planned_end||'9999').localeCompare(b.planned_end||'9999')).slice(0,5).map(t=>`<div class="list-item"><button class="link" data-action="detail" data-entity="tasks" data-id="${t.id}"><strong>${esc(t.title)}</strong></button><div class="project-meta"><span>${badge(t.status)} ${overdue(t)?'<span class="badge overdue">Просрочено</span>':''}</span><span>Срок: ${date(t.planned_end)}</span></div></div>`).join('')||'<div class="empty">Открытых задач нет.</div>'}</section><section class="panel"><div class="panel-header"><h2>О проекте</h2></div><div class="panel-body"><p>${esc(p.description||'Добавьте описание в настройках проекта.')}</p><div class="section-label">СОСТАВ КОМАНДЫ</div>${p.members.slice(0,5).map(m=>`<div class="project-meta"><span>${esc(m.full_name)}</span><span>${esc(labels[m.role])}</span></div>`).join('')}<div class="info">Изменённые требования и связанные с ними задачи доступны в разделе «Отчёты».</div></div></section></div>`;
if(state.tab==='members')return membersTab();if(state.tab==='report')return reportTab();if(state.tab==='audit')return `<section class="panel"><div class="panel-header"><h2>Последние 100 действий</h2></div>${p.audit.map(a=>`<div class="list-item"><strong>${esc(a.actor)}</strong>${esc(({create:'Создание',update:'Изменение',save:'Сохранение проекта',assign:'Назначение исполнителей',comment:'Комментарий',set_member:'Добавление или изменение участника',remove_member:'Удаление участника',delete:'Удаление'})[a.action]||a.action)} · ${esc(labels[a.entity_type]||a.entity_type)} #${a.entity_id}<br><small>${esc(new Date(a.created_at).toLocaleString('ru-RU'))}</small></div>`).join('')||'<div class="empty">История пуста.</div>'}</section>`;
return entityTab(state.tab);}
function filtered(entity){const query=state.search.toLowerCase();return state.p[entity].filter(r=>(r.title+' '+(r.code||'')+' '+(r.description||'')).toLowerCase().includes(query));}
function entityTab(entity){const rows=filtered(entity);const toolbar=`<div class="toolbar"><input id="search" type="search" placeholder="Поиск по названию и описанию" value="${esc(state.search)}" aria-label="Поиск"><div class="actions">${entity==='tasks'?`<button data-action="task-view">${state.taskView==='board'?'Таблица':'Доска'}</button>`:''}${(can(entity)||entity==='tasks'&&can('task_create'))&&state.projects.some(p=>p.id!==state.p.id)?
  `<button data-action="import-entities" data-entity="${entity}">Копировать из проекта</button>`:''}${can(entity==='tasks'?'task_create':entity)||can(entity)?`<button class="primary" data-action="new-entity" data-entity="${entity}">+ ${({requirements:'Требование',tasks:'Задача',documents:'Документ',stages:'Этап'})[entity]}</button>`:''}</div></div>`;
if(entity==='tasks'&&state.taskView==='board')return toolbar+`<div class="board">${['new','work','review','done'].map(status=>`<section class="column"><h3>${labels[status]}<span>${rows.filter(t=>t.status===status).length}</span></h3>${rows.filter(t=>t.status===status).map(t=>`<article class="task-card">${badge(t.priority)}<h3><button class="link" data-action="detail" data-entity="tasks" data-id="${t.id}">${esc(t.title)}</button></h3><small>${esc(t.assignee_ids.map(id=>state.p.members.find(m=>m.user_id===id)?.full_name||'').join(', ')||'Без исполнителя')}</small><small>${overdue(t)?'Просрочено · ':''}Срок: ${date(t.planned_end)}</small>${canTask(t)?`<select data-task-status="${t.id}" aria-label="Статус задачи ${esc(t.title)}">${options(['new','work','review','done'],t.status)}</select>`:''}</article>`).join('')}</section>`).join('')}</div>`;
if(entity==='stages')return toolbar+`<section class="panel">${rows.map(r=>`<div class="list-item"><div class="timeline-date">${date(r.start_date)} — ${date(r.end_date)}</div><button class="link" data-action="detail" data-entity="stages" data-id="${r.id}"><strong>${esc(r.title)}</strong></button><div class="project-meta"><span>${badge(r.status)}</span><span>${state.p.tasks.filter(t=>t.stage_id===r.id&&t.status==='done').length} / ${state.p.tasks.filter(t=>t.stage_id===r.id).length} задач завершено</span></div></div>`).join('')||'<div class="empty">Добавьте этапы разработки с датами начала и окончания.</div>'}</section>`;
return toolbar+`<section class="panel table-wrap"><table><thead><tr><th>${entity==='requirements'?'Код':'ID'}</th><th>Название</th><th>${entity==='documents'?'Тип':'Статус'}</th><th>${entity==='documents'?'Версия':'Приоритет'}</th><th>${entity==='tasks'?'Срок':'Изменено'}</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${esc(r.code||'#'+r.id)}</td><td class="title"><button class="link" data-action="${entity==='documents'&&r.filename?'download-file':'detail'}" data-entity="${entity}" data-id="${r.id}"><strong>${esc(r.title)}</strong></button>${entity==='documents'&&r.filename?` <button class="link" data-action="detail" data-entity="documents" data-id="${r.id}">Карточка</button>`:''}<small>${esc(r.description||r.filename||'')}</small></td><td>${badge(r.status||r.doc_type)}${entity==='requirements'&&can('requirements')?
  ` <button class="link" data-action="requirement-status" data-id="${r.id}">Изменить статус</button>`:''}</td><td>${entity==='documents'?'v'+r.version:badge(r.priority)}</td><td>${date(entity==='tasks'?r.planned_end:r.updated_at)}${entity==='tasks'&&overdue(r)?'<br><span class="badge overdue">Просрочено</span>':''}</td></tr>`).join('')||'<tr><td colspan="5" class="empty">Записей пока нет или ничего не найдено.</td></tr>'}</tbody></table></section>`;}
function membersTab(){return `<div class="toolbar"><p class="muted">Права участника определяются системной ролью.</p>${can('members')?'<button class="primary" data-action="add-member">+ Добавить участника</button>':''}</div><section class="panel table-wrap"><table><thead><tr><th>Участник</th><th>Email</th><th>Системная роль</th><th></th></tr></thead><tbody>${state.p.members.map(m=>`<tr><td>${esc(m.full_name)}${m.active?'':' · заблокирован'}</td><td>${esc(m.email)}</td><td>${badge(m.role)}</td><td>${can('members')?`${m.user_id!==state.p.manager_id?`<button class="link danger" data-action="remove-member" data-id="${m.user_id}">Удалить</button>`:''}`:''}</td></tr>`).join('')}</tbody></table></section>`;}
function reportTab(){const p=state.p;const changes=p.requirements.filter(r=>r.version>1);return `${stats()}<div class="actions"><a href="/api${projectURL()}/report.xlsx" download="report.xlsx">Скачать отчёт Excel</a><button data-action="json-report">Скачать полный отчёт JSON</button><button data-action="print">Печать отчёта</button></div><section class="panel"><div class="panel-header"><h2>Влияние изменений требований</h2></div>${changes.map(r=>{const linked=p.tasks.filter(t=>t.requirement_id===r.id);return `<div class="list-item"><strong>${esc(r.code)} · ${esc(r.title)} · версия ${r.version}</strong>${badge(r.status)}<p class="muted">Связанные задачи: ${linked.length?linked.map(t=>'#'+t.id+' '+esc(t.title)+' ('+esc(labels[t.status])+')').join('; '):'отсутствуют'}</p>${linked.some(t=>t.status==='done')?'<div class="info">Есть завершённые задачи. Руководителю следует проверить, требуют ли изменения повторной разработки или тестирования.</div>':''}</div>`;}).join('')||'<div class="empty">Требований с историей изменений пока нет.</div>'}</section><section class="panel"><div class="panel-header"><h2>Распределение задач</h2></div>${['new','work','review','done'].map(status=>`<div class="list-item"><strong>${labels[status]} · ${p.tasks.filter(t=>t.status===status).length}</strong><progress value="${p.tasks.filter(t=>t.status===status).length}" max="${p.tasks.length||1}" aria-label="${labels[status]}"></progress></div>`).join('')}</section>`;}
async function importForm(entity){
  const destination=projectURL();
  const projects=state.projects.filter(p=>p.id!==state.p.id);
  if(!projects.length)return;
  formModal('Выбрать проект-источник',`<label for="import-source">Проект *</label>
    <select id="import-source" name="source_project_id" required>${projects.map(p=>
      `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select>`,async data=>{
    const source=await api('/projects/'+Number(data.source_project_id));
    if(!source[entity].length)throw new Error('В выбранном проекте нет записей этого типа');
    return ()=>formModal('Выбрать записи',`<fieldset><legend>Записи для копирования</legend>
      ${source[entity].map(row=>`<label class="check-label"><input type="checkbox" name="records" value="${row.id}">${esc(row.title)}</label>`).join('')}
      </fieldset>${entity==='tasks'?'<p class="file-note">Задачи без назначений и связей с требованиями и этапами.</p>':''}`,
      (_,form)=>api(destination+'/import','POST',{source_project_id:source.id,entity,
        ids:[...form.querySelectorAll('[name=records]:checked')].map(el=>Number(el.value))}));
  });
}
async function copyProjectForm(id){
  const source=state.projects.find(p=>p.id===id);
  const candidates=await api('/projects/copy-candidates');
  formModal('Копировать проект',field('Название','name',source.name.slice(0,180)+' — копия','text',true)+
    field('Начало','start_date',today(),'date',true)+field('Окончание','end_date','','date')+
    `<fieldset><legend>Команда копии</legend>${candidates.map(user=>
      `<label class="check-label"><input type="checkbox" name="team" value="${user.id}">
      ${esc(user.full_name+' · '+user.email)}</label>`).join('')}</fieldset>
      <p class="file-note">Требования, задачи, этапы и текущие вложения получат новые ID. Плановые даты сдвинутся на разницу дат начала.</p>`,
    async(data,form)=>{
      delete data.team;
      const user_ids=[...form.querySelectorAll('[name=team]:checked')].map(el=>Number(el.value));
      const result=await api('/projects/'+id+'/copy','POST',{...data,user_ids});
      await openProject(result.id);
    });
}
function projectForm(edit=false){const p=edit?state.p:{};formModal(edit?'Настройки проекта':'Новый проект',`${field('Название','name',p.name,'text',true)}${field('Заказчик','customer',p.customer)}${area('Описание','description',p.description)}<div class="field-pair"><div>${field('Начало','start_date',p.start_date||today(),'date',true)}</div><div>${field('Окончание','end_date',p.end_date,'date')}</div></div>${select('Статус','status',['planned','active','closed'],p.status||'planned')}${edit?`<div class="actions project-lifecycle"><button type="button" data-action="archive-project" data-id="${p.id}">В архив</button></div>`:''}`,async data=>{const result=await api(edit?projectURL():'/projects',edit?'PATCH':'POST',data);if(!edit)state.p=await api('/projects/'+result.id);});}
async function entityForm(entity,id){let r=id?await api(projectURL()+'/'+entity+'/'+id):{};let body=field('Название','title',r.title,'text',true);
if(entity==='requirements')body=field('Код требования','code',r.code||'REQ-','text',true)+body+area('Описание','description',r.description,true)+select('Приоритет','priority',['low','medium','high','critical'],r.priority||'medium')+select('Статус','status',can('approve')?['draft','review','approved','rejected']:['draft','review'],['draft','review'].includes(r.status)||can('approve')?r.status:'draft')+(id?area('Комментарий к изменению статуса','reason'):'');
if(entity==='tasks'){body+=area('Описание','description',r.description)+`<div class="field-pair"><div>${select('Тип','type',!can('tasks')&&state.p.my_role==='DEV'?['dev']:!can('tasks')&&state.p.my_role==='QA'?['test']:['analysis','dev','test','doc'],r.type||'dev')}</div><div>${select('Приоритет','priority',['low','medium','high','critical'],r.priority||'medium')}</div></div>`+select('Статус','status',['new','work','review','done'],r.status||'new')+`<div class="field-pair"><div>${field('Плановое начало','planned_start',r.planned_start,'date')}</div><div>${field('Плановое окончание','planned_end',r.planned_end,'date')}</div></div>`;
for(const [fieldName,entityName,title] of [['requirement_id','requirements','Требование'],['stage_id','stages','Этап']])body+=`<label for="f-${fieldName}">${title}</label><select id="f-${fieldName}" name="${fieldName}"><option value="">Без связи</option>${state.p[entityName].map(v=>`<option value="${v.id}" ${v.id===r[fieldName]?'selected':''}>${esc((v.code?v.code+' · ':'')+v.title)}</option>`).join('')}</select>`;}
if(entity==='tasks'&&!id&&can('assignments'))body+=assigneesFields();
if(entity==='stages')body+=`<div class="field-pair"><div>${field('Начало','start_date',r.start_date||today(),'date',true)}</div><div>${field('Окончание','end_date',r.end_date||today(),'date',true)}</div></div>`+select('Статус','status',['planned','active','done'],r.status||'planned');
if(entity==='documents')body+=select('Тип документа','doc_type',['TZ','SRS','Protocol','Report','Other'],r.doc_type||'TZ')+area('Содержимое / описание','content',r.content)+'<label for="attachment">Файл (до 5 МиБ)</label><input type="file" id="attachment"><p class="file-note">'+esc(r.filename?'Текущий файл: '+r.filename+'. Новый файл заменит его в следующей версии.':'Файл необязателен. Доступен только участникам проекта.')+'</p>';
formModal((id?'Изменить: ':'Добавить: ')+labels[entity].toLowerCase(),body,async (data,form)=>{if(entity==='tasks'&&!id&&can('assignments'))data.user_ids=selectedAssignees(form);if(['requirements','documents'].includes(entity)&&id)data.version=r.version;if(entity==='documents'){data.filename=r.filename||'';data.file_base64=r.file_base64||'';const file=$('#attachment').files[0];if(file){if(file.size>5*1024*1024)throw new Error('Размер файла превышает 5 МиБ');data.filename=file.name;data.file_base64=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=()=>reject(new Error('Не удалось прочитать файл'));reader.readAsDataURL(file);});}}
await api(projectURL()+'/'+entity+(id?'/'+id:''),id?'PATCH':'POST',data);});}
async function detail(entity,id){const r=await api(projectURL()+'/'+entity+'/'+id);const editable=entity==='tasks'?can('tasks'):can(entity);let body=`<div class="project-meta"><span>${badge(r.status||r.doc_type)} ${r.priority?badge(r.priority):''}</span><span>${r.code?esc(r.code)+' · ':''}${r.version?'Версия '+r.version:''}</span></div><div class="detail-text">${esc(r.description||r.content||'Описание отсутствует.')}</div>`;
if(entity==='tasks'){const t=state.p.tasks.find(t=>t.id===id);body+=`<p class="muted">Срок: ${date(r.planned_start)} — ${date(r.planned_end)}<br>Исполнители: ${esc(t.assignee_ids.map(uid=>state.p.members.find(m=>m.user_id===uid)?.full_name).join(', ')||'не назначены')}<br>Требование: ${esc(state.p.requirements.find(q=>q.id===r.requirement_id)?.code||'нет')} · Этап: ${esc(state.p.stages.find(q=>q.id===r.stage_id)?.title||'нет')}</p>`;if(canTask(t))body+=`<div class="task-status-control">${select('Статус задачи','detail_status',['new','work','review','done'],r.status)}<button type="button" data-action="set-status" data-id="${id}">Изменить статус</button></div>`;}
if(entity==='tasks'&&!id&&can('assignments'))body+=assigneesFields();
if(entity==='stages')body+=`<p>Период: ${date(r.start_date)} — ${date(r.end_date)}</p>`;
body+=`<div class="actions">${editable?`<button data-action="edit-entity" data-entity="${entity}" data-id="${id}">Редактировать</button>`:''}${['requirements','documents'].includes(entity)?`<button data-action="versions" data-entity="${entity}" data-id="${id}">История версий</button>`:''}${entity==='tasks'&&can('assignments')?`<button data-action="assign" data-id="${id}">Назначить исполнителей</button>`:''}${r.filename?`<button data-action="download-file" data-id="${id}">Скачать ${esc(r.filename)}</button>`:''}${state.p.my_role==='ADMIN'&&!state.p.archived_at?`<button class="danger" data-action="delete-entity" data-entity="${entity}" data-id="${id}">Удалить</button>`:''}</div>`;
if(entity!=='stages'){body+=`<section class="comments"><h3>Обсуждение</h3>${state.p.comments.filter(c=>c.entity_type===entity&&c.entity_id===id).map(c=>`<div class="comment"><strong>${esc(c.author)}</strong> <small>${date(c.created_at)}</small><p>${esc(c.text)}</p></div>`).join('')||'<p class="muted">Комментариев пока нет.</p>'}${can('comments')?`<form id="comment-form"><label for="comment">Комментарий <span class="required-mark" aria-hidden="true">*</span></label><textarea id="comment" name="text" required maxlength="5000"></textarea><p class="error" role="alert"></p><div class="modal-footer"><button class="primary">Отправить</button></div></form>`:''}</section>`;}
modal(r.title,body);if($('#comment-form'))$('#comment-form').onsubmit=async e=>{
  e.preventDefault();const form=e.currentTarget;if(form.dataset.busy)return;
  form.dataset.busy='true';const button=$('button',form);button.disabled=true;let saved=false;
  try{await api(projectURL()+'/comments','POST',{entity_type:entity,entity_id:id,text:$('[name=text]',form).value});saved=true;$('[name=text]',form).value='';}
  catch(error){$('.error',form).textContent=error.message;}
  finally{delete form.dataset.busy;button.disabled=false;}
  if(saved){try{await refresh();await detail(entity,id);}catch(error){toast('Комментарий сохранён. Обновите данные: '+error.message);}}
};}
async function versions(entity,id){const rows=await api(projectURL()+'/'+entity+'/'+id+'/versions');modal('История версий',rows.map(v=>`<article class="history"><h3>Версия ${v.version} · ${date(v.changed_at)}</h3><small>Автор: ${esc(state.p.members.find(m=>m.user_id===v.changed_by)?.full_name||'#'+v.changed_by)}</small><p><strong>${esc(v.snapshot.title)}</strong><br>${esc(v.snapshot.description||v.snapshot.content||'')}</p>${v.snapshot.status?badge(v.snapshot.status):''}${v.reason?`<p>Причина: ${esc(v.reason)}</p>`:''}${v.snapshot.filename?`<p>Файл: ${esc(v.snapshot.filename)} <button data-action="download-version" data-entity="${entity}" data-id="${id}" data-version="${v.version}">Скачать эту версию</button></p>`:''}</article>`).join(''));}
function download(name,data,type){const url=URL.createObjectURL(new Blob([data],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function downloadAttachment(r){const bytes=Uint8Array.from(atob(r.file_base64),c=>c.charCodeAt(0));download(r.filename,bytes,'application/octet-stream');}
async function memberForm(){
  const candidates=await api(projectURL()+'/member-candidates');
  const available=candidates.filter(u=>!state.p.members.some(m=>m.user_id===u.id));
  if(!available.length){toast('Все доступные пользователи уже в команде');return;}
  formModal('Добавить участника',`<label for="f-user_id">Пользователь *</label>
    <select id="f-user_id" name="user_id" required>${available.map(u=>`<option value="${u.id}">${esc(u.full_name+' · '+u.email)}</option>`).join('')}</select>`,
    data=>api(projectURL()+'/members','POST',{user_id:Number(data.user_id)}));
}
function assigneesFields(selected=[]){
  return `<fieldset><legend>Исполнители</legend>${state.p.members.filter(m=>m.active&&m.can_take_tasks).map(m=>
    `<label class="check-label"><input name="assignees" type="checkbox" value="${m.user_id}"
    ${selected.includes(m.user_id)?'checked':''}>${esc(m.full_name)} · ${esc(labels[m.role])}</label>`).join('')
    ||'<p class="muted">Нет доступных исполнителей</p>'}</fieldset>`;
}
function selectedAssignees(form){
  return [...form.querySelectorAll('[name=assignees]:checked')].map(el=>Number(el.value));
}
async function assignForm(id){
  const task=state.p.tasks.find(t=>t.id===id);
  formModal('Исполнители задачи',assigneesFields(task.assignee_ids),
    (_,form)=>api(projectURL()+'/tasks/'+id+'/assignments','POST',{user_ids:selectedAssignees(form)}));
}
const permissionLabels={projects:'Создание и настройки проектов',members:'Состав команды',requirements:'Требования',
  approve:'Согласование требований',tasks:'Редактирование любых задач',task_status:'Статус назначенных задач',
  task_create:'Создание задач',assignments:'Назначение исполнителей',documents:'Документы',stages:'Этапы',comments:'Комментарии'};
function permissionsForm(user){
  return `<fieldset><legend>Права во всей системе</legend><p class="file-note">ADMIN всегда имеет полный доступ.</p>
    ${Object.entries(permissionLabels).map(([key,title])=>{
      const value=user.permissions[key];
      return `<label for="perm-${key}">${title}</label><select name="perm_${key}" id="perm-${key}">
        <option value="">По системной роли</option><option value="yes" ${value===true?'selected':''}>Разрешить</option>
        <option value="no" ${value===false?'selected':''}>Запретить</option></select>`;
    }).join('')}</fieldset>`;
}
async function usersPage(){state.page='users';state.users=await api('/users');state.p=null;shell(`<div class="heading"><div><div class="eyebrow">Администрирование</div><h1>Команда и доступ</h1><p>Учётные записи системы. Участие в проектах настраивается отдельно.</p></div>${state.user.role==='ADMIN'?'<button class="primary" data-action="new-user">+ Пользователь</button>':''}</div><section class="panel table-wrap"><table class="users-table"><thead><tr><th>Имя</th><th>Email</th><th>Системная роль</th><th>Доступ</th><th></th></tr></thead><tbody>${state.users.map(u=>`<tr><td>${esc(u.full_name)}</td><td>${esc(u.email)}</td><td>${badge(u.role)}</td><td>${u.active?'Активен':'Заблокирован'}</td><td>${state.user.role==='ADMIN'&&u.id!==state.user.id?`<button data-action="edit-user" data-id="${u.id}">Редактировать</button> <button data-action="toggle-user" data-id="${u.id}">${u.active?'Заблокировать':'Разблокировать'}</button>`:''}</td></tr>`).join('')}</tbody></table></section>`);}
document.addEventListener('click',async e=>{const b=e.target.closest('[data-action]');if(!b)return;if(b.dataset.busy)return;b.dataset.busy='true';const id=Number(b.dataset.id),entity=b.dataset.entity;try{switch(b.dataset.action){
case 'retry':await bootstrap();break;case 'close':$('#modal').close();break;case 'projects':await loadProjects();break;case 'refresh':await refresh();break;case 'open-project':await openProject(id);break;case 'tab':state.tab=b.dataset.tab;state.search='';locationFor(currentPath());renderProject();break;case 'delete-project':
  if(confirm('Удалить проект, задачи, документы и историю навсегда?')){
    await api('/projects/'+id,'DELETE',{});
    await loadProjects();
  }
  break;
case 'archive-project':
case 'restore-project':
  if(b.dataset.action==='restore-project'||confirm('Перенести проект в архив?')) {
    await api('/projects/'+id+'/archive','PATCH',{archived:b.dataset.action==='archive-project'});
    $('#modal').close();await loadProjects();
  }
  break;
case 'import-entities':await importForm(entity);break;
case 'copy-project':await copyProjectForm(id);break;
case 'new-project':projectForm();break;case 'edit-project':projectForm(true);break;case 'new-entity':await entityForm(entity);break;case 'edit-entity':await entityForm(entity,id);break;case 'detail':await detail(entity,id);break;case 'versions':await versions(entity,id);break;case 'task-view':state.taskView=state.taskView==='board'?'table':'board';renderProject();break;
case 'logout':await api('/logout','POST',{});state.user=null;history.replaceState({},'','/login');renderLogin();break;
case 'add-member':await memberForm();break;
case 'remove-member':if(confirm('Удалить участника из проекта?')){await api(projectURL()+'/members','DELETE',{user_id:id});await refresh();}break;
case 'requirement-status':{
  const row=state.p.requirements.find(r=>r.id===id);
  const statuses=can('approve')?['draft','review','approved','rejected']:['draft','review'];
  formModal('Изменить статус требования',select('Статус','status',statuses,row.status)+
    area('Комментарий','reason','',true),data=>api(projectURL()+'/requirements/'+id,'PATCH',{...data,version:row.version}));
  break;
}
case 'assign':await assignForm(id);break;case 'set-status':await api(projectURL()+'/tasks/'+id,'PATCH',{status:$('#f-detail_status').value});await refresh();await detail('tasks',id);toast('Статус изменён');break;
case 'delete-entity':if(confirm('Удалить запись и её историю? Это действие нельзя отменить.')){await api(projectURL()+'/'+entity+'/'+id,'DELETE',{});$('#modal').close();await refresh();}break;
case 'download-file':downloadAttachment(await api(projectURL()+'/documents/'+id));break;
case 'download-version':{const rows=await api(projectURL()+'/'+entity+'/'+id+'/versions');downloadAttachment(rows.find(r=>r.version===Number(b.dataset.version)).snapshot);break;}
case 'json-report':download('report.json',JSON.stringify(await api(projectURL()+'/report'),null,2),'application/json');break;case 'print':window.print();break;case 'users':await navigate('/admin/users');break;
case 'edit-user':{const u=state.users.find(u=>u.id===id);formModal('Учётная запись',field('Имя и фамилия','full_name',u.full_name,'text',true)+field('Email','email',u.email,'email',true)+select('Системная роль','role',['ADMIN','PM','ANALYST','DEV','QA','VIEWER'],u.role)+field('Новый пароль (необязательно)','password','','password')+permissionsForm(u),data=>{
  const permissions={};
  for(const key of Object.keys(permissionLabels)){const value=data['perm_'+key];if(value)permissions[key]=value==='yes';delete data['perm_'+key];}
  if(Object.keys(permissionLabels).some(k=>permissions[k]!==u.permissions[k]))data.permissions=permissions;
  if(!data.password)delete data.password;
  for(const key of ['email','full_name','role'])if(data[key]===u[key])delete data[key];
  return api('/users/'+id,'PATCH',data);
});break;}
case 'toggle-user':await api('/users/'+id,'PATCH',{active:!state.users.find(u=>u.id===id).active});await usersPage();break;
case 'new-user':formModal('Новый пользователь',field('Полное имя','full_name','','text',true)+field('Email','email','','email',true)+field('Начальный пароль','password','','password',true)+'<p class="file-note">От 12 символов: A–Z, a–z, цифра и спецсимвол.</p>'+select('Системная роль','role',['PM','ANALYST','DEV','QA','VIEWER','ADMIN'],'DEV'),async data=>{await api('/users','POST',data);});break;
case 'password':formModal('Сменить пароль',field('Текущий пароль','current_password','','password',true)+field('Новый пароль','password','','password',true),async data=>{await api('/password','POST',data);state.user=null;history.replaceState({},'','/login');});break;
}}catch(error){toast(error.message);}finally{delete b.dataset.busy;}});
document.addEventListener('change',async e=>{
  const input=e.target;if(!input.dataset.taskStatus||input.disabled)return;
  const previous=state.p.tasks.find(t=>t.id===Number(input.dataset.taskStatus))?.status;
  input.disabled=true;let saved=false;
  try{await api(projectURL()+'/tasks/'+input.dataset.taskStatus,'PATCH',{status:input.value});saved=true;await refresh();toast('Статус изменён');}
  catch(error){if(!saved)input.value=previous;toast((saved?'Статус сохранён. Обновите данные: ':'')+error.message);}
  finally{input.disabled=false;}
});
$('#modal').addEventListener('cancel',e=>{if($('#modal [data-busy]'))e.preventDefault();});
document.addEventListener('input',e=>{if(e.target.id!=='search')return;const pos=e.target.selectionStart;state.search=e.target.value;$('#tab-content').innerHTML=renderTab();$('#search').focus();$('#search').setSelectionRange(pos,pos);});
async function bootstrap(){
  try{Object.assign(state,await api('/me'));const next=new URLSearchParams(location.search).get('next');await navigate(location.pathname==='/login'?(next?.startsWith('/')&&!next.startsWith('//')?next:'/projects'):location.pathname,true);}
  catch(error){if(error.status===401){renderLogin();}else{$('#app').innerHTML=`<main class="loading"><p role="alert">${esc(error.message)}</p><button data-action="retry">Повторить загрузку</button></main>`;}}
}
