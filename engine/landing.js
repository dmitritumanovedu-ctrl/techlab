// =====================================================================
//  TechLab · стартовая страница для гостя (лендинг, ноябрь 2026)
//  Первый экран с быстрым входом (ученик / родитель / учитель), три кабинета,
//  «Вручную или с TechLab», ИИ, вся картина, сценарии, 4 шага, отзыв.
//  Вызывается из home.js → portal(). Стили — в theme-tl3.css (классы .ld-*).
// =====================================================================
import { firebaseConfig } from "../firebase-config.js";
import { LANG } from "./i18n.js?v=1";

const BASE = String(firebaseConfig.databaseURL || "").replace(/\/+$/, "");
const L3 = (ru, ro, en) => ({ ru, ro, en })[LANG] || ru;
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const I = (name) => `<span class="ld-i" aria-hidden="true">${ICONS[name] || ""}</span>`;

// простые иконки (линии), чтобы не тянуть шрифт иконок
const svg = (p) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const ICONS = {
  home: svg('<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>'),
  spark: svg('<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>'),
  chart: svg('<path d="M4 19V5"/><path d="M4 19h16"/><path d="M8 15l3-4 3 2 5-6"/>'),
  heart: svg('<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>'),
  bag: svg('<rect x="5" y="7" width="14" height="13" rx="3"/><path d="M9 7V5a3 3 0 0 1 6 0v2"/><path d="M9 12h6"/>'),
  board: svg('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>'),
  check: svg('<path d="M5 12l5 5 9-10"/>'),
  x: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  door: svg('<path d="M14 4h5v16h-5"/><path d="M10 8l4 4-4 4"/><path d="M14 12H3"/>'),
  google: '<svg width="18" height="18" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.6-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.5z"/></svg>',
  users: svg('<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14c2.8 0 5 2.2 5 5"/>'),
  brain: svg('<path d="M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 3 3V4z"/><path d="M15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-3 3V4z"/>'),
  folder: svg('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'),
  user: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8"/>'),
  cols: svg('<rect x="3" y="4" width="5" height="16" rx="1"/><rect x="10" y="4" width="5" height="16" rx="1"/><rect x="17" y="4" width="4" height="16" rx="1"/>'),
  school: svg('<path d="M3 10l9-5 9 5-9 5z"/><path d="M7 12v5c3 2 7 2 10 0v-5"/>'),
  list: svg('<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6h.01M4 12h.01M4 18h.01"/>'),
  sword: svg('<path d="M14 4l6 0 0 6-9 9-3-3z"/><path d="M5 16l3 3M4 20l2-2"/>'),
  cert: svg('<circle cx="12" cy="9" r="5"/><path d="M9 13l-2 8 5-3 5 3-2-8"/>'),
  target: svg('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".5"/>'),
  send: svg('<path d="M4 12l16-8-6 16-3-6z"/><path d="M11 14l9-10"/>'),
  msg: svg('<path d="M4 5h16v11H9l-5 4z"/>'),
};

