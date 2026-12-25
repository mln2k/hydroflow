'use strict';
const sections = {overview:'Обзор',requirements:'Требования',tasks:'Задачи',stages:'Этапы',documents:'Документы',members:'Команда',report:'Отчёты',audit:'История'};
const routes = {report:'reports',audit:'activity'};
const globalTitles = {projects:'Проекты',account:'Личный кабинет',feedback:'Обратная связь',help:'Справка',users:'Команда и доступ',adminFeedback:'Обращения пользователей'};
const feedbackTypes = {question:'Вопрос',bug:'Ошибка',suggestion:'Предложение'};
const feedbackStatuses = {new:'Новое',work:'В работе',closed:'Закрыто'};
let navigating = false;

function currentPath(){return state.p?projectURL()+'/'+(routes[state.tab]||state.tab):({users:'/admin/users',adminFeedback:'/admin/feedback'}[state.page]||'/'+state.page);}
function locationFor(path,replace=false){if(location.pathname!==path)(replace?history.replaceState:history.pushState).call(history,{},'',path);}
function navLink(path,title){return `<a data-nav href="${esc(path)}" ${currentPath()===path?'aria-current="page" class="active"':''}>${esc(title)}</a>`;}
function updateClock(){
  const clock=$('[data-local-clock]');
  if(clock)clock.textContent=new Date().toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});
}
setInterval(updateClock,1000);
function projectMenu(){
  const projects=state.projects.filter(p=>!p.archived_at||p.id===state.p?.id);
  if(!projects.length)return '';
  return `<details class="project-menu" ${state.page==='projects'||state.p?'open':''}>
    <summary>Доступные проекты</summary>
    ${projects.map(p=>`<div class="project-menu-item">
      ${navLink('/projects/'+p.id+'/overview',p.name)}
      ${state.p?.id===p.id?Object.entries(sections).filter(([key])=>key!=='overview').map(([key,title])=>
        navLink(projectURL()+'/'+(routes[key]||key),title)).join(''):''}</div>`).join('')}
  </details>`;
}
function shell(content){
  const title=state.p?sections[state.tab]:globalTitles[state.page];
  document.title=title+' · ГидроFlow';
  const breadcrumbs=state.page==='projects'&&!state.p?'<span aria-current="page">Проекты</span>':`<a data-nav href="/projects">Проекты</a>${state.p?`<span aria-hidden="true"> → </span><a data-nav href="${projectURL()}/overview">${esc(state.p.name)}</a>`:''}<span aria-hidden="true"> → </span><span aria-current="page">${esc(title)}</span>`;
  $('#app').innerHTML=`<div class="shell"><button class="menu-toggle" aria-controls="navigation" aria-expanded="false">Меню</button><aside class="sidebar" id="navigation"><a class="brand" data-nav href="/projects">Гидро<span>Flow</span></a><small>Управление разработкой ПО</small><nav aria-label="Основное меню">${navLink('/projects','Проекты')}${projectMenu()}${navLink('/account','Личный кабинет')}${navLink('/feedback','Обратная связь')}${navLink('/help','Справка')}${state.user.role==='ADMIN'?navLink('/admin/users','Команда и доступ')+navLink('/admin/feedback','Обращения пользователей'):''}</nav><div class="spacer"></div><button data-action="password">Сменить пароль</button><button data-action="logout">Выйти</button><div class="identity">${esc(state.user.full_name)}<br><small>Системная роль: ${esc(labels[state.user.role])}</small></div></aside><main class="main" id="main-content" tabindex="-1"><header class="topbar"><nav aria-label="Хлебные крошки">${breadcrumbs}</nav><div class="topbar-actions"><a data-nav href="/help">Инструкция</a><time data-local-clock></time></div></header><div class="content">${content}</div></main></div>`;
  updateClock();
  $('.menu-toggle').onclick=()=>{const open=$('.menu-toggle').getAttribute('aria-expanded')!=='true';$('.menu-toggle').setAttribute('aria-expanded',String(open));$('.sidebar').classList.toggle('is-open',open);};
}
async function loadProjects(){state.projects=await api('/projects');state.page='projects';state.p=null;locationFor('/projects');renderProjects();}
async function openProject(id){state.p=await api('/projects/'+id);state.page='project';state.tab='overview';state.search='';locationFor(currentPath());renderProject();}
async function refresh(){if(!state.user){renderLogin();return;}if(state.p){state.projects=await api('/projects');state.p=await api(projectURL());locationFor(currentPath());renderProject();}else await navigate(currentPath(),true);}
async function navigate(path,replace=false){
  if(navigating)return;
  navigating=true;
  try{
    if(path==='/'||path==='/login')path='/projects';
    const match=path.match(/^\/projects\/([1-9][0-9]*)\/(overview|requirements|tasks|stages|documents|members|reports|activity)$/);
    if(match){state.projects=await api('/projects');const p=await api('/projects/'+match[1]);state.p=p;state.page='project';state.tab=({reports:'report',activity:'audit'})[match[2]]||match[2];state.search='';renderProject();}
    else if(path==='/projects'){state.projects=await api('/projects');state.p=null;state.page='projects';renderProjects();}
    else if(path==='/account')await accountPage();
    else if(path==='/feedback')await feedbackPage(false);
    else if(path==='/admin/feedback')await feedbackPage(true);
    else if(path==='/admin/users'){if(state.user.role!=='ADMIN')throw new Error('Недостаточно прав');await usersPage();}
    else if(path==='/help'){state.p=null;state.page='help';helpPage();}
    else throw new Error('Страница не найдена');
    locationFor(path,replace);$('#main-content')?.focus({preventScroll:true});
  }catch(error){if(error.status===401)return;state.p=null;$('#app').innerHTML=`<main class="loading" id="main-content"><h1>Не удалось открыть страницу</h1><p role="alert">${esc(error.message)}</p><a href="${esc(path)}">Повторить загрузку</a> · <a href="/projects">Проекты</a></main>`;}
  finally{navigating=false;}
}
async function accountPage(){
  const data=await api('/account');state.p=null;state.page='account';state.user=data.user;
  shell(`<h1>Личный кабинет</h1><section class="panel panel-body"><h2>Мои данные</h2><dl><dt>Имя</dt><dd>${esc(data.user.full_name)}</dd><dt>Email</dt><dd>${esc(data.user.email)}</dd><dt>Системная роль</dt><dd>${esc(labels[data.user.role])}</dd></dl><p>Email используется для входа и здесь не изменяется. Роли в проектах назначает руководитель.</p><div class="actions"><button id="edit-profile">Изменить имя</button><button data-action="password">Сменить пароль</button></div></section><section class="panel panel-body"><h2>Доступные проекты</h2>${data.projects.map(p=>`<p><a data-nav href="/projects/${p.id}/overview">${esc(p.name)}</a></p>`).join('')||'<p>Доступных проектов нет.</p>'}</section><section class="panel panel-body"><h2>Назначенные мне задачи</h2>${data.tasks.map(t=>`<p><a data-nav href="/projects/${t.project_id}/tasks">${esc(t.title)}</a> · ${esc(t.project_name)} · ${badge(t.status)} · срок ${date(t.planned_end)}</p>`).join('')||'<p>Назначенных задач нет.</p>'}</section>`);
  $('#edit-profile').onclick=()=>formModal('Изменить имя',field('Полное имя','full_name',data.user.full_name,'text',true),data=>api('/account','PATCH',data));
}
async function feedbackPage(admin){
  const rows=await api(admin?'/admin/feedback':'/feedback');state.p=null;state.page=admin?'adminFeedback':'feedback';
  shell(`<h1>${admin?'Обращения пользователей':'Обратная связь'}</h1><p>Вопросы о работе HydroFlow, сообщения об ошибках и предложения. Не указывайте пароли и конфиденциальные данные.</p>${admin?'':`<section class="panel panel-body"><h2>Новое обращение</h2><form id="feedback-form">${field('Тема','subject','','text',true)}<label for="f-category">Тип обращения</label><select id="f-category" name="category">${Object.entries(feedbackTypes).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select>${area('Текст обращения','body','',true)}<p class="file-note">До 5 новых обращений в час. Ответ появится в списке ниже.</p><p class="error" role="alert"></p><button class="primary">Отправить обращение</button></form></section>`}<section class="panel panel-body"><h2>${admin?'Все обращения':'Мои обращения'}</h2>${rows.map(r=>`<article class="feedback-item"><h3><button class="link" data-feedback="${r.id}">${esc(r.subject)}</button></h3><p>${esc(feedbackTypes[r.category])} · ${esc(feedbackStatuses[r.status])} · ${date(r.created_at)}${admin?' · '+esc(r.author)+' · '+esc(r.email):''}</p><p class="detail-text">${esc(r.body)}</p>${r.reply?`<h4>Ответ администратора</h4><p class="detail-text">${esc(r.reply)}</p>`:''}</article>`).join('')||'<p>Обращений пока нет.</p>'}</section>`);
  document.querySelectorAll('[data-feedback]').forEach(b=>b.onclick=async()=>{
    try{const r=await api('/feedback/'+b.dataset.feedback);const body=`<p>${esc(feedbackTypes[r.category])} · ${date(r.created_at)}</p><p class="detail-text">${esc(r.body)}</p>`;
      if(admin)formModal(r.subject,body+`<label for="f-status">Статус обращения</label><select id="f-status" name="status">${Object.entries(feedbackStatuses).map(([k,v])=>`<option value="${k}" ${k===r.status?'selected':''}>${v}</option>`).join('')}</select>`+area('Ответ администратора','reply',r.reply),data=>api('/admin/feedback/'+r.id,'PATCH',{...data,version:r.version}));
      else modal(r.subject,body+`<p>Статус: ${esc(feedbackStatuses[r.status])}</p><h3>Ответ администратора</h3><p class="detail-text">${esc(r.reply||'Ответ ещё не получен.')}</p>`);
    }catch(error){toast(error.message);}
  });
  const form=$('#feedback-form');if(!form)return;
  $('#f-subject').maxLength=160;$('#f-body').maxLength=10000;
  const requestKey=crypto.randomUUID();
  form.onsubmit=async e=>{e.preventDefault();if(form.dataset.busy)return;form.dataset.busy='true';form.setAttribute('aria-busy','true');const b=$('button',form);b.disabled=true;
    let saved=false;try{await api('/feedback','POST',{...Object.fromEntries(new FormData(form)),request_key:requestKey});saved=true;}catch(error){$('.error',form).textContent=error.message;}finally{delete form.dataset.busy;form.removeAttribute('aria-busy');b.disabled=false;}
    if(saved){toast('Обращение сохранено');try{await feedbackPage(false);}catch(error){b.disabled=true;$('.error',form).textContent='Обращение сохранено. Обновите страницу: '+error.message;}}
  };
}
function helpPage(){
  shell(`<h1>Справка</h1>
    <section class="panel panel-body"><h2>Проекты и архив</h2>
      <p>Откройте «Проекты» или выберите проект в боковом меню. Разделы открытого проекта расположены под его названием.</p>
      <p>Пользователь с правом редактирования проектов может перенести проект в архив из его настроек, затем восстановить его из списка проектов. Архив доступен для чтения. Администратор может удалить проект из архива без возможности восстановления.</p>
    </section>
    <section class="panel panel-body"><h2>Требования, задачи и документы</h2>
      <p>Изменить статус требования можно из списка или из карточки. Комментарий сохраняется в истории версий. При создании задачи пользователь с правом назначения может сразу выбрать исполнителей.</p>
      <p>Нажмите на название документа, чтобы скачать файл. Если файла нет, откроется карточка. Для документа с файлом карточка и история доступны отдельной кнопкой. В отчётах можно скачать книгу Excel.</p>
    </section>
    <section class="panel panel-body"><h2>Копирование</h2>
      <p>«Копировать из проекта» переносит выбранные записи в текущий проект как новые. У отдельных задач снимаются привязки и назначения. При копировании целого проекта пересоздаются связи задач с требованиями и этапами, переносятся текущие вложения и сдвигаются плановые даты. Прежняя история, комментарии и назначения в копию не входят. Команда и даты проекта задаются в форме.</p>
    </section>
    <section class="panel panel-body"><h2>Пользователи и доступ</h2>
      <p>Системная роль действует во всех доступных пользователю проектах. Администратор может задать индивидуальные разрешения в разделе «Команда и доступ». Для новой учётной записи введите имя и фамилию кириллицей и email в домене .ru. Исключения предусмотрены для имени администратора и адресов, создаваемых учебными командами.</p>
      <p>Новый пароль должен содержать 12–128 символов, включая прописную и строчную латинские буквы, цифру и спецсимвол. Изменить свой пароль можно в личном кабинете. В разделе «Обратная связь» можно отправить обращение и посмотреть ответ.</p>
    </section>`);
}
document.addEventListener('click',async e=>{const a=e.target.closest('a[data-nav]');if(!a||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button!==0)return;e.preventDefault();await navigate(a.getAttribute('href'));});
window.addEventListener('popstate',()=>navigate(location.pathname,true));
bootstrap();