export function landingHtml() {
  const rooms = [
    ["co", "bag", L3("Ученик", "Elev", "Student"), [L3("Домашка со сроками и файлами", "Teme cu termene și fișiere", "Homework with deadlines and files"), L3("Тесты, квесты и тренажёры", "Teste, misiuni și exerciții", "Tests, quests and practice"), L3("Сообщения учителю", "Mesaje către profesor", "Messages to the teacher")], L3("Войти по коду", "Intră cu codul", "Sign in with a code"), "st"],
    ["gr", "heart", L3("Родитель", "Părinte", "Parent"), [L3("Оценки и домашка ребёнка", "Notele și temele copilului", "Your child's grades and homework"), L3("Объявления учителя", "Anunțurile profesorului", "Teacher announcements"), L3("Несколько детей — один вход", "Mai mulți copii — o singură intrare", "Several children — one sign-in")], L3("Войти по коду", "Intră cu codul", "Sign in with a code"), "pa"],
    ["bl", "board", L3("Учитель", "Profesor", "Teacher"), [L3("Классы, коды, домашка", "Clase, coduri, teme", "Classes, codes, homework"), L3("Тесты с ИИ и автопроверка", "Teste cu AI și verificare automată", "AI tests and auto-checking"), L3("Результаты и разбор ошибок", "Rezultate și analiza greșelilor", "Results and mistake review")], L3("Начать бесплатно", "Începe gratuit", "Start for free"), "te"],
  ];
  const man = [L3("Писать каждый вопрос с нуля", "Fiecare întrebare scrisă de la zero", "Writing every question from scratch"), L3("Раздавать листки и диктовать ДЗ", "Fișe pe hârtie și teme dictate", "Handing out sheets, dictating homework"), L3("Проверять одинаковые ответы стопками", "Verificarea teancurilor de răspunsuri", "Checking piles of identical answers"), L3("Переносить оценки в таблицу", "Copierea notelor în tabel", "Copying grades into a spreadsheet"), L3("Отвечать родителям на звонки", "Răspunsuri la telefon pentru părinți", "Answering parents' phone calls")];
  const tl = [L3("Черновик теста за минуты — вы правите", "Ciornă de test în câteva minute", "A test draft in minutes — you edit"), L3("ДЗ в комнате ученика одним нажатием", "Tema în camera elevului dintr-un clic", "Homework in each student's room in one click"), L3("Закрытые вопросы проверяются сами", "Întrebările închise se verifică singure", "Closed questions grade themselves"), L3("Баллы и средние — автоматически", "Punctaje și medii — automat", "Scores and averages — automatic"), L3("Родитель видит всё в своём кабинете", "Părintele vede totul în cabinetul său", "Parents see everything in their own area")];
  const ai = [["spark", L3("Тест с ИИ за минуты", "Test cu AI în câteva minute", "An AI test in minutes"), L3("Укажите тему и класс — ИИ предложит вопросы, вы доработаете", "Alegeți tema — AI propune întrebări, dvs. le ajustați", "Pick a topic — AI suggests questions, you refine them")],
    ["brain", L3("Проверка развёрнутых ответов", "Verificarea răspunsurilor deschise", "Checking open answers"), L3("Несколько нейросетей сверяют оценку, последнее слово — ваше", "Mai multe rețele compară nota, decizia finală e a dvs.", "Several AI models compare scores; you have the final say")],
    ["users", L3("Одна тема — много классов", "O temă — mai multe clase", "One topic — many classes"), L3("Каждому классу свой срок", "Fiecare clasă cu termenul ei", "Each class gets its own deadline")],
    ["folder", L3("Общие материалы коллег", "Materiale comune ale colegilor", "Shared materials"), L3("Делитесь тестами внутри школы", "Partajați teste în școală", "Share tests within your school")]];
  const lv = [["user", L3("Ученик", "Elev", "Student"), L3("свои оценки, домашка и достижения", "notele, temele și realizările sale", "own grades, homework and awards")],
    ["board", L3("Класс", "Clasa", "Class"), L3("кто понял, а кому нужна помощь", "cine a înțeles și cine are nevoie de ajutor", "who got it and who needs help")],
    ["cols", L3("Параллель", "Paralela", "Year group"), L3("темы, которые всем даются трудно", "temele grele pentru toți", "topics everyone finds hard")],
    ["school", L3("Школа", "Școala", "School"), L3("прогресс за четверть и полугодие", "progresul pe trimestru și semestru", "progress by term")]];
  const sc = [["list", L3("Контрольные и тесты", "Lucrări și teste", "Quizzes and tests"), "bl"], ["home", L3("Домашние задания", "Teme pentru acasă", "Homework"), "co"], ["sword", L3("Квесты и миссии", "Misiuni și aventuri", "Quests and missions"), "vi"],
    ["cert", L3("Подготовка к БАК", "Pregătire pentru BAC", "Exam preparation"), "gr"], ["target", L3("Тренажёры для повторения", "Exerciții de repetare", "Practice drills"), "sk"], ["msg", L3("Связь с учителем", "Legătura cu profesorul", "Talk to the teacher"), "am"]];
  const st = [["google", L3("Войдите", "Intrați", "Sign in"), L3("Через Google — без паролей и анкет", "Cu Google — fără parole", "With Google — no passwords"), "bl"],
    ["school", L3("Создайте класс", "Creați clasa", "Create a class"), L3("Предмет, класс и коды учеников", "Disciplina, clasa și codurile elevilor", "Subject, class and student codes"), "gr"],
    ["send", L3("Выдайте задание", "Dați o sarcină", "Assign work"), L3("Домашку, тест или квест — на любом устройстве", "Temă, test sau misiune — pe orice dispozitiv", "Homework, a test or a quest — on any device"), "co"],
    ["chart", L3("Смотрите и действуйте", "Analizați și acționați", "Review and act"), L3("Результаты, пробелы, следующий урок", "Rezultate, lacune, lecția următoare", "Results, gaps, next lesson"), "vi"]];

  return `<div class="ld">
  <section class="ld-hero">
    <div class="ld-hero-l">
      <span class="ld-pill">${esc(L3("Для учеников, родителей и учителей", "Pentru elevi, părinți și profesori", "For students, parents and teachers"))}</span>
      <h1>${esc(L3("Уроки — ваши.", "Lecțiile — ale voastre.", "The lessons are yours."))}<br><span>${esc(L3("Рутина — наша.", "Rutina — a noastră.", "The routine is ours."))}</span></h1>
      <p>${esc(L3("Домашка, тесты и проверка — в одной платформе. TechLab сам считает баллы, напоминает о сроках и показывает, кому нужна помощь, ещё до следующего урока.",
        "Teme, teste și verificare — într-o singură platformă. TechLab calculează punctajele, amintește termenele și arată cine are nevoie de ajutor.",
        "Homework, tests and checking — in one platform. TechLab scores the work, reminds about deadlines and shows who needs help before the next lesson."))}</p>
      <div class="ld-chips"><span class="co">${I("home")}${esc(L3("Домашка онлайн", "Teme online", "Online homework"))}</span><span class="gr">${I("spark")}${esc(L3("ИИ-проверка", "Verificare AI", "AI checking"))}</span><span class="vi">${I("sword")}${esc(L3("Квесты", "Misiuni", "Quests"))}</span><span class="sk">${I("msg")}${esc(L3("Сообщения", "Mesaje", "Messages"))}</span></div>
      <p class="ld-small">${I("check")}${esc(L3("Без карты · настройка за 5 минут · RU / RO / EN · приложение в Microsoft Store и Google Play", "Fără card · 5 minute · RU / RO / EN · aplicație în Microsoft Store și Google Play", "No card · 5-minute setup · RU / RO / EN · app in Microsoft Store and Google Play"))}</p>
    </div>
    <div class="ld-login" id="ldLogin">
      <div class="ld-login-h">${I("door")}${esc(L3("Быстрый вход", "Intrare rapidă", "Quick sign-in"))}</div>
      <div class="ld-tabs" role="tablist">
        <button type="button" role="tab" data-r="st" class="on co">${I("bag")}${esc(L3("Ученик", "Elev", "Student"))}</button>
        <button type="button" role="tab" data-r="pa" class="gr">${I("heart")}${esc(L3("Родитель", "Părinte", "Parent"))}</button>
        <button type="button" role="tab" data-r="te" class="bl">${I("board")}${esc(L3("Учитель", "Profesor", "Teacher"))}</button>
      </div>
      <form class="ld-pane" data-p="st" id="ldSt" novalidate>
        <label for="ldStIn" class="sr">${esc(L3("Код ученика", "Codul elevului", "Student code"))}</label>
        <input id="ldStIn" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="14" placeholder="SXXX-XXXX">
        <button type="submit" class="ld-go co">${esc(L3("Войти в свою комнату", "Intră în camera ta", "Enter your room"))}</button>
        <small>${esc(L3("Личный код (S…) или код класса (K…) даёт учитель. Потерял — спроси учителя.", "Codul personal (S…) sau al clasei (K…) îl dă profesorul.", "Your personal code (S…) or class code (K…) comes from your teacher."))}</small>
      </form>
      <form class="ld-pane" data-p="pa" id="ldPa" hidden novalidate>
        <label for="ldPaIn" class="sr">${esc(L3("Код родителя", "Codul părintelui", "Parent code"))}</label>
        <input id="ldPaIn" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="14" placeholder="PXXX-XXXX">
        <div class="ld-err" id="ldPaErr" aria-live="polite"></div>
        <button type="submit" class="ld-go gr">${esc(L3("Войти в кабинет родителя", "Intră în cabinetul părintelui", "Open the parent area"))}</button>
        <small>${esc(L3("Код начинается с P — он есть у ребёнка в комнате или у учителя.", "Codul începe cu P — îl are copilul sau profesorul.", "The code starts with P — your child or the teacher has it."))}</small>
      </form>
      <div class="ld-pane" data-p="te" hidden>
        <a class="ld-google" href="teacher/">${ICONS.google}${esc(L3("Войти через Google", "Intră cu Google", "Sign in with Google"))}</a>
        <a class="ld-go am" href="teacher/">${esc(L3("Нет аккаунта? Начать бесплатно", "Nu aveți cont? Începeți gratuit", "No account? Start for free"))}</a>
        <small>${esc(L3("Администратор входит здесь же — переключатель «Админ» появится в кабинете.", "Administratorul intră tot aici.", "The administrator signs in here too."))}</small>
      </div>
      <div id="joinBox"></div>
    </div>
  </section>

  <div class="ld-strip">
    <div class="co">${I("home")}<b>${esc(L3("Домашка в один клик", "Teme dintr-un clic", "Homework in one click"))}</b><small>${esc(L3("классу или параллели", "pentru clasă sau paralelă", "for a class or year group"))}</small></div>
    <div class="gr">${I("spark")}<b>${esc(L3("Тесты с ИИ", "Teste cu AI", "AI tests"))}</b><small>${esc(L3("черновик за минуты", "ciornă în câteva minute", "a draft in minutes"))}</small></div>
    <div class="vi">${I("chart")}<b>${esc(L3("Пробелы видны сразу", "Lacunele se văd imediat", "See gaps instantly"))}</b><small>${esc(L3("кому нужна помощь", "cine are nevoie de ajutor", "who needs help"))}</small></div>
    <div class="am">${I("heart")}<b>${esc(L3("Родители в курсе", "Părinții sunt la curent", "Parents stay informed"))}</b><small>${esc(L3("оценки без звонков", "note fără telefoane", "grades without phone calls"))}</small></div>
  </div>

  <section class="ld-sec ld-c ld-soft">
    <div class="ld-ey">${esc(L3("Три кабинета", "Trei cabinete", "Three spaces"))}</div>
    <h2>${esc(L3("У каждого — своё место в TechLab", "Fiecare are locul său în TechLab", "Everyone has their own place in TechLab"))}</h2>
    <div class="ld-rooms">${rooms.map(([c, ic, h, li, b, r]) => `<div class="ld-room ${c}"><div class="ld-rh"><span class="ld-ci">${I(ic)}</span><b>${esc(h)}</b></div>
      ${li.map((x) => `<div class="ld-li">${I("check")}${esc(x)}</div>`).join("")}
      <button type="button" class="ld-go ${c}" data-open="${r}">${esc(b)}</button></div>`).join("")}</div>
  </section>

  <section class="ld-sec ld-c">
    <div class="ld-ey co">${esc(L3("Реальная экономия времени", "Economie reală de timp", "Real time savings"))}</div>
    <h2 class="ld-narrow">${esc(L3("Учитель должен учить, а не проверять стопки тетрадей", "Profesorul trebuie să predea, nu să verifice teancuri de caiete", "Teachers should teach, not grade piles of notebooks"))}</h2>
    <p class="ld-lead">${esc(L3("TechLab берёт рутину на себя, а учитель контролирует каждый вопрос и каждую оценку.", "TechLab preia rutina, iar profesorul controlează fiecare întrebare și notă.", "TechLab takes over the routine while the teacher stays in control of every question and grade."))}</p>
    <div class="ld-vs">
      <div class="ld-vs-a"><b>${I("x")}${esc(L3("Вручную", "Manual", "By hand"))}</b>${man.map((x) => `<div>✕ ${esc(x)}</div>`).join("")}</div>
      <div class="ld-vs-b"><b>${I("check")}${esc(L3("С TechLab", "Cu TechLab", "With TechLab"))}</b>${tl.map((x) => `<div>✓ ${esc(x)}</div>`).join("")}</div>
    </div>
  </section>

  <section class="ld-sec ld-2 ld-green">
    <div><div class="ld-ey gr">— ${esc(L3("ИИ + ваш класс", "AI + clasa dvs.", "AI + your class"))}</div>
      <h2>${esc(L3("Создайте тему, выдайте, проверьте", "Creați tema, distribuiți, verificați", "Create, assign, check"))}</h2>
      <p class="ld-lead l">${esc(L3("Урок, тренажёр, домашка и итоговый тест — один раз, для всех параллельных классов.", "Lecție, exercițiu, temă și test final — o singură dată, pentru toate clasele paralele.", "A lesson, practice, homework and a final test — once, for every parallel class."))}</p>
      <div class="ld-feat">${ai.map(([ic, h, p]) => `<div><span class="ld-ci gr">${I(ic)}</span><div><b>${esc(h)}</b><small>${esc(p)}</small></div></div>`).join("")}</div></div>
    <div class="ld-mock gr">
      <div class="ld-mh"><span>${esc(L3("Тема", "Tema", "Topic"))}</span><em>${esc(L3("Опубликовано", "Publicat", "Published"))}</em></div>
      <b class="ld-mt">${esc(L3("Население: плотность и размещение", "Populația: densitate și repartiție", "Population: density and distribution"))}</b>
      <small>${esc(L3("4 шага · 2 недели · 11 класс", "4 pași · 2 săptămâni · clasa 11", "4 steps · 2 weeks · grade 11"))}</small>
      ${[["bl", L3("Урок-презентация", "Lecție-prezentare", "Lesson slides"), L3("УРОК", "LECȚIE", "LESSON")], ["vi", L3("Тренажёр «Плотность»", "Exercițiu „Densitate”", "“Density” practice"), L3("ТРЕНАЖЁР", "EXERCIȚIU", "PRACTICE")], ["co", L3("§16, вопросы 1–3", "§16, întrebările 1–3", "§16, questions 1–3"), L3("ДЗ", "TEMĂ", "HOMEWORK")], ["gr", L3("Итоговый тест по теме", "Test final", "Final topic test"), L3("ТЕСТ", "TEST", "TEST")]]
        .map(([c, a, b], i) => `<div class="ld-step-row"><i class="${c}">${i + 1}</i><span>${esc(a)}</span><em class="${c}">${esc(b)}</em></div>`).join("")}
      <div class="ld-mf">${I("users")}${esc(L3("Назначено: 11 «А», «Б», «В», «Г»", "Atribuit: 11 A, B, C, D", "Assigned: 11 A, B, C, D"))}</div>
    </div>
  </section>

  <section class="ld-sec ld-2 ld-violet">
    <div><div class="ld-ey vi">${esc(L3("Вся картина", "Imaginea completă", "The full picture"))}</div>
      <h2>${esc(L3("От одного ученика — до всей школы", "De la un elev — la toată școala", "From one student to the whole school"))}</h2>
      <p class="ld-lead l">${esc(L3("Учитель видит, что нужно каждому. Администрация — как растут результаты, без сводных таблиц вручную.", "Profesorul vede ce îi trebuie fiecăruia. Administrația — cum cresc rezultatele.", "Teachers see what each student needs. Leadership sees progress without manual spreadsheets."))}</p>
      <div class="ld-feat">${lv.map(([ic, h, p]) => `<div><span class="ld-ci vi">${I(ic)}</span><div><b>${esc(h)}</b><small>${esc(p)}</small></div></div>`).join("")}</div></div>
    <div class="ld-dash">
      <small>${esc(L3("Пример: обзор лицея за полугодие", "Exemplu: liceul pe semestru", "Example: a school's term overview"))}</small>
      <div class="ld-kpi"><div><b>16</b>${esc(L3("классов", "clase", "classes"))}</div><div><b>412</b>${esc(L3("учеников", "elevi", "students"))}</div><div><b class="g">8,3</b>${esc(L3("средний", "media", "average"))}</div><div><b class="y">94%</b>${esc(L3("ДЗ в срок", "teme la timp", "on-time HW"))}</div></div>
      ${[[L3("География", "Geografie", "Geography"), 86, "#1FA8F0"], [L3("Математика", "Matematică", "Maths"), 78, "#FF6B4A"], [L3("Информатика", "Informatică", "Computing"), 91, "#22B573"]]
        .map(([n, p, c]) => `<div class="ld-bar"><span>${esc(n)}</span><span>${p}%</span><i><u style="width:${p}%;background:${c}"></u></i></div>`).join("")}
    </div>
  </section>

  <section class="ld-sec ld-c">
    <h2>${esc(L3("Один TechLab — для любых школьных задач", "Un singur TechLab — pentru orice sarcină școlară", "One TechLab for every school task"))}</h2>
    <div class="ld-sc">${sc.map(([ic, h, c]) => `<div class="${c}"><span class="ld-ci ${c}">${I(ic)}</span><b>${esc(h)}</b></div>`).join("")}</div>
  </section>

  <section class="ld-sec ld-c ld-soft">
    <div class="ld-ey">${esc(L3("Четыре шага", "Patru pași", "Four steps"))}</div>
    <h2>${esc(L3("Создайте класс. Дальше — просто учите.", "Creați clasa. Apoi doar predați.", "Create a class. Then just teach."))}</h2>
    <div class="ld-steps">${st.map(([ic, h, p, c], i) => `<div class="${c}"><div class="ld-sn"><i class="${c}">${i + 1}</i>${ic === "google" ? ICONS.google : I(ic)}</div><b>${esc(h)}</b><small>${esc(p)}</small></div>`).join("")}</div>
  </section>

  <section class="ld-cta">
    <h2>${esc(L3("Попробуйте TechLab", "Încercați TechLab", "Try TechLab"))} <span>${esc(L3("в своём классе", "în clasa dvs.", "in your class"))}</span></h2>
    <p>${esc(L3("Бесплатно для учеников и родителей.", "Gratuit pentru elevi și părinți.", "Free for students and parents."))}</p>
    <div class="ld-cta-b"><a class="ld-go am" href="teacher/">${ICONS.google}${esc(L3("Начать через Google", "Începe cu Google", "Start with Google"))}</a></div>
    <form class="ld-fb" id="ldFb" novalidate>
      <b>${I("msg")}${esc(L3("Напишите нам отзыв", "Scrieți-ne o recenzie", "Send us feedback"))}</b>
      <div class="ld-who" role="radiogroup" aria-label="${esc(L3("Кто вы", "Cine sunteți", "Who are you"))}">
        <button type="button" data-w="student" class="on">${esc(L3("Я ученик", "Sunt elev", "I'm a student"))}</button>
        <button type="button" data-w="parent">${esc(L3("Я родитель", "Sunt părinte", "I'm a parent"))}</button>
        <button type="button" data-w="teacher">${esc(L3("Я учитель", "Sunt profesor", "I'm a teacher"))}</button></div>
      <div class="ld-stars" role="radiogroup" aria-label="${esc(L3("Оценка", "Nota", "Rating"))}">${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-s="${n}" aria-label="${n} / 5">★</button>`).join("")}</div>
      <label for="ldFbName" class="sr">${esc(L3("Имя", "Nume", "Name"))}</label>
      <input id="ldFbName" maxlength="80" placeholder="${esc(L3("Ваше имя (можно не указывать)", "Numele (opțional)", "Your name (optional)"))}">
      <label for="ldFbText" class="sr">${esc(L3("Отзыв", "Recenzie", "Feedback"))}</label>
      <textarea id="ldFbText" rows="3" maxlength="2000" placeholder="${esc(L3("Идея, пожелание или замечание…", "Idee, dorință sau observație…", "An idea, a wish or a problem…"))}"></textarea>
      <div class="ld-err" id="ldFbErr" aria-live="polite"></div>
      <button type="submit" class="ld-go vi" id="ldFbGo">${esc(L3("Отправить", "Trimite", "Send"))}</button>
      <small>${esc(L3("Отзыв сначала читает администратор, на сайте появляются только проверенные.", "Recenzia o citește mai întâi administratorul.", "The administrator reads feedback first."))}</small>
    </form>
  </section>
</div>`;
}

// Подключить кнопки лендинга. onStudent(code) — вход ученика (логика home.js).
export function bindLanding(root, { onStudent }) {
  const $ = (s) => root.querySelector(s);
  const tabs = root.querySelectorAll(".ld-tabs button");
  const open = (r) => {
    tabs.forEach((b) => b.classList.toggle("on", b.dataset.r === r));
    root.querySelectorAll(".ld-pane").forEach((p) => (p.hidden = p.dataset.p !== r));
    const inp = root.querySelector(`.ld-pane[data-p="${r}"] input`); if (inp) inp.focus({ preventScroll: true });
  };
  tabs.forEach((b) => (b.onclick = () => open(b.dataset.r)));
  root.querySelectorAll("[data-open]").forEach((b) => (b.onclick = () => {
    if (b.dataset.open === "te") { location.href = "teacher/"; return; }
    open(b.dataset.open); $("#ldLogin").scrollIntoView({ behavior: "smooth", block: "center" });
  }));
  $("#ldSt").onsubmit = (e) => { e.preventDefault(); onStudent($("#ldStIn").value.trim()); };
  $("#ldPa").onsubmit = (e) => {
    e.preventDefault();
    const c = String($("#ldPaIn").value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (c[0] === "S") return ($("#ldPaErr").textContent = L3("Это код ученика — выберите вкладку «Ученик».", "Acesta e codul elevului.", "That's a student code — use the Student tab."));
    if (c.length < 6 || c[0] !== "P") return ($("#ldPaErr").textContent = L3("Код родителя начинается с буквы P.", "Codul părintelui începe cu P.", "Parent codes start with P."));
    location.href = "parent/?code=" + encodeURIComponent(c);
  };
  $("#ldPaIn").oninput = () => ($("#ldPaErr").textContent = "");

  // отзыв: та же лента, что и форма в подвале (feedback/), администратор видит её в «Отзывы»
  let who = "student", stars = 0;
  root.querySelectorAll(".ld-who button").forEach((b) => (b.onclick = () => { who = b.dataset.w; root.querySelectorAll(".ld-who button").forEach((x) => x.classList.toggle("on", x === b)); }));
  const paint = () => root.querySelectorAll(".ld-stars button").forEach((b) => b.classList.toggle("on", +b.dataset.s <= stars));
  root.querySelectorAll(".ld-stars button").forEach((b) => (b.onclick = () => { stars = +b.dataset.s; paint(); $("#ldFbErr").textContent = ""; }));
  $("#ldFbText").oninput = () => ($("#ldFbErr").textContent = "");
  $("#ldFb").onsubmit = async (e) => {
    e.preventDefault();
    const err = $("#ldFbErr"), btn = $("#ldFbGo"), text = $("#ldFbText").value.trim();
    err.className = "ld-err";
    if (!stars) return (err.textContent = L3("Поставьте оценку звёздами.", "Alegeți numărul de stele.", "Choose a star rating."));
    if (text.length < 5) return (err.textContent = L3("Напишите хотя бы пару слов.", "Scrieți câteva cuvinte.", "Write at least a few words."));
    btn.disabled = true;
    const body = { name: $("#ldFbName").value.trim().slice(0, 80) || L3("Гость", "Vizitator", "Guest"), email: "", who, stars,
      text: ("★".repeat(stars) + "☆".repeat(5 - stars) + " " + text).slice(0, 2000), page: "landing", code: "", at: { ".sv": "timestamp" } };
    try {
      const ctrl = new AbortController(); const tm = setTimeout(() => ctrl.abort(), 10000);
      const r = await fetch(`${BASE}/feedback.json`, { method: "POST", body: JSON.stringify(body), signal: ctrl.signal });
      clearTimeout(tm);
      if (!r.ok) throw new Error("HTTP " + r.status);
      $("#ldFbText").value = ""; stars = 0; paint();
      err.className = "ld-err ok"; err.textContent = L3("Спасибо! Отзыв получен.", "Mulțumim! Am primit recenzia.", "Thank you! Feedback received.");
    } catch (x) {
      err.textContent = L3("Не удалось отправить — проверьте интернет и попробуйте ещё раз.", "Nu s-a putut trimite — verificați internetul.", "Couldn't send — check your connection and try again.");
    } finally { btn.disabled = false; }
  };
}
