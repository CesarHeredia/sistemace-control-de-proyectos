// ============ DATA ============
let students = [];

let currentUser = null;
let currentLevel = 'primaria_prescolar';
let currentTab = 'inicio';

// Estado de modo repitiente por perfil
let repitienteMode = false;

const levelNames = {
  primaria: 'Primaria',
  prescolar: 'Preescolar',
  primaria_prescolar: 'Primaria/Preescolar',
  bachillerato: 'Bachillerato'
};

// ============ DOM REFS ============
const $ = id => document.getElementById(id);
const loginScreen = $('loginScreen');
const dashboardScreen = $('dashboardScreen');
const loginForm = $('loginForm');
const registerForm = $('registerForm');
const loginError = $('loginError');
const registerError = $('registerError');
const registerSuccess = $('registerSuccess');
const searchInput = $('searchInput');
const studentsBody = $('studentsTableBody');
const searchBody = $('searchResultsBody');
const searchEmpty = $('searchEmpty');
const studentsEmpty = $('studentsEmpty');
const levelsBody = $('levelsTableBody');
const levelsEmpty = $('levelsEmpty');
const resultCount = $('resultCount');
const currentLevelSpan = $('currentLevel');
const dashboardTitle = $('dashboardTitle');
const addStudentScreen = $('addStudentScreen');
const studentForm = $('studentForm');
const hamburger = $('hamburger');
const sidebar = $('sidebar');

// ============ PASSWORD VISIBILITY TOGGLE ============
function togglePasswordVisibility(inputId, btn) {
  const input = document.getElementById(inputId);
  if (!input) return;
  const icon = btn.querySelector('i');
  if (input.type === 'password') {
    input.type = 'text';
    if (icon) {
      icon.classList.remove('fa-eye');
      icon.classList.add('fa-eye-slash');
    }
  } else {
    input.type = 'password';
    if (icon) {
      icon.classList.remove('fa-eye-slash');
      icon.classList.add('fa-eye');
    }
  }
}
window.togglePasswordVisibility = togglePasswordVisibility;

// ============ LOGIN ============
loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const username = $('username').value.trim();
  const password = $('password').value.trim();

  const response = await eel.login(username, password)();
  
  if (response.success) {
    currentUser = response.user;
    loginSuccess();
  } else {
    loginError.textContent = response.error || 'Usuario o contraseña incorrectos';
    loginError.classList.add('show');
  }
});

function loginSuccess() {
  loginError.classList.remove('show');
  if (currentUser.isAdmin) {
    showScreen('admin');
  } else {
    currentLevel = currentUser.level;
    showScreen('dashboard');
    currentTab = 'inicio';
    updateSidebarUser();
    applyPermissions();
    renderDashboard();
  }
}

// ============ ADMIN HUB NAVIGATION ============
function showAdminSection(sec) {
  const hub = $('adminHub');
  const viewAcc = $('viewAdminAccount');
  const viewReg = $('viewRegisterTeacher');
  const viewMan = $('viewManageTeachers');
  const viewCld = $('viewAdminCloud');

  if (hub) hub.style.display = (sec === 'hub') ? 'block' : 'none';
  if (viewAcc) viewAcc.style.display = (sec === 'account') ? 'block' : 'none';
  if (viewReg) viewReg.style.display = (sec === 'register') ? 'block' : 'none';
  if (viewMan) viewMan.style.display = (sec === 'manage') ? 'block' : 'none';
  if (viewCld) viewCld.style.display = (sec === 'cloud') ? 'block' : 'none';

  if (sec === 'account') {
    loadAdminAccountData();
    loadCloudStorageInfo();
  }
  if (sec === 'manage') loadTeachersList();
  if (sec === 'cloud') {
    loadCldctrStorageInfo();
    loadAdminCloudBackups();
    updateCloudPeriodSelect();
  }
  if (sec === 'register' && registerForm) {
    registerForm.reset();
    const rErr = $('registerError');
    const rSucc = $('registerSuccess');
    if (rErr) rErr.style.display = 'none';
    if (rSucc) rSucc.style.display = 'none';
  }
}
window.showAdminSection = showAdminSection;

if ($('btnOpenAdminAccount')) {
  $('btnOpenAdminAccount').addEventListener('click', () => showAdminSection('account'));
}
if ($('btnOpenRegisterTeacher')) {
  $('btnOpenRegisterTeacher').addEventListener('click', () => showAdminSection('register'));
}
if ($('btnOpenManageTeachers')) {
  $('btnOpenManageTeachers').addEventListener('click', () => showAdminSection('manage'));
}
if ($('btnOpenAdminCloud')) {
  $('btnOpenAdminCloud').addEventListener('click', () => showAdminSection('cloud'));
}

// ============ ADMIN ACCOUNT SETTINGS ============
async function loadAdminAccountData() {
  const userInp = $('adminEditUser');
  const passInp = $('adminEditPass');
  const confInp = $('adminEditPassConfirm');
  if (!userInp) return;

  const err = $('adminAccountError');
  const succ = $('adminAccountSuccess');
  if (err) err.style.display = 'none';
  if (succ) succ.style.display = 'none';

  const res = await eel.get_admin_account()();
  if (res.success && res.data) {
    userInp.value = res.data.username;
    passInp.value = res.data.password;
    confInp.value = res.data.password;
    $('adminP1').value = res.data.pregunta_1 || '';
    $('adminR1').value = res.data.respuesta_1 || '';
    $('adminP2').value = res.data.pregunta_2 || '';
    $('adminR2').value = res.data.respuesta_2 || '';
    $('adminP3').value = res.data.pregunta_3 || '';
    $('adminR3').value = res.data.respuesta_3 || '';
  }
}

const adminAccountForm = $('adminAccountForm');
if (adminAccountForm) {
  adminAccountForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errorEl = $('adminAccountError');
    const successEl = $('adminAccountSuccess');
    errorEl.style.display = 'none';
    successEl.style.display = 'none';

    const newUsername = $('adminEditUser').value.trim();
    const newPass = $('adminEditPass').value.trim();
    const newPassConf = $('adminEditPassConfirm').value.trim();
    const p1 = $('adminP1').value.trim().toUpperCase();
    const r1 = $('adminR1').value.trim().toUpperCase();
    const p2 = $('adminP2').value.trim().toUpperCase();
    const r2 = $('adminR2').value.trim().toUpperCase();
    const p3 = $('adminP3').value.trim().toUpperCase();
    const r3 = $('adminR3').value.trim().toUpperCase();

    if (!newUsername || !newPass) {
      errorEl.textContent = 'El usuario y la contraseña no pueden estar vacíos';
      errorEl.style.display = 'block';
      return;
    }

    if (newPass !== newPassConf) {
      errorEl.textContent = 'Las contraseñas no coinciden';
      errorEl.style.display = 'block';
      return;
    }

    if (newPass.length < 4) {
      errorEl.textContent = 'La contraseña debe tener al menos 4 caracteres';
      errorEl.style.display = 'block';
      return;
    }

    if (!p1 || !r1 || !p2 || !r2 || !p3 || !r3) {
      errorEl.textContent = 'Debes completar las 3 preguntas y 3 respuestas de seguridad en MAYÚSCULAS';
      errorEl.style.display = 'block';
      return;
    }

    const btn = $('btnSaveAdminAccount');
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Guardando...';

    const res = await eel.update_admin_account(newUsername, newPass, p1, r1, p2, r2, p3, r3, gmail)();

    btn.disabled = false;
    btn.innerHTML = '<span>Guardar Cambios</span> <i class="fas fa-save"></i>';

    if (res.success) {
      if (currentUser) currentUser.username = res.new_username;
      successEl.style.display = 'block';
      setTimeout(() => {
        successEl.style.display = 'none';
        showAdminSection('hub');
      }, 1500);
    } else {
      errorEl.textContent = res.error || 'Error al actualizar cuenta';
      errorEl.style.display = 'block';
    }
  });
}

// ============ REGISTER TEACHER ============
registerForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const username = $('regUser').value.trim();
  const password = $('regPass').value.trim();
  const confirm = $('regPassConfirm').value.trim();
  const level = $('regLevel').value;
  const p1 = $('regP1').value.trim().toUpperCase();
  const r1 = $('regR1').value.trim().toUpperCase();
  const p2 = $('regP2').value.trim().toUpperCase();
  const r2 = $('regR2').value.trim().toUpperCase();
  const p3 = $('regP3').value.trim().toUpperCase();
  const r3 = $('regR3').value.trim().toUpperCase();

  registerError.style.display = 'none';
  registerSuccess.style.display = 'none';

  if (!username || !password || !confirm) {
    registerError.textContent = 'Completa todos los campos obligatorios';
    registerError.style.display = 'block';
    return;
  }

  if (password !== confirm) {
    registerError.textContent = 'Las contraseñas no coinciden';
    registerError.style.display = 'block';
    return;
  }

  if (password.length < 4) {
    registerError.textContent = 'La contraseña debe tener al menos 4 caracteres';
    registerError.style.display = 'block';
    return;
  }

  if (!p1 || !r1 || !p2 || !r2 || !p3 || !r3) {
    registerError.textContent = 'Debes completar las 3 preguntas y 3 respuestas de seguridad para el profesor';
    registerError.style.display = 'block';
    return;
  }

  const response = await eel.register(username, password, level, p1, r1, p2, r2, p3, r3)();

  if (response.success) {
    registerForm.reset();
    registerSuccess.style.display = 'block';
    setTimeout(() => {
      registerSuccess.style.display = 'none';
      showAdminSection('manage');
    }, 1500);
  } else {
    registerError.textContent = response.error || 'Error al registrar profesor';
    registerError.style.display = 'block';
  }
});

// ============ SCREEN NAV ============
function showScreen(screen) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  $('adminScreen').style.display = 'none';
  if (screen === 'login') loginScreen.classList.add('active');
  if (screen === 'dashboard') dashboardScreen.classList.add('active');
  if (screen === 'admin') {
    $('adminScreen').style.display = 'block';
    showAdminSection('hub');
  }
}

async function loadTeachersList() {
  const tbody = $('teachersListBody');
  const emptyMsg = $('teachersEmpty');
  if (!tbody) return;
  tbody.innerHTML = '<tr><td colspan="3" style="text-align: center; padding: 18px; color: #64748b;"><i class="fas fa-spinner fa-spin"></i> Cargando profesores...</td></tr>';
  
  const res = await eel.get_users()();
  if (res.success) {
    if (res.users.length === 0) {
      tbody.innerHTML = '';
      emptyMsg.style.display = 'block';
    } else {
      emptyMsg.style.display = 'none';
      tbody.innerHTML = res.users.map(u => `
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 12px; font-weight: 600; color: #1e293b;">
            <i class="fas fa-user-tie" style="color: #4f46e5; margin-right: 8px;"></i> ${u.username}
          </td>
          <td style="padding: 12px; color: #475569;">${levelNames[u.nivel] || u.nivel}</td>
          <td style="padding: 12px; text-align: right; white-space: nowrap;">
            <button onclick="openEditTeacherModal(${u.id})" style="background: #fef3c7; color: #d97706; border: none; padding: 7px 14px; border-radius: 6px; cursor: pointer; font-size: 0.82rem; font-weight: 600; margin-right: 8px;" title="Modificar cuenta del profesor">
              <i class="fas fa-edit"></i> Modificar
            </button>
            <button onclick="deleteTeacherUser(${u.id}, '${u.username}')" style="background: #fee2e2; color: #dc2626; border: none; padding: 7px 14px; border-radius: 6px; cursor: pointer; font-size: 0.82rem; font-weight: 600;" title="Eliminar profesor">
              <i class="fas fa-trash-alt"></i> Eliminar
            </button>
          </td>
        </tr>
      `).join('');
    }
  } else {
    tbody.innerHTML = '<tr><td colspan="3" style="text-align: center; color: #ef4444; padding: 12px;">Error al cargar lista</td></tr>';
  }
}

async function deleteTeacherUser(userId, username) {
  if (!confirm(`¿Estás seguro de que deseas eliminar la cuenta del profesor "${username}"?`)) return;
  const res = await eel.delete_user(userId)();
  if (res.success) {
    loadTeachersList();
  } else {
    alert('Error al eliminar: ' + res.error);
  }
}
window.deleteTeacherUser = deleteTeacherUser;
window.loadTeachersList = loadTeachersList;

// ============ MODAL MODIFICAR PROFESOR ============
const modalEditTeacher = $('modalEditTeacher');

async function openEditTeacherModal(teacherId) {
  const errorEl = $('editTeacherError');
  const successEl = $('editTeacherSuccess');
  if (errorEl) errorEl.style.display = 'none';
  if (successEl) successEl.style.display = 'none';

  const res = await eel.get_teacher_account(teacherId)();
  if (res.success && res.data) {
    $('editTeacherId').value = res.data.id;
    $('editTeacherUser').value = res.data.username;
    $('editTeacherPass').value = '';
    $('editTeacherPassConfirm').value = '';
    $('editTeacherLevel').value = res.data.nivel;
    $('editTeacherP1').value = res.data.pregunta_1 || '';
    $('editTeacherR1').value = res.data.respuesta_1 || '';
    $('editTeacherP2').value = res.data.pregunta_2 || '';
    $('editTeacherR2').value = res.data.respuesta_2 || '';
    $('editTeacherP3').value = res.data.pregunta_3 || '';
    $('editTeacherR3').value = res.data.respuesta_3 || '';

    if (modalEditTeacher) modalEditTeacher.style.display = 'flex';
  } else {
    alert(res.error || 'No se pudo cargar la información del profesor');
  }
}

function closeEditTeacherModal() {
  if (modalEditTeacher) modalEditTeacher.style.display = 'none';
}

window.openEditTeacherModal = openEditTeacherModal;
window.closeEditTeacherModal = closeEditTeacherModal;

if ($('btnCloseEditTeacher')) $('btnCloseEditTeacher').addEventListener('click', closeEditTeacherModal);
if ($('btnCancelEditTeacher')) $('btnCancelEditTeacher').addEventListener('click', closeEditTeacherModal);

const editTeacherForm = $('editTeacherForm');
if (editTeacherForm) {
  editTeacherForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errorEl = $('editTeacherError');
    const successEl = $('editTeacherSuccess');
    errorEl.style.display = 'none';
    successEl.style.display = 'none';

    const teacherId = parseInt($('editTeacherId').value);
    const username = $('editTeacherUser').value.trim();
    const newPass = $('editTeacherPass').value.trim();
    const newPassConf = $('editTeacherPassConfirm').value.trim();
    const nivel = $('editTeacherLevel').value;
    const p1 = $('editTeacherP1').value.trim().toUpperCase();
    const r1 = $('editTeacherR1').value.trim().toUpperCase();
    const p2 = $('editTeacherP2').value.trim().toUpperCase();
    const r2 = $('editTeacherR2').value.trim().toUpperCase();
    const p3 = $('editTeacherP3').value.trim().toUpperCase();
    const r3 = $('editTeacherR3').value.trim().toUpperCase();

    if (!username) {
      errorEl.textContent = 'El nombre de usuario no puede estar vacío';
      errorEl.style.display = 'block';
      return;
    }

    if (newPass) {
      if (newPass !== newPassConf) {
        errorEl.textContent = 'Las contraseñas no coinciden';
        errorEl.style.display = 'block';
        return;
      }
      if (newPass.length < 4) {
        errorEl.textContent = 'La contraseña debe tener al menos 4 caracteres';
        errorEl.style.display = 'block';
        return;
      }
    }

    if (!p1 || !r1 || !p2 || !r2 || !p3 || !r3) {
      errorEl.textContent = 'Debes completar las 3 preguntas y 3 respuestas de seguridad en MAYÚSCULAS';
      errorEl.style.display = 'block';
      return;
    }

    const btn = $('btnSaveEditTeacher');
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Guardando...';

    const res = await eel.update_teacher_account(teacherId, username, newPass, nivel, p1, r1, p2, r2, p3, r3)();

    btn.disabled = false;
    btn.innerHTML = '<span>Guardar Cambios</span> <i class="fas fa-save"></i>';

    if (res.success) {
      successEl.style.display = 'block';
      loadTeachersList();
      setTimeout(() => {
        successEl.style.display = 'none';
        closeEditTeacherModal();
      }, 1500);
    } else {
      errorEl.textContent = res.error || 'Error al actualizar profesor';
      errorEl.style.display = 'block';
    }
  });
}

// ============ SIDEBAR USER ============
function updateSidebarUser() {
  $('sidebarUserName').textContent = currentUser.username;
  $('sidebarUserLevel').textContent = currentUser.isAdmin
    ? 'Administrador'
    : levelNames[currentUser.level];
}

function populateStudentLevelDropdown() {
  const sLevel = $('sLevel');
  if (!sLevel) return;
  const isAdmin = currentUser.isAdmin;
  const userLvl = currentUser.level;
  
  let options = '';
  if (isAdmin) {
    options = `
      <option value="prescolar">Preescolar</option>
      <option value="primaria">Primaria</option>
      <option value="bachillerato">Bachillerato</option>
    `;
  } else if (userLvl === 'primaria_prescolar') {
    options = `
      <option value="prescolar">Preescolar</option>
      <option value="primaria">Primaria</option>
    `;
  } else {
    options = `
      <option value="bachillerato">Bachillerato</option>
    `;
  }
  sLevel.innerHTML = options;
  
  if (currentLevel === 'primaria_prescolar') {
    sLevel.value = 'primaria';
  } else {
    sLevel.value = currentLevel;
  }
}

function applyPermissions() {
  const isAdmin = currentUser.isAdmin;
  const userLvl = currentUser.level;

  // Ocultar pestaña "Niveles" si no es admin
  const nivelesNav = document.querySelector('.nav-item[data-tab="niveles"]');
  if (nivelesNav) {
    nivelesNav.style.display = isAdmin ? 'flex' : 'none';
  }

  // Filtrar botones de acceso rápido
  document.querySelectorAll('.welcome-level-btn').forEach(btn => {
    if (!isAdmin && btn.dataset.level !== userLvl) {
      btn.style.display = 'none';
    } else {
      btn.style.display = 'inline-flex';
    }
  });

  // Filtrar tarjetas de estadísticas
  ['primaria_prescolar', 'bachillerato'].forEach(lvl => {
    const statCount = document.getElementById('count-' + lvl);
    if (statCount) {
      const card = statCount.closest('.stat-card');
      if (card) {
        if (!isAdmin && lvl !== userLvl) {
          card.style.display = 'none';
        } else {
          card.style.display = 'flex';
        }
      }
    }
  });

  // Mostrar/ocultar botones exportar/importar
  const isPrimaria = userLvl === 'primaria_prescolar';
  
  const importBtnLabel = $('importBtnLabel');
  const importNewEntryBtnLabel = $('importNewEntryBtnLabel');
  
  // "Importar ZIP": visible para todos (primaria, bachillerato y admin)
  if (importBtnLabel) {
    importBtnLabel.style.display = 'inline-flex';
  }
  
  // "Importar N.I." (Nuevo Ingreso desde primaria): solo para bachillerato
  if (importNewEntryBtnLabel) {
    importNewEntryBtnLabel.style.display = (!isAdmin && !isPrimaria) ? 'inline-flex' : 'none';
  }

  // "Guardar en la Nube": visible tanto para profesores como para admin
  const btnCloudHeader = $('btnCloudBackupHeader');
  const btnCloudSidebar = $('btnCloudBackupSidebar');
  if (btnCloudHeader) btnCloudHeader.style.display = 'inline-flex';
  if (btnCloudSidebar) btnCloudSidebar.style.display = 'flex';

  // Configurar el selector de nivel al agregar un alumno
  populateStudentLevelDropdown();
}

// ============ DASHBOARD ============
async function renderDashboard() {
  currentLevelSpan.textContent = levelNames[currentLevel];
  document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));

  const tabEl = document.getElementById('tab-' + currentTab);
  if (tabEl) tabEl.classList.add('active');

  const navEl = document.querySelector(`.nav-item[data-tab="${currentTab}"]`);
  if (navEl) navEl.classList.add('active');

  dashboardTitle.textContent = currentTab === 'inicio' ? 'Inicio' : currentTab === 'alumnos' ? 'Alumnos' : 'Niveles';

  students = await eel.get_alumnos(null)();
  populateFilterAnios();

  updateCounts();
  renderStudents();
  renderLevelsTable();
  handleSearch();

  document.querySelectorAll('.level-tab').forEach(t => t.classList.remove('active'));
  const activeLevelTab = document.querySelector(`.level-tab[data-level="${currentLevel}"]`);
  if (activeLevelTab) activeLevelTab.classList.add('active');
}

function matchesLevelView(s, level) {
  if (level === 'primaria_prescolar') {
    return s.level === 'primaria' || s.level === 'prescolar';
  }
  if (level === 'bachillerato') {
    return s.level === 'bachillerato' ||
      ((s.level === 'primaria' || s.level === 'prescolar') && s.tipo === 'Egresado');
  }
  return s.level === level;
}

function formatStudentLevelLabel(s) {
  const base = levelNames[s.level] || s.level;
  if ((s.level === 'primaria' || s.level === 'prescolar') && s.tipo === 'Egresado') {
    return `${base} (Egresado)`;
  }
  return base;
}

function updateCounts() {
  const countPrimariaPrescolar = students.filter(s => matchesLevelView(s, 'primaria_prescolar')).length;
  const countBachillerato = students.filter(s => matchesLevelView(s, 'bachillerato')).length;
  
  const elPP = document.getElementById('count-primaria_prescolar');
  if (elPP) elPP.textContent = countPrimariaPrescolar;
  
  const elBach = document.getElementById('count-bachillerato');
  if (elBach) elBach.textContent = countBachillerato;
}

// ============ WELCOME LEVEL BTNS ============
document.querySelectorAll('.welcome-level-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    currentLevel = btn.dataset.level;
    currentTab = 'alumnos';
    renderDashboard();
  });
});

// ============ STUDENTS TABLE ============
function renderStudents() {
  const q = searchInput.value.trim().toLowerCase();
  const filtered = students.filter(s => {
    const matchesLevel = matchesLevelView(s, currentLevel);
    return matchesLevel &&
      (!q || s.nombre.toLowerCase().includes(q) || s.apellido.toLowerCase().includes(q) || s.cedula.toLowerCase().includes(q) || (s.anios && s.anios.some(a => a.toLowerCase().includes(q))));
  });

  if (filtered.length === 0) {
    studentsBody.innerHTML = '';
    studentsEmpty.style.display = 'block';
    return;
  }
  studentsEmpty.style.display = 'none';
  studentsBody.innerHTML = filtered.map(s => `
    <tr>
      <td><strong>${s.nombre}</strong></td>
      <td>${s.apellido}</td>
      <td>${formatStudentLevelLabel(s)}</td>
      <td>${s.cedula}</td>
      <td>
        <button onclick="openPerfil(${s.id})" style="background:none;border:none;cursor:pointer;color:#4f46e5;font-size:1.2rem;" title="Ver perfil"><i class="fa-solid fa-eye"></i></button>
      </td>
    </tr>
  `).join('');

  document.querySelectorAll('#studentsTableBody .btn-delete').forEach(btn => {
    btn.addEventListener('click', () => deleteStudent(btn.dataset.id));
  });
}

function populateFilterAnios() {
  const select = $('filterAnio');
  if (!select) return;
  const currentVal = select.value;
  
  const yearsSet = new Set();
  students.forEach(s => {
    if (s.anios) {
      s.anios.forEach(yr => {
        if (yr && yr.trim()) yearsSet.add(yr.trim());
      });
    }
  });
  
  const sortedYears = Array.from(yearsSet).sort((a,b) => b - a);
  select.innerHTML = '<option value="todos">Todos los Años</option>' + 
    sortedYears.map(yr => `<option value="${yr}">${yr}</option>`).join('');
  
  if (currentVal && sortedYears.includes(currentVal)) {
    select.value = currentVal;
  } else {
    select.value = 'todos';
  }
}

// ============ SEARCH ============
function handleSearch() {
  const q = searchInput.value.trim().toLowerCase();
  const lvlFilter = $('filterNivel') ? $('filterNivel').value : 'todos';
  const yrFilter = $('filterAnio') ? $('filterAnio').value : 'todos';

  if (!q && lvlFilter === 'todos' && yrFilter === 'todos') {
    searchBody.innerHTML = '';
    searchEmpty.style.display = 'block';
    searchEmpty.querySelector('p').textContent = 'Busca alumnos por nombre, apellido o matrícula';
    resultCount.textContent = '0 alumnos';
  } else {
    const results = students.filter(s => {
      const matchesQuery = !q ||
        s.nombre.toLowerCase().includes(q) ||
        s.apellido.toLowerCase().includes(q) ||
        s.cedula.toLowerCase().includes(q) ||
        (s.anios && s.anios.some(a => a.toLowerCase().includes(q)));
        
      const matchesLvl = lvlFilter === 'todos' || matchesLevelView(s, lvlFilter);
      const matchesYr = yrFilter === 'todos' || (s.anios && s.anios.includes(yrFilter));
      
      return matchesQuery && matchesLvl && matchesYr;
    });

    resultCount.textContent = `${results.length} alumno${results.length !== 1 ? 's' : ''}`;

    if (results.length === 0) {
      searchBody.innerHTML = '';
      searchEmpty.style.display = 'block';
      searchEmpty.querySelector('p').textContent = 'No se encontraron alumnos';
    } else {
      searchEmpty.style.display = 'none';
      searchBody.innerHTML = results.map(s => `
        <tr>
          <td><strong>${s.nombre}</strong></td>
          <td>${s.apellido}</td>
          <td>${formatStudentLevelLabel(s)}</td>
          <td>${s.cedula}</td>
          <td>
            <button onclick="openPerfil(${s.id})" style="background:none;border:none;cursor:pointer;color:#4f46e5;font-size:1.2rem;" title="Ver perfil"><i class="fa-solid fa-eye"></i></button>
          </td>
        </tr>
      `).join('');
    }
  }

  // Aplicar también a las otras tablas
  renderStudents();
  renderLevelsTable();
}

searchInput.addEventListener('input', handleSearch);

const filterNivel = $('filterNivel');
if (filterNivel) {
  filterNivel.addEventListener('change', handleSearch);
}
const filterAnio = $('filterAnio');
if (filterAnio) {
  filterAnio.addEventListener('change', handleSearch);
}

// ============ LEVELS TABLE ============
function renderLevelsTable() {
  const q = searchInput.value.trim().toLowerCase();
  const filtered = students.filter(s => {
    const matchesLevel = matchesLevelView(s, currentLevel);
    return matchesLevel &&
      (!q || s.nombre.toLowerCase().includes(q) || s.apellido.toLowerCase().includes(q) || s.cedula.toLowerCase().includes(q) || (s.anios && s.anios.some(a => a.toLowerCase().includes(q))));
  });

  if (filtered.length === 0) {
    levelsBody.innerHTML = '';
    levelsEmpty.style.display = 'block';
    return;
  }
  levelsEmpty.style.display = 'none';
  levelsBody.innerHTML = filtered.map(s => `
    <tr>
      <td><strong>${s.nombre}</strong></td>
      <td>${s.apellido}</td>
      <td>${s.cedula}</td>
      <td>
        <button onclick="openPerfil(${s.id})" style="background:none;border:none;cursor:pointer;color:#4f46e5;font-size:1.2rem;" title="Ver perfil"><i class="fa-solid fa-eye"></i></button>
      </td>
    </tr>
  `).join('');

  document.querySelectorAll('#levelsTableBody .btn-delete').forEach(btn => {
    btn.addEventListener('click', () => deleteStudent(btn.dataset.id));
  });
}

document.querySelectorAll('.level-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.level-tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    currentLevel = tab.dataset.level;
    currentLevelSpan.textContent = levelNames[currentLevel];
    renderLevelsTable();
  });
});

// ============ NAVIGATION ============
document.querySelectorAll('.nav-item').forEach(item => {
  item.addEventListener('click', () => {
    currentTab = item.dataset.tab;
    if (currentTab === 'inicio') {
      currentLevelSpan.textContent = levelNames[currentLevel];
    }
    renderDashboard();
    if (window.innerWidth <= 768) sidebar.classList.remove('open');
  });
});

// ============ LOGOUT ============
function performLogout() {
  currentUser = null;
  showScreen('login');
  $('username').value = '';
  $('password').value = '';
  loginError.classList.remove('show');
}
$('logoutBtn').addEventListener('click', performLogout);
if ($('adminLogoutBtn')) {
  $('adminLogoutBtn').addEventListener('click', performLogout);
}

// ============ ADD STUDENT SCREEN ============
function openAddStudentScreen() {
  addStudentScreen.style.display = 'block';
  studentForm.reset();
  populateStudentLevelDropdown();
  $('sId').value = '';
  $('sTipo').value = 'Regular';
  $('sIngresoPeriodoGroup').style.display = 'block';
  populateIngresoPeriodoDropdown();
  renderNotasModal($('sLevel').value);
  // Reset familiares
  const cont = $('familiaresContainer');
  cont.innerHTML = '<p style="color:#9ca3af;font-size:0.88rem;text-align:center;padding:16px 0;" id="noFamiliaresMsg">Haz clic en "Agregar Familiar" para añadir un representante.</p>';
  // Scroll to top
  addStudentScreen.scrollTop = 0;
}

function closeAddStudentScreen() {
  addStudentScreen.style.display = 'none';
}

$('addStudentBtn').addEventListener('click', openAddStudentScreen);

// Re-render notes when level changes inside the modal
$('sLevel').addEventListener('change', function() {
  populateIngresoPeriodoDropdown();
  renderNotasModal(this.value);
});

// Handle type changes inside the modal
$('sTipo').addEventListener('change', function() {
  if (this.value === 'Nuevo Ingreso' || this.value === 'Regular') {
    $('sIngresoPeriodoGroup').style.display = 'block';
    populateIngresoPeriodoDropdown();
  } else {
    $('sIngresoPeriodoGroup').style.display = 'none';
  }
  renderNotasModal($('sLevel').value);
});

$('sIngresoPeriodo').addEventListener('change', function() {
  renderNotasModal($('sLevel').value);
});

function populateIngresoPeriodoDropdown() {
  const nivel = $('sLevel').value;
  const dropdown = $('sIngresoPeriodo');
  const perList = periodos[nivel] || [];
  dropdown.innerHTML = perList.map(p => `<option value="${p}">${p}</option>`).join('');
}

function renderNotasModal(nivel) {
  const grid = $('notasFilesGrid');
  const tipo = $('sTipo').value;
  const ingresoPeriodo = $('sIngresoPeriodo').value;
  const perList = periodos[nivel] || [];
  grid.innerHTML = '';
  
  // Decide which periods to display
  let periodsToShow = [];
  if (tipo === 'Egresado') {
    if (nivel === 'primaria_prescolar' || nivel === 'primaria' || nivel === 'prescolar') {
      periodsToShow = ['6to Grado'];
    } else {
      periodsToShow = ['Nota Final'];
    }
  } else if (tipo === 'Nuevo Ingreso' || tipo === 'Regular') {
    if (nivel === 'bachillerato') {
      if (ingresoPeriodo === '1er Año') {
        periodsToShow = ['6to Grado'];
      } else if (ingresoPeriodo === '2do Año') {
        periodsToShow = ['1er Año'];
      } else if (ingresoPeriodo === '3er Año') {
        periodsToShow = ['1er Año', '2do Año'];
      } else if (ingresoPeriodo === '4to Año') {
        periodsToShow = ['2do Año', '3er Año'];
      } else if (ingresoPeriodo === '5to Año') {
        periodsToShow = ['3er Año', '4to Año'];
      }
    } else {
      const idx = perList.indexOf(ingresoPeriodo);
      if (idx > 0) {
        periodsToShow = [perList[idx - 1]];
      } else {
        const seqIdx = sequenceOfPeriodos.indexOf(ingresoPeriodo);
        if (seqIdx > 0) {
          periodsToShow = [sequenceOfPeriodos[seqIdx - 1]];
        } else {
          periodsToShow = [];
        }
      }
    }
  }
  
  if (periodsToShow.length === 0) {
    grid.innerHTML = `
      <div style="padding:15px;text-align:center;color:#6b7280;background:#f3f4f6;border-radius:10px;font-size:0.9rem;">
        No se requieren notas del año anterior para este grado.
      </div>`;
    return;
  }
  
  periodsToShow.forEach(p => {
    const safeId = 'addfile_' + p.replace(/[^a-zA-Z0-9]/g, '_');
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;justify-content:space-between;align-items:center;padding:10px 14px;background:#f9fafb;border:1px solid #e5e7eb;border-radius:10px;';
    row.innerHTML = `
      <span style="font-weight:500;color:#374151;font-size:0.9rem;">${p}</span>
      <div style="display:flex;align-items:center;gap:10px;">
        <input type="text" id="${safeId}_anio" placeholder="Año (ej. 2023)" style="width:100px;padding:4px 8px;border:1px solid #d1d5db;border-radius:6px;font-size:0.85rem;" value="${new Date().getFullYear()}">
        <label for="${safeId}" style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;">
          <input type="file" id="${safeId}" data-periodo="${p}" accept=".pdf,.doc,.docx,.jpg,.jpeg,.png" style="display:none;">
          <span id="${safeId}_label" style="font-size:0.82rem;color:#6b7280;max-width:160px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">Sin archivo</span>
          <span style="background:#4f46e5;color:white;border:none;padding:5px 12px;border-radius:7px;font-size:0.8rem;">
            <i class="fas fa-paperclip"></i> Adjuntar
          </span>
        </label>
      </div>
    `;
    
    // Update label text when file picked
    const inputEl = row.querySelector(`#${safeId}`);
    inputEl.addEventListener('change', function() {
      const lbl = $(`${safeId}_label`);
      if (this.files[0]) {
        lbl.textContent = this.files[0].name;
        lbl.style.color = '#10b981';
      } else {
        lbl.textContent = 'Sin archivo';
        lbl.style.color = '#6b7280';
      }
    });
    grid.appendChild(row);
  });
}

// No close/cancel for modal anymore — handled by closeAddStudentScreen()

studentForm.addEventListener('submit', async (e) => {
  e.preventDefault();

  const newStudent = {
    cedula: $('sId').value.trim(),
    nombre: $('sName').value.trim(),
    apellido: $('sLastName').value.trim(),
    nivel: $('sLevel').value
  };

  if (!newStudent.nombre || !newStudent.apellido || !newStudent.cedula) return;

  const tipo = $('sTipo').value;
  const ingreso_periodo = (tipo === 'Nuevo Ingreso' || tipo === 'Regular') ? $('sIngresoPeriodo').value : null;
  const direccion = $('sDireccion').value.trim() || null;
  const ciudad = $('sCiudad').value.trim() || null;
  const estado_residencia = $('sEstadoResidencia').value.trim() || null;
  const telefono_casa = $('sTelefonoCasa').value.trim() || null;

  // Collect files before saving
  const fileInputs = $('notasFilesGrid').querySelectorAll('input[type="file"]');
  const filesToUpload = [];
  for (const inp of fileInputs) {
    if (inp.files[0]) {
      const anioInput = document.getElementById(inp.id + '_anio');
      const anio = anioInput ? anioInput.value.trim() : '';
      filesToUpload.push({ periodo: inp.dataset.periodo, file: inp.files[0], anio: anio || new Date().getFullYear().toString() });
    }
  }

  // Collect familiares
  const familiarRows = $('familiaresContainer').querySelectorAll('.familiar-row');
  const familiares = [];
  familiarRows.forEach(row => {
    const inputs = row.querySelectorAll('input, select');
    familiares.push({
      nombre:     inputs[0] ? inputs[0].value.trim() : '',
      apellido:   inputs[1] ? inputs[1].value.trim() : '',
      cedula:     inputs[2] ? inputs[2].value.trim() : '',
      telefono:   inputs[3] ? inputs[3].value.trim() : '',
      parentesco: inputs[4] ? inputs[4].value : 'Padre/Madre'
    });
  });

  const saveBtn = $('saveStudentBtn');
  saveBtn.disabled = true;
  saveBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Guardando...';

  const response = await eel.add_alumno(
    newStudent.cedula, newStudent.nombre, newStudent.apellido, newStudent.nivel,
    tipo, ingreso_periodo, direccion, ciudad, estado_residencia, telefono_casa
  )();

  if (!response.success) {
    saveBtn.disabled = false;
    saveBtn.innerHTML = '<i class="fas fa-save"></i> Guardar Alumno';
    alert(response.error);
    return;
  }

  const alumnoId = response.id;

  // Save familiares
  if (familiares.length > 0 && alumnoId) {
    await eel.save_familiares(alumnoId, familiares)();
  }

  // Upload files if any
  if (filesToUpload.length > 0 && alumnoId) {
    for (const item of filesToUpload) {
      await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = async function() {
          await eel.upload_nota(alumnoId, item.periodo, reader.result, item.file.name, item.anio)();
          resolve();
        };
        reader.readAsDataURL(item.file);
      });
    }
  }

  saveBtn.disabled = false;
  saveBtn.innerHTML = '<i class="fas fa-save"></i> Guardar Alumno';
  closeAddStudentScreen();
  renderDashboard();
});

let familiarCounter = 0;
function addFamiliarRow() {
  const msg = $('noFamiliaresMsg');
  if (msg) msg.remove();
  const cont = $('familiaresContainer');
  familiarCounter++;
  const div = document.createElement('div');
  div.className = 'familiar-row';
  div.style.cssText = 'background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px;display:grid;grid-template-columns:1fr 1fr 1fr 1fr 1fr auto;gap:10px;align-items:end;';
  div.innerHTML = `
    <div>
      <label style="font-size:0.8rem;font-weight:600;color:#374151;display:block;margin-bottom:4px;">Nombre</label>
      <input type="text" placeholder="Nombre" style="width:100%;padding:8px 10px;border:1px solid #d1d5db;border-radius:8px;font-size:0.88rem;box-sizing:border-box;">
    </div>
    <div>
      <label style="font-size:0.8rem;font-weight:600;color:#374151;display:block;margin-bottom:4px;">Apellido</label>
      <input type="text" placeholder="Apellido" style="width:100%;padding:8px 10px;border:1px solid #d1d5db;border-radius:8px;font-size:0.88rem;box-sizing:border-box;">
    </div>
    <div>
      <label style="font-size:0.8rem;font-weight:600;color:#374151;display:block;margin-bottom:4px;">Cédula</label>
      <input type="text" placeholder="Cédula" style="width:100%;padding:8px 10px;border:1px solid #d1d5db;border-radius:8px;font-size:0.88rem;box-sizing:border-box;">
    </div>
    <div>
      <label style="font-size:0.8rem;font-weight:600;color:#374151;display:block;margin-bottom:4px;">Teléfono</label>
      <input type="text" placeholder="Número de teléfono" style="width:100%;padding:8px 10px;border:1px solid #d1d5db;border-radius:8px;font-size:0.88rem;box-sizing:border-box;">
    </div>
    <div>
      <label style="font-size:0.8rem;font-weight:600;color:#374151;display:block;margin-bottom:4px;">Parentesco</label>
      <select style="width:100%;padding:8px 10px;border:1px solid #d1d5db;border-radius:8px;font-size:0.88rem;background:white;">
        <option>Padre/Madre</option>
        <option>Abuelo/a</option>
        <option>Tío/a</option>
        <option>Hermano/a</option>
        <option>Tutor</option>
        <option>Otro</option>
      </select>
    </div>
    <button type="button" onclick="this.closest('.familiar-row').remove()" style="background:#fee2e2;color:#dc2626;border:none;padding:8px 10px;border-radius:8px;cursor:pointer;">
      <i class="fas fa-trash"></i>
    </button>
  `;
  cont.appendChild(div);
}

// ============ DELETE ============
async function deleteStudent(id) {
  if (!confirm('¿Eliminar este alumno y todos sus archivos?')) return;
  const res = await eel.delete_alumno(parseInt(id))();
  if(res.success) {
    renderDashboard();
  } else {
    alert("Error al eliminar: " + res.error);
  }
}

// ============ PERFIL SCREEN ============
const perfilScreen = $('perfilScreen');

// ============ EXPORT / IMPORT ============
async function openExportModal() {
  const modal = $('exportModal');
  if (!modal) return;
  
  const yearSelect = $('exportYearSelect');
  yearSelect.innerHTML = '';
  
  const userLvl = currentUser ? currentUser.level : currentLevel;
  let availableYears = [];
  
  if (userLvl === 'primaria_prescolar' || userLvl === 'primaria' || userLvl === 'prescolar') {
    availableYears = ['2do Nivel', '3er Nivel', '1er Grado', '2do Grado', '3er Grado', '4to Grado', '5to Grado', '6to Grado'];
  } else if (userLvl === 'bachillerato') {
    availableYears = ['1er Año', '2do Año', '3er Año', '4to Año', '5to Año'];
  } else {
    availableYears = ['2do Nivel', '3er Nivel', '1er Grado', '2do Grado', '3er Grado', '4to Grado', '5to Grado', '6to Grado', '1er Año', '2do Año', '3er Año', '4to Año', '5to Año'];
  }
  
  availableYears.forEach(y => {
    const opt = document.createElement('option');
    opt.value = y;
    opt.textContent = y;
    yearSelect.appendChild(opt);
  });

  // Cargar años de egresados dinámicamente
  const egresadoYearSelect = $('exportEgresadoYearSelect');
  if (egresadoYearSelect) {
    egresadoYearSelect.innerHTML = '<option value="all">Todos los egresados</option>';
    try {
      const resYears = await eel.get_egresado_years(userLvl)();
      let dbYears = (resYears && resYears.success) ? resYears.years : [];
      const currentYr = new Date().getFullYear();
      const defaultYears = [currentYr.toString(), (currentYr - 1).toString(), (currentYr - 2).toString()];
      const combinedYears = Array.from(new Set([...dbYears, ...defaultYears])).sort((a, b) => b.localeCompare(a));
      
      combinedYears.forEach(y => {
        const opt = document.createElement('option');
        opt.value = y;
        opt.textContent = `Egresados ${y}`;
        egresadoYearSelect.appendChild(opt);
      });
    } catch (err) {
      console.error('Error cargando años de egresados:', err);
    }
  }

  const allRadio = document.querySelector('input[name="exportMode"][value="all"]');
  if (allRadio) allRadio.checked = true;
  if ($('exportYearContainer')) $('exportYearContainer').style.display = 'none';
  if ($('exportEgresadoContainer')) $('exportEgresadoContainer').style.display = 'none';

  modal.style.display = 'flex';
}

function closeExportModal() {
  const modal = $('exportModal');
  if (modal) modal.style.display = 'none';
}

function openImportModal(isNewEntry = false) {
  const modal = $('importModal');
  if (!modal) return;
  
  modal.dataset.isNewEntry = isNewEntry ? "true" : "false";

  const yearSelect = $('importYearSelect');
  yearSelect.innerHTML = '';
  
  const userLvl = currentUser ? currentUser.level : currentLevel;
  let availableYears = [];
  
  if (userLvl === 'bachillerato') {
    availableYears = ['1er Año', '2do Año', '3er Año', '4to Año', '5to Año'];
  } else if (userLvl === 'primaria_prescolar' || userLvl === 'primaria' || userLvl === 'prescolar') {
    availableYears = ['2do Nivel', '3er Nivel', '1er Grado', '2do Grado', '3er Grado', '4to Grado', '5to Grado', '6to Grado'];
  } else {
    availableYears = ['2do Nivel', '3er Nivel', '1er Grado', '2do Grado', '3er Grado', '4to Grado', '5to Grado', '6to Grado', '1er Año', '2do Año', '3er Año', '4to Año', '5to Año'];
  }
  
  availableYears.forEach(y => {
    const opt = document.createElement('option');
    opt.value = y;
    opt.textContent = y;
    yearSelect.appendChild(opt);
  });

  const allRadio = document.querySelector('input[name="importMode"][value="all"]');
  if (allRadio) allRadio.checked = true;
  if ($('importYearContainer')) $('importYearContainer').style.display = 'none';
  if ($('importModalFileInput')) $('importModalFileInput').value = '';

  modal.style.display = 'flex';
}

function closeImportModal() {
  const modal = $('importModal');
  if (modal) modal.style.display = 'none';
}

window.openExportModal = openExportModal;
window.closeExportModal = closeExportModal;
window.openImportModal = openImportModal;
window.closeImportModal = closeImportModal;

document.querySelectorAll('input[name="exportMode"]').forEach(r => {
  r.addEventListener('change', (e) => {
    const yearContainer = $('exportYearContainer');
    const egresadoContainer = $('exportEgresadoContainer');
    if (yearContainer) yearContainer.style.display = e.target.value === 'year' ? 'block' : 'none';
    if (egresadoContainer) egresadoContainer.style.display = e.target.value === 'egresados' ? 'block' : 'none';
  });
});

document.querySelectorAll('input[name="importMode"]').forEach(r => {
  r.addEventListener('change', (e) => {
    const container = $('importYearContainer');
    if (container) {
      container.style.display = e.target.value === 'year' ? 'block' : 'none';
    }
  });
});

if ($('closeExportModal')) $('closeExportModal').addEventListener('click', closeExportModal);
if ($('btnCancelExport')) $('btnCancelExport').addEventListener('click', closeExportModal);

if ($('closeImportModal')) $('closeImportModal').addEventListener('click', closeImportModal);
if ($('btnCancelImport')) $('btnCancelImport').addEventListener('click', closeImportModal);

if ($('exportBtn')) {
  $('exportBtn').addEventListener('click', () => {
    openExportModal();
  });
}

if ($('btnConfirmExport')) {
  $('btnConfirmExport').addEventListener('click', async () => {
    const mode = document.querySelector('input[name="exportMode"]:checked')?.value || 'all';
    const selectedYear = mode === 'year' ? $('exportYearSelect').value : null;
    const egresadoYear = mode === 'egresados' ? $('exportEgresadoYearSelect').value : null;
    const exportAll = (mode === 'all');
    
    const btn = $('btnConfirmExport');
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Exportando...';
    
    const res = await eel.export_students(currentLevel, selectedYear, exportAll, mode, egresadoYear)();
    
    btn.disabled = false;
    btn.innerHTML = '<i class="fas fa-download"></i> Exportar';
    
    if (res.success) {
      closeExportModal();
      alert(`✅ Exportación exitosa.\n${res.count} alumno(s) exportados.\n\nEl archivo "${res.filename}" fue guardado en la carpeta "exportaciones". El Explorador de Windows lo abrirá automáticamente.`);
      await renderDashboard();
    } else {
      alert('⚠️ ' + res.error);
    }
  });
}

if ($('btnConfirmImport')) {
  $('btnConfirmImport').addEventListener('click', async () => {
    const fileInput = $('importModalFileInput');
    if (!fileInput || !fileInput.files[0]) {
      alert('Por favor selecciona un archivo ZIP para importar.');
      return;
    }
    const file = fileInput.files[0];
    const mode = document.querySelector('input[name="importMode"]:checked')?.value || 'all';
    const selectedYear = mode === 'year' ? $('importYearSelect').value : null;
    const isNewEntry = $('importModal').dataset.isNewEntry === "true";

    const btn = $('btnConfirmImport');
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Importando...';

    const reader = new FileReader();
    reader.onload = async function() {
      const base64zip = reader.result;
      const res = await eel.import_students(base64zip, currentLevel, isNewEntry, selectedYear)();
      
      btn.disabled = false;
      btn.innerHTML = '<i class="fas fa-file-import"></i> Importar';
      
      if (res.success) {
        closeImportModal();
        alert(`✅ Importación exitosa.\nSe importaron ${res.imported_count} estudiante(s).`);
        await renderDashboard();
      } else {
        alert('⚠️ Error al importar: ' + res.error);
      }
    };
    reader.readAsDataURL(file);
  });
}

function downloadZip(base64data, filename) {
  const link = document.createElement('a');
  link.href = 'data:application/zip;base64,' + base64data;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

if ($('importBtnLabel')) {
  $('importBtnLabel').addEventListener('click', (e) => {
    e.preventDefault();
    openImportModal(false);
  });
}

if ($('importNewEntryBtnLabel')) {
  $('importNewEntryBtnLabel').addEventListener('click', (e) => {
    e.preventDefault();
    openImportModal(true);
  });
}


function closePerfilScreen() {
  perfilScreen.style.display = 'none';
  perfilAlumnoActual = null;
}

const periodos = {
  'primaria': ['1er Grado', '2do Grado', '3er Grado', '4to Grado', '5to Grado', '6to Grado'],
  'prescolar': ['2do Nivel', '3er Nivel'],
  'bachillerato': ['1er A\u00f1o', '2do A\u00f1o', '3er A\u00f1o', '4to A\u00f1o', '5to A\u00f1o']
};

const sequenceOfPeriodos = [
  '2do Nivel', '3er Nivel',
  '1er Grado', '2do Grado', '3er Grado', '4to Grado', '5to Grado', '6to Grado',
  '1er A\u00f1o', '2do A\u00f1o', '3er A\u00f1o', '4to A\u00f1o', '5to A\u00f1o'
];

let perfilAlumnoActual = null;

async function openPerfil(alumnoId) {
  const alumno = students.find(s => s.id === alumnoId);
  if (!alumno) return;
  
  // Resetear modo repitiente SOLO si es un perfil diferente al actual
  if (!perfilAlumnoActual || perfilAlumnoActual.id !== alumnoId) {
    repitienteMode = false;
  }
  
  perfilAlumnoActual = alumno;
  
  // Llenar datos del perfil
  $('perfilNombreCompleto').textContent = alumno.nombre + ' ' + alumno.apellido;
  $('perfilCedula').textContent = alumno.cedula;
  $('perfilNivel').textContent = levelNames[alumno.level] || alumno.level;
  $('perfilTipo').textContent = alumno.tipo === 'Nuevo Ingreso' 
    ? `Nuevo Ingreso (${alumno.ingreso_periodo})` 
    : (alumno.tipo || 'Regular');
  
  const estadoEl = $('perfilEstado');
  estadoEl.textContent = alumno.status || 'Activo';
  if (alumno.status === 'Activo') {
    estadoEl.style.color = '#10b981';
  } else {
    estadoEl.style.color = '#f59e0b';
  }

  // Vivienda
  $('perfilDireccion').textContent = alumno.direccion || 'No registrada';
  $('perfilCiudad').textContent = alumno.ciudad || 'No registrada';
  $('perfilEstadoRes').textContent = alumno.estado_residencia || 'No registrado';
  $('perfilTelefono').textContent = alumno.telefono_casa || 'No registrado';

  // Render familiares (se cargan del backend)
  const famListEl = $('perfilFamiliaresList');
  famListEl.innerHTML = '<p style="color:#6b7280;"><i class="fas fa-spinner fa-spin"></i> Cargando familiares...</p>';

  eel.get_familiares(alumnoId)().then(famRes => {
    if (famRes.success && famRes.familiares && famRes.familiares.length > 0) {
      famListEl.innerHTML = famRes.familiares.map(f => `
        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:14px;display:grid;grid-template-columns:repeat(auto-fit, minmax(140px, 1fr));gap:12px;align-items:center;">
          <div>
            <span style="font-size:0.75rem;text-transform:uppercase;color:#64748b;font-weight:600;display:block;">Familiar / Parentesco</span>
            <strong style="color:#1e293b;font-size:0.9rem;">${f.parentesco}</strong>
          </div>
          <div>
            <span style="font-size:0.75rem;text-transform:uppercase;color:#64748b;font-weight:600;display:block;">Nombre Completo</span>
            <span style="color:#334155;font-size:0.9rem;">${f.nombre} ${f.apellido}</span>
          </div>
          <div>
            <span style="font-size:0.75rem;text-transform:uppercase;color:#64748b;font-weight:600;display:block;">Cédula</span>
            <span style="color:#334155;font-size:0.9rem;">${f.cedula || 'No registrada'}</span>
          </div>
          <div>
            <span style="font-size:0.75rem;text-transform:uppercase;color:#64748b;font-weight:600;display:block;">Teléfono</span>
            <span style="color:#334155;font-size:0.9rem;">${f.telefono || 'No registrado'}</span>
          </div>
        </div>
      `).join('');
    } else {
      famListEl.innerHTML = `
        <div style="padding:15px;text-align:center;color:#6b7280;background:#f3f4f6;border-radius:10px;font-size:0.9rem;">
          No hay familiares ni representantes registrados para este alumno.
        </div>`;
    }
  }).catch(err => {
    famListEl.innerHTML = `<p style="color:#ef4444;font-size:0.9rem;">Error al cargar familiares</p>`;
  });

  perfilScreen.style.display = 'block';
  perfilScreen.scrollTop = 0;
  
  // Cargar notas
  const notasContainer = $('perfilNotas');
  notasContainer.innerHTML = '<p style="color:#6b7280;"><i class="fas fa-spinner fa-spin"></i> Cargando archivos...</p>';
  
  const res = await eel.get_notas(alumnoId)();
  const notasSubidas = res.success ? res.notas : {};
  
  const isPrimariaEgresadoEnBach = (currentLevel === 'bachillerato') &&
    (alumno.level === 'primaria' || alumno.level === 'prescolar') &&
    alumno.tipo === 'Egresado';
  const effectiveCurPeriod = isPrimariaEgresadoEnBach ? '1er Año' : alumno.ingreso_periodo;

  // Auto-activar repitienteMode si ya existe una nota repitiente guardada para el período actual
  const isProgressiveCheck = ((alumno.tipo === 'Regular' || alumno.tipo === 'Nuevo Ingreso') && alumno.ingreso_periodo) || isPrimariaEgresadoEnBach;
  if (isProgressiveCheck && notasSubidas[effectiveCurPeriod + ' Repitiente']) {
    repitienteMode = true;
  }
  
  // Determinar la lista de periodos
  let perList = [];
  let entryIdx = -1;
  
  if (alumno.tipo === 'Egresado') {
    const keys = Object.keys(notasSubidas);
    if (keys.length > 0) {
      perList = keys;
    } else {
      perList = (alumno.level === 'bachillerato') ? ['Nota Final'] : ['6to Grado'];
    }
  } else if (alumno.tipo === 'Nuevo Ingreso' || alumno.tipo === 'Regular') {
    const fullList = periodos[alumno.level] || [];
    entryIdx = fullList.indexOf(alumno.ingreso_periodo);
    
    const seqIdx = sequenceOfPeriodos.indexOf(alumno.ingreso_periodo);
    if (seqIdx > 0) {
      const prevPeriod = sequenceOfPeriodos[seqIdx - 1];
      if (!fullList.includes(prevPeriod)) {
        perList = [prevPeriod, ...fullList];
        entryIdx = 1;
      } else {
        perList = fullList;
      }
    } else {
      perList = fullList;
    }
  } else {
    perList = periodos[alumno.level] || [];
  }
  
  notasContainer.innerHTML = '';
  let hasAnyNote = false;

  // ——— Para Primaria, Preescolar y Bachillerato Regular / Nuevo Ingreso (o Egresado de Primaria en Bachillerato): Flujo Progresivo ———
  const isProgressive = ((alumno.tipo === 'Regular' || alumno.tipo === 'Nuevo Ingreso') && alumno.ingreso_periodo) || isPrimariaEgresadoEnBach;

  // Helper para construir una fila de nota
  function buildNoteRow({id, period, displayPeriod, notaInfo, labelTag, labelColor, bgColor, borderStyle, isCurrentUpload, isRepitienteUpload, hintText}) {
    const tiene = !!notaInfo;
    if (tiene) hasAnyNote = true;
    const archivo = tiene ? notaInfo.archivo : null;
    const anioVal = tiene && notaInfo.anio ? ` (Año: ${notaInfo.anio})` : '';
    const badge = tiene
      ? `<span style="color:#10b981;font-size:0.85em;"><i class="fas fa-check-circle"></i> ${archivo}${anioVal}</span>`
      : (isCurrentUpload || isRepitienteUpload
          ? '<span style="color:#ef4444;font-size:0.85em;"><i class="fas fa-exclamation-circle"></i> Pendiente de subir</span>'
          : '<span style="color:#9ca3af;font-size:0.85em;"><i class="fas fa-times-circle"></i> Sin archivo</span>');
    const verBtn = tiene
      ? `<button onclick="verArchivo(${id}, '${period}')" style="background:#10b981;color:white;border:none;padding:6px 14px;border-radius:6px;cursor:pointer;font-size:0.85rem;"><i class="fa-solid fa-eye"></i> Ver</button>`
      : '';
    const safeP = period.replace(/[^a-zA-Z0-9]/g, '_');
    const onchangeAttr = isCurrentUpload
      ? `uploadFileFromPerfil(${id}, '${period}', this, true)`
      : isRepitienteUpload
        ? `uploadRepitienteFromPerfil(${id}, '${period}', this)`
        : `uploadFileFromPerfil(${id}, '${period}', this)`;
    const uploadLabel = tiene
      ? 'Reemplazar'
      : (isCurrentUpload ? 'Subir Nota Actual' : isRepitienteUpload ? 'Subir Nota Repitiente' : 'Subir');
    const uploadBtnColor = isRepitienteUpload ? '#dc2626' : '#4f46e5';
    const fontWeight = (isCurrentUpload || isRepitienteUpload) ? '600' : '400';
    const shownName = displayPeriod || period;
    const hintHTML = hintText
      ? `<small style="display:block;color:${isRepitienteUpload ? '#dc2626' : '#4f46e5'};margin-top:3px;font-size:0.78rem;font-weight:500;">${hintText}</small>`
      : '';
    const row = document.createElement('div');
    row.style.cssText = `display:flex;justify-content:space-between;align-items:center;padding:12px 16px;background:${bgColor};border:${borderStyle};border-radius:10px;margin-bottom:8px;`;
    row.innerHTML = `
      <div style="flex:1;min-width:0;">
        <span style="font-weight:600;color:#374151;">${shownName}
          <span style="background:${labelColor};color:white;padding:2px 6px;border-radius:4px;font-size:0.75rem;margin-left:8px;font-weight:normal;">${labelTag}</span>
        </span><br>
        <small>${badge}</small>
        ${hintHTML}
      </div>
      <div style="display:flex;gap:8px;align-items:center;flex-shrink:0;">
        ${verBtn}
        <input type="text" id="panio_${id}_${safeP}" data-periodo="${period}" placeholder="Año" style="width:70px;padding:4px 8px;border:1px solid #d1d5db;border-radius:6px;font-size:0.85rem;" value="${tiene && notaInfo.anio ? notaInfo.anio : new Date().getFullYear()}" disabled class="anio-input">
        <input type="file" id="pfile_${id}_${safeP}" style="display:none;" onchange="${onchangeAttr}">
        <button onclick="document.getElementById('pfile_${id}_${safeP}').click()" style="background:${uploadBtnColor};color:white;border:none;padding:6px 14px;border-radius:6px;cursor:pointer;font-size:0.85rem;font-weight:${fontWeight};">
          <i class="fas fa-upload"></i> ${uploadLabel}
        </button>
      </div>
    `;
    return row;
  }

  if (isProgressive) {
    const curPeriod = effectiveCurPeriod;
    let prevPeriods = [];

    if (alumno.level === 'bachillerato' || isPrimariaEgresadoEnBach) {
      const bOrder = ['6to Grado', '1er Año', '2do Año', '3er Año', '4to Año', '5to Año'];
      if (curPeriod === '1er Año') {
        if (notasSubidas['6to Grado']) prevPeriods.push('6to Grado');
      } else if (curPeriod === '2do Año') {
        if (notasSubidas['1er Año']) prevPeriods.push('1er Año');
      } else if (curPeriod === '3er Año') {
        if (notasSubidas['1er Año']) prevPeriods.push('1er Año');
        if (notasSubidas['2do Año']) prevPeriods.push('2do Año');
      } else if (curPeriod === '4to Año') {
        if (notasSubidas['2do Año']) prevPeriods.push('2do Año');
        if (notasSubidas['3er Año']) prevPeriods.push('3er Año');
      } else if (curPeriod === '5to Año') {
        if (notasSubidas['3er Año']) prevPeriods.push('3er Año');
        if (notasSubidas['4to Año']) prevPeriods.push('4to Año');
      }
      // Incluir cualquier otra nota previa que exista en notasSubidas (excluyendo repitientes ya mostradas)
      Object.keys(notasSubidas).forEach(k => {
        if (k !== curPeriod && k !== 'Nota Final' && !prevPeriods.includes(k) && !k.endsWith(' Repitiente')) {
          prevPeriods.push(k);
        }
      });
      prevPeriods.sort((a, b) => bOrder.indexOf(a) - bOrder.indexOf(b));
    } else {
      // Primaria / Preescolar: solo el año anterior inmediato
      const seqIdx2 = sequenceOfPeriodos.indexOf(alumno.ingreso_periodo);
      const prevPeriod = seqIdx2 > 0 ? sequenceOfPeriodos[seqIdx2 - 1] : null;
      if (prevPeriod) prevPeriods = [prevPeriod];
    }

    // 1. Renderizar notas de años anteriores
    prevPeriods.forEach(p => {
      notasContainer.appendChild(buildNoteRow({
        id: alumnoId, period: p, displayPeriod: p, notaInfo: notasSubidas[p],
        labelTag: 'Año Anterior', labelColor: '#6b7280',
        bgColor: '#f9fafb', borderStyle: '1px solid #e5e7eb',
        isCurrentUpload: false, isRepitienteUpload: false, hintText: ''
      }));
    });

    // 2. Renderizar fila(s) según modo repitiente
    if (repitienteMode) {
      // Clave en BD: "1er Año Repitiente"; display: "Repitiente de 1er Año"
      const repPeriodKey = curPeriod + ' Repitiente';
      const repNota = notasSubidas[repPeriodKey];

      // Fila REPITIENTE (arriba) — sube nota sin promover
      const repRow = buildNoteRow({
        id: alumnoId,
        period: repPeriodKey,
        displayPeriod: 'Repitiente de ' + curPeriod,
        notaInfo: repNota,
        labelTag: '↺ Repitiente',
        labelColor: '#dc2626',
        bgColor: '#fff5f5',
        borderStyle: '2px solid #dc2626',
        isCurrentUpload: false,
        isRepitienteUpload: true,
        hintText: `Nota del año que el alumno repitió (${curPeriod}). No genera promoción.`
      });
      notasContainer.appendChild(repRow);

      // Separador visual
      const sep = document.createElement('div');
      sep.style.cssText = 'display:flex;align-items:center;gap:8px;padding:6px 4px;color:#9ca3af;font-size:0.8rem;';
      sep.innerHTML = '<div style="flex:1;height:1px;background:#e5e7eb;"></div><i class="fas fa-arrow-down"></i><span>Nota del año actual</span><div style="flex:1;height:1px;background:#e5e7eb;"></div>';
      notasContainer.appendChild(sep);

      // Fila NORMAL del año actual (abajo) — promueve
      const curNota = notasSubidas[curPeriod];
      let hintText = 'Al subir esta nota, el alumno avanzará al siguiente grado.';
      if (alumno.level === 'bachillerato' || isPrimariaEgresadoEnBach) {
        if (curPeriod === '1er Año') hintText = 'Al subir esta nota, se guardará 1er Año, se eliminará 6to Grado y el alumno avanzará a 2do Año de Bachillerato.';
        else if (curPeriod === '2do Año') hintText = 'Al subir esta nota, se conservará la nota de 1er Año y el alumno avanzará a 3er Año.';
        else if (curPeriod === '3er Año') hintText = 'Al subir esta nota, se eliminará la nota de 1er Año (conservando 2do Año) y el alumno avanzará a 4to Año.';
        else if (curPeriod === '4to Año') hintText = 'Al subir esta nota, se eliminará la nota de 2do Año (conservando 3er Año) y el alumno avanzará a 5to Año.';
        else if (curPeriod === '5to Año') hintText = 'Al subir esta nota, pasará a ser la NOTA FINAL y el estudiante pasará a ser GRADUADO.';
      } else {
        if (curPeriod === '6to Grado') hintText = 'Al subir esta nota, pasará a ser la nota final de primaria y el alumno pasará a ser Egresado.';
      }
      const curRow2 = buildNoteRow({
        id: alumnoId,
        period: curPeriod,
        displayPeriod: curPeriod,
        notaInfo: curNota,
        labelTag: 'Año Actual ✦',
        labelColor: '#4f46e5',
        bgColor: '#eff6ff',
        borderStyle: '2px solid #4f46e5',
        isCurrentUpload: true,
        isRepitienteUpload: false,
        hintText: hintText
      });
      notasContainer.appendChild(curRow2);

    } else {
      // Modo normal: solo fila del año actual
      const curNota = notasSubidas[curPeriod];
      if (curNota) hasAnyNote = true;
      let hintText = 'Al subir esta nota, pasará a ser el año anterior y el alumno avanzará al siguiente grado.';
      if (alumno.level === 'bachillerato' || isPrimariaEgresadoEnBach) {
        if (curPeriod === '1er Año') hintText = 'Al subir esta nota, se guardará 1er Año, se eliminará 6to Grado y el alumno avanzará a 2do Año de Bachillerato.';
        else if (curPeriod === '2do Año') hintText = 'Al subir esta nota, se conservará la nota de 1er Año y el alumno avanzará a 3er Año.';
        else if (curPeriod === '3er Año') hintText = 'Al subir esta nota, se eliminará la nota de 1er Año (conservando 2do Año) y el alumno avanzará a 4to Año.';
        else if (curPeriod === '4to Año') hintText = 'Al subir esta nota, se eliminará la nota de 2do Año (conservando 3er Año) y el alumno avanzará a 5to Año.';
        else if (curPeriod === '5to Año') hintText = 'Al subir esta nota, pasará a ser la NOTA FINAL, se limpiarán las notas anteriores y el estudiante pasará a ser GRADUADO.';
      } else {
        if (curPeriod === '6to Grado') hintText = 'Al subir esta nota, pasará a ser la nota final de primaria y el alumno pasará a ser Egresado.';
      }
      const curRow = buildNoteRow({
        id: alumnoId, period: curPeriod, displayPeriod: curPeriod, notaInfo: curNota,
        labelTag: 'Año Actual ✦', labelColor: '#4f46e5',
        bgColor: '#eff6ff', borderStyle: '2px solid #4f46e5',
        isCurrentUpload: true, isRepitienteUpload: false,
        hintText: hintText
      });
      notasContainer.appendChild(curRow);
    }

  } else {
    // ——— Default rendering for all other cases ———
    for (let i = 0; i < perList.length; i++) {
      const p = perList[i];
      const notaInfo = notasSubidas[p];
      const tieneNota = !!notaInfo;
      if (tieneNota) hasAnyNote = true;
      const nombreArchivo = tieneNota ? notaInfo.archivo : null;
      const anio = tieneNota && notaInfo.anio ? ` (Año: ${notaInfo.anio})` : '';

      let labelPrefix = '';
      let badge = '';
      
      badge = tieneNota
        ? `<span style="color:#10b981;font-size:0.85em;"><i class="fas fa-check-circle"></i> ${nombreArchivo}${anio}</span>`
        : '<span style="color:#9ca3af;font-size:0.85em;"><i class="fas fa-times-circle"></i> Sin archivo</span>';
      
      const verBtn = tieneNota
        ? `<button onclick="verArchivo(${alumnoId}, '${p}')" style="background:#10b981;color:white;border:none;padding:6px 14px;border-radius:6px;cursor:pointer;font-size:0.85rem;">
             <i class="fa-solid fa-eye"></i> Ver
           </button>`
        : '';

      const row = document.createElement('div');
      row.style.cssText = 'display:flex;justify-content:space-between;align-items:center;padding:12px 16px;background:#f9fafb;border:1px solid #e5e7eb;border-radius:10px;';
      row.innerHTML = `
        <div>
          <span style="font-weight:600;color:#374151;">${p}${labelPrefix}</span><br>
          <small>${badge}</small>
        </div>
        <div style="display:flex;gap:8px;align-items:center;">
          ${verBtn}
          <input type="text" id="panio_${alumnoId}_${p.replace(/[^a-zA-Z0-9]/g, '_')}" data-periodo="${p}" placeholder="Año" style="width:70px;padding:4px 8px;border:1px solid #d1d5db;border-radius:6px;font-size:0.85rem;" value="${tieneNota && notaInfo.anio ? notaInfo.anio : new Date().getFullYear()}" disabled class="anio-input">
          <input type="file" id="pfile_${alumnoId}_${p.replace(/[^a-zA-Z0-9]/g, '_')}" style="display:none;" onchange="uploadFileFromPerfil(${alumnoId}, '${p}', this)">
          <button onclick="document.getElementById('pfile_${alumnoId}_${p.replace(/[^a-zA-Z0-9]/g, '_')}').click()" style="background:#4f46e5;color:white;border:none;padding:6px 14px;border-radius:6px;cursor:pointer;font-size:0.85rem;">
            <i class="fas fa-upload"></i> Subir
          </button>
        </div>
      `;
      notasContainer.appendChild(row);
    }
  }

  // Botón Repitiente: solo visible en modo progresivo
  const btnRep = document.getElementById('btnRepitiente');
  if (btnRep) {
    btnRep.style.display = isProgressive ? 'flex' : 'none';
    if (repitienteMode) {
      btnRep.style.background = '#7f1d1d';
      btnRep.innerHTML = '<i class="fas fa-times"></i> Cancelar Repitiente';
    } else {
      btnRep.style.background = '#ef4444';
      btnRep.innerHTML = '<i class="fas fa-redo"></i> Repitiente';
    }
  }

  const btnEditAnios = document.getElementById('btnEditAnios');
  if (btnEditAnios) {
    btnEditAnios.style.display = hasAnyNote ? 'inline-block' : 'none';
    btnEditAnios.innerHTML = '<i class="fas fa-edit"></i> Editar Años';
    btnEditAnios.dataset.editing = 'false';
  }
}

async function toggleEditAnios() {
  const btn = document.getElementById('btnEditAnios');
  if (!btn || !perfilAlumnoActual) return;
  const isEditing = btn.dataset.editing === 'true';

  const inputs = document.querySelectorAll('#perfilNotas .anio-input');
  
  if (!isEditing) {
    // Enable editing
    btn.dataset.editing = 'true';
    btn.innerHTML = '<i class="fas fa-save"></i> Guardar Años';
    btn.style.background = '#10b981';
    inputs.forEach(input => input.disabled = false);
  } else {
    // Save changes
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Guardando...';
    
    const periodosAnios = {};
    inputs.forEach(input => {
      periodosAnios[input.dataset.periodo] = input.value.trim();
    });

    const res = await eel.update_anios(perfilAlumnoActual.id, periodosAnios)();
    
    btn.disabled = false;
    if (res.success) {
      openPerfil(perfilAlumnoActual.id);
    } else {
      alert('Error guardando años: ' + res.error);
      btn.dataset.editing = 'false';
      btn.innerHTML = '<i class="fas fa-edit"></i> Editar Años';
      btn.style.background = '#f59e0b';
      inputs.forEach(input => input.disabled = true);
    }
  }
}

// ============ REPITIENTE ============
async function toggleRepitiente() {
  if (!perfilAlumnoActual) return;

  if (repitienteMode) {
    // Cancelar modo repitiente
    // Si ya hay una nota repitiente guardada, preguntar si eliminarla
    const curPeriod = perfilAlumnoActual.ingreso_periodo;
    const repPeriodKey = curPeriod + ' Repitiente';
    const notasRes = await eel.get_notas(perfilAlumnoActual.id)();
    const notasSubidas = notasRes.success ? notasRes.notas : {};

    if (notasSubidas[repPeriodKey]) {
      const ok = confirm(
        `¿Cancelar el modo repitiente?\n\n` +
        `Ya tienes una nota guardada como "Repitiente de ${curPeriod}".\n` +
        `Si cancelas, esa nota se eliminará permanentemente.\n\n` +
        `¿Deseas continuar?`
      );
      if (!ok) return;
      // Eliminar nota repitiente del backend
      await eel.delete_nota(perfilAlumnoActual.id, repPeriodKey)();
    }

    repitienteMode = false;
    openPerfil(perfilAlumnoActual.id);
  } else {
    // Activar modo repitiente
    repitienteMode = true;
    openPerfil(perfilAlumnoActual.id);
  }
}

async function uploadRepitienteFromPerfil(alumnoId, repPeriodKey, inputEl) {
  // repPeriodKey almacenado como "1er Año Repitiente" etc.
  const file = inputEl.files[0];
  if (!file) return;

  // Nombre de display: "Repitiente de 1er Año"
  const displayName = repPeriodKey.replace(/ Repitiente$/, '');

  const confirmed = confirm(
    `¿Confirmar subida de la nota "Repitiente de ${displayName}"?\n\n` +
    `• Esta nota quedará guardada como el año que repitió el alumno.\n` +
    `• El alumno NO avanzará de año.\n` +
    `• Podrás ver esta nota en el perfil mientras esté en modo repitiente.`
  );
  if (!confirmed) { inputEl.value = ''; return; }

  const anioInputId = `panio_${alumnoId}_${repPeriodKey.replace(/[^a-zA-Z0-9]/g, '_')}`;
  const anioInput = document.getElementById(anioInputId);
  const anio = anioInput ? anioInput.value.trim() : new Date().getFullYear().toString();

  const reader = new FileReader();
  reader.onload = async function() {
    const base64 = reader.result;
    // Buscar el botón de subir de este input
    const parentDiv = inputEl.parentElement;
    const uploadBtn = parentDiv ? Array.from(parentDiv.querySelectorAll('button')).find(b => b.type !== 'button' || b.onclick) || parentDiv.querySelector('button:last-child') : null;
    if (uploadBtn) uploadBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
    // upload_nota detecta " Repitiente" y NO dispara promoción
    const res = await eel.upload_nota(alumnoId, repPeriodKey, base64, file.name, anio)();
    if (res.success) {
      const updated = await eel.get_alumnos(null)();
      students = updated;
      const freshAlumno = students.find(s => s.id === alumnoId);
      if (freshAlumno) perfilAlumnoActual = freshAlumno;
      openPerfil(alumnoId);
    } else {
      alert('Error subiendo el archivo: ' + res.error);
    }
  };
  reader.readAsDataURL(file);
}

async function deleteFromProfile() {
  if (!perfilAlumnoActual) return;
  if (!confirm('¿Eliminar a ' + perfilAlumnoActual.nombre + ' ' + perfilAlumnoActual.apellido + ' y todos sus archivos?')) return;
  const res = await eel.delete_alumno(parseInt(perfilAlumnoActual.id))();
  if (res.success) {
    closePerfilScreen();
    renderDashboard();
  } else {
    alert('Error al eliminar: ' + res.error);
  }
}

async function uploadFileFromPerfil(alumnoId, periodo, inputEl, isCurrentYear = false) {
  const file = inputEl.files[0];
  if (!file) return;

  if (isCurrentYear) {
    let confirmMsg = `¿Confirmar subida de nota para "${periodo}"?\n\n`;
    if (periodo === '1er Año') {
      confirmMsg += `• Se guardará la nota de 1er Año.\n• El alumno avanzará a 2do Año.`;
    } else if (periodo === '2do Año') {
      confirmMsg += `• Se guardará la nota de 2do Año (conservando la de 1er Año).\n• El alumno avanzará a 3er Año.`;
    } else if (periodo === '3er Año') {
      confirmMsg += `• Se guardará la nota de 3er Año.\n• Se eliminará automáticamente la nota de 1er Año.\n• El alumno avanzará a 4to Año.`;
    } else if (periodo === '4to Año') {
      confirmMsg += `• Se guardará la nota de 4to Año.\n• Se eliminará automáticamente la nota de 2do Año.\n• El alumno avanzará a 5to Año.`;
    } else if (periodo === '5to Año') {
      confirmMsg += `• Esta nota pasará a ser la NOTA FINAL.\n• Se eliminarán las notas de años anteriores.\n• El estudiante pasará a ser GRADUADO (Egresado).`;
    } else if (periodo === '6to Grado') {
      confirmMsg += `• Esta nota pasará a ser la nota final de primaria.\n• Se eliminará la nota anterior (5to Grado).\n• El alumno pasará al estado de EGRESADO.`;
    } else {
      confirmMsg += `• Esta nota pasará a ser la nota del año anterior.\n• La nota anterior se eliminará automáticamente.\n• El alumno avanzará al siguiente grado.`;
    }
    const confirmed = confirm(confirmMsg);
    if (!confirmed) return;
  }

  const anioInputId = `panio_${alumnoId}_${periodo.replace(/[^a-zA-Z0-9]/g, '_')}`;
  const anioInput = document.getElementById(anioInputId);
  const anio = anioInput ? anioInput.value.trim() : new Date().getFullYear().toString();

  const reader = new FileReader();
  reader.onload = async function() {
    const base64 = reader.result;
    const parentDiv = inputEl.closest('div[style]');
    const uploadBtn = parentDiv ? Array.from(parentDiv.querySelectorAll('button')).pop() : null;
    if (uploadBtn) uploadBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
    const res = await eel.upload_nota(alumnoId, periodo, base64, file.name, anio)();
    if (res.success) {
      // Reload student list so the new ingreso_periodo/nivel is reflected
      const updated = await eel.get_alumnos(null)();
      students = updated;
      // Find the (possibly promoted) student by id and reopen their profile
      const freshAlumno = students.find(s => s.id === alumnoId);
      if (freshAlumno) {
        perfilAlumnoActual = freshAlumno;
      }
      openPerfil(alumnoId);
    } else {
      alert('Error subiendo el archivo: ' + res.error);
    }
  };
  reader.readAsDataURL(file);
}

async function verArchivo(alumnoId, periodo) {
  const res = await eel.open_nota_file(alumnoId, periodo)();
  if (!res.success) {
    alert('No se pudo abrir el archivo: ' + res.error);
  }
}

// ============ HAMBURGER ============
hamburger.addEventListener('click', () => {
  sidebar.classList.toggle('open');
});

document.addEventListener('click', (e) => {
  if (window.innerWidth <= 768 && !sidebar.contains(e.target) && !hamburger.contains(e.target)) {
    sidebar.classList.remove('open');
  }
});

// ============ RECUPERACIÓN DE CONTRASEÑA ============
let recoveryUsername = '';
let currentQuestionIndex = null;

const recoveryModal = $('recoveryModal');
const recStep1 = $('recoveryStep1');
const recStep2 = $('recoveryStep2');
const recStep3 = $('recoveryStep3');
const recError1 = $('recError1');
const recError2 = $('recError2');

function openRecoveryModal() {
  recoveryUsername = '';
  currentQuestionIndex = null;
  if ($('recUsernameInput')) $('recUsernameInput').value = '';
  if ($('recAnswerInput')) $('recAnswerInput').value = '';
  if (recError1) { recError1.textContent = ''; recError1.style.display = 'none'; }
  if (recError2) { recError2.textContent = ''; recError2.style.display = 'none'; }

  recStep1.style.display = 'block';
  recStep2.style.display = 'none';
  recStep3.style.display = 'none';

  recoveryModal.style.display = 'flex';
  setTimeout(() => { if ($('recUsernameInput')) $('recUsernameInput').focus(); }, 100);
}

function closeRecoveryModal() {
  recoveryModal.style.display = 'none';
}

if ($('btnOpenRecovery')) {
  $('btnOpenRecovery').addEventListener('click', openRecoveryModal);
}
if ($('btnCloseRecoveryModal')) {
  $('btnCloseRecoveryModal').addEventListener('click', closeRecoveryModal);
}
if ($('btnCancelRec1')) {
  $('btnCancelRec1').addEventListener('click', closeRecoveryModal);
}

// Paso 1: Buscar usuario y obtener una pregunta aleatoria
if ($('btnSubmitUser')) {
  $('btnSubmitUser').addEventListener('click', async () => {
    const username = $('recUsernameInput').value.trim();
    recError1.style.display = 'none';

    if (!username) {
      recError1.textContent = 'Por favor ingresa tu nombre de usuario';
      recError1.style.display = 'block';
      return;
    }

    const btn = $('btnSubmitUser');
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';

    const res = await eel.get_security_question(username)();

    btn.disabled = false;
    btn.innerHTML = '<span>Continuar</span> <i class="fas fa-arrow-right"></i>';

    if (res.success) {
      recoveryUsername = res.username;
      currentQuestionIndex = res.question_index;

      $('recUserDisplay').textContent = recoveryUsername;
      $('recQuestionDisplay').textContent = `"${res.question}"`;
      $('recAnswerInput').value = '';
      recError2.style.display = 'none';

      recStep1.style.display = 'none';
      recStep2.style.display = 'block';
      setTimeout(() => { $('recAnswerInput').focus(); }, 100);
    } else {
      recError1.textContent = res.error || 'No se encontró el usuario';
      recError1.style.display = 'block';
    }
  });

  // Permitir presionar Enter en el input de usuario
  if ($('recUsernameInput')) {
    $('recUsernameInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        $('btnSubmitUser').click();
      }
    });
  }
}

// Cambiar de pregunta (probar otra de las 3 preguntas)
if ($('btnTryAnotherQuestion')) {
  $('btnTryAnotherQuestion').addEventListener('click', async () => {
    const btn = $('btnTryAnotherQuestion');
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Buscando otra pregunta...';

    const res = await eel.get_security_question(recoveryUsername, currentQuestionIndex)();

    btn.disabled = false;
    btn.innerHTML = '<i class="fas fa-sync-alt"></i> Probar con otra de mis preguntas';

    if (res.success) {
      currentQuestionIndex = res.question_index;
      $('recQuestionDisplay').textContent = `"${res.question}"`;
      $('recAnswerInput').value = '';
      recError2.style.display = 'none';
      $('recAnswerInput').focus();
    }
  });
}

// Volver al Paso 1
if ($('btnBackToStep1')) {
  $('btnBackToStep1').addEventListener('click', () => {
    recStep2.style.display = 'none';
    recStep1.style.display = 'block';
    $('recUsernameInput').focus();
  });
}

// Paso 2: Verificar respuesta
if ($('btnVerifyAnswer')) {
  $('btnVerifyAnswer').addEventListener('click', async () => {
    const answer = $('recAnswerInput').value.trim().toUpperCase();
    recError2.style.display = 'none';

    if (!answer) {
      recError2.textContent = 'Por favor ingresa tu respuesta en MAYÚSCULAS';
      recError2.style.display = 'block';
      return;
    }

    const btn = $('btnVerifyAnswer');
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';

    const res = await eel.verify_security_answer(recoveryUsername, currentQuestionIndex, answer)();

    btn.disabled = false;
    btn.innerHTML = '<span>Verificar</span> <i class="fas fa-check"></i>';

    if (res.success) {
      $('recResultUser').value = res.username;
      $('recResultPass').value = res.password;

      recStep2.style.display = 'none';
      recStep3.style.display = 'block';
    } else {
      recError2.textContent = res.error || 'Respuesta incorrecta';
      recError2.style.display = 'block';
    }
  });

  // Permitir presionar Enter en el input de respuesta
  if ($('recAnswerInput')) {
    $('recAnswerInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        $('btnVerifyAnswer').click();
      }
    });
  }
}

// Copiar Usuario
if ($('btnCopyUser')) {
  $('btnCopyUser').addEventListener('click', () => {
    const val = $('recResultUser').value;
    if (!val) return;
    navigator.clipboard.writeText(val).then(() => {
      const btn = $('btnCopyUser');
      const originalHTML = btn.innerHTML;
      btn.innerHTML = '<i class="fas fa-check"></i> <span>¡Copiado!</span>';
      btn.style.background = '#059669';
      setTimeout(() => {
        btn.innerHTML = originalHTML;
        btn.style.background = '#4f46e5';
      }, 1800);
    }).catch(err => {
      alert('Usuario copiado: ' + val);
    });
  });
}

// Copiar Contraseña
if ($('btnCopyPass')) {
  $('btnCopyPass').addEventListener('click', () => {
    const val = $('recResultPass').value;
    if (!val) return;
    navigator.clipboard.writeText(val).then(() => {
      const btn = $('btnCopyPass');
      const originalHTML = btn.innerHTML;
      btn.innerHTML = '<i class="fas fa-check"></i> <span>¡Copiado!</span>';
      btn.style.background = '#059669';
      setTimeout(() => {
        btn.innerHTML = originalHTML;
        btn.style.background = '#10b981';
      }, 1800);
    }).catch(err => {
      alert('Contraseña copiada: ' + val);
    });
  });
}

// Ir a Iniciar Sesión desde Paso 3
if ($('btnGoToLogin')) {
  $('btnGoToLogin').addEventListener('click', () => {
    closeRecoveryModal();
    if ($('username')) {
      $('username').value = recoveryUsername;
    }
    if ($('password')) {
      $('password').value = '';
      $('password').focus();
    }
  });
}

// ============ SEGURIDAD DE MI CUENTA (DOCENTES) ============
const userSecurityModal = $('userSecurityModal');

async function openUserSecurityModal() {
  if (!currentUser || !currentUser.id) return;
  const errorEl = $('secError');
  const successEl = $('secSuccess');
  if (errorEl) errorEl.style.display = 'none';
  if (successEl) successEl.style.display = 'none';
  if ($('secNewPass')) $('secNewPass').value = '';
  if ($('secNewPassConfirm')) $('secNewPassConfirm').value = '';

  $('secUsernameDisplay').value = currentUser.username;

  const res = await eel.get_user_security(currentUser.id)();
  if (res.success && res.data) {
    $('secP1').value = res.data.pregunta_1 || '';
    $('secR1').value = res.data.respuesta_1 || '';
    $('secP2').value = res.data.pregunta_2 || '';
    $('secR2').value = res.data.respuesta_2 || '';
    $('secP3').value = res.data.pregunta_3 || '';
    $('secR3').value = res.data.respuesta_3 || '';
  }

  userSecurityModal.style.display = 'flex';
}

function closeUserSecurityModal() {
  if (userSecurityModal) userSecurityModal.style.display = 'none';
}

if ($('btnOpenUserSecurity')) {
  $('btnOpenUserSecurity').addEventListener('click', openUserSecurityModal);
}
if ($('btnCloseUserSecurity')) {
  $('btnCloseUserSecurity').addEventListener('click', closeUserSecurityModal);
}
if ($('btnCancelUserSecurity')) {
  $('btnCancelUserSecurity').addEventListener('click', closeUserSecurityModal);
}

const userSecurityForm = $('userSecurityForm');
if (userSecurityForm) {
  userSecurityForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errorEl = $('secError');
    const successEl = $('secSuccess');
    errorEl.style.display = 'none';
    successEl.style.display = 'none';

    const newPass = $('secNewPass').value.trim();
    const newPassConf = $('secNewPassConfirm').value.trim();
    const p1 = $('secP1').value.trim().toUpperCase();
    const r1 = $('secR1').value.trim().toUpperCase();
    const p2 = $('secP2').value.trim().toUpperCase();
    const r2 = $('secR2').value.trim().toUpperCase();
    const p3 = $('secP3').value.trim().toUpperCase();
    const r3 = $('secR3').value.trim().toUpperCase();

    if (newPass) {
      if (newPass !== newPassConf) {
        errorEl.textContent = 'Las contraseñas no coinciden';
        errorEl.style.display = 'block';
        return;
      }
      if (newPass.length < 4) {
        errorEl.textContent = 'La contraseña debe tener al menos 4 caracteres';
        errorEl.style.display = 'block';
        return;
      }
    }

    if (!p1 || !r1 || !p2 || !r2 || !p3 || !r3) {
      errorEl.textContent = 'Debes completar las 3 preguntas y 3 respuestas de seguridad en MAYÚSCULAS';
      errorEl.style.display = 'block';
      return;
    }

    const btn = $('btnSaveUserSecurity');
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Guardando...';

    const res = await eel.update_user_security(currentUser.id, newPass, p1, r1, p2, r2, p3, r3)();

    btn.disabled = false;
    btn.innerHTML = '<span>Guardar Cambios</span> <i class="fas fa-save"></i>';

    if (res.success) {
      successEl.style.display = 'block';
      if ($('secNewPass')) $('secNewPass').value = '';
      if ($('secNewPassConfirm')) $('secNewPassConfirm').value = '';
      setTimeout(() => {
        successEl.style.display = 'none';
        closeUserSecurityModal();
      }, 1800);
    } else {
      errorEl.textContent = res.error || 'Error al guardar cambios';
      errorEl.style.display = 'block';
    }
  });
}

// ============ INFORMACIÓN DE ALMACENAMIENTO EN LA NUBE ============
async function loadCloudStorageInfo() {
  const refreshIcon = $('iconRefreshStorage');
  if (refreshIcon) refreshIcon.classList.add('fa-spin');

  try {
    const res = await eel.get_cloud_storage_info()();
    if (refreshIcon) refreshIcon.classList.remove('fa-spin');

    if (res && res.success) {
      const rawPct = res.percentage || 0;
      // Mínimo visual: si hay datos (> 0 bytes), mostrar al menos 3% para que la barra sea visible
      const pct = res.used_bytes > 0 ? Math.max(rawPct, 3) : 0;

      let barColor = 'linear-gradient(90deg, #f38020, #ea580c)';
      if (rawPct > 85) {
        barColor = 'linear-gradient(90deg, #ef4444, #dc2626)';
      } else if (rawPct > 60) {
        barColor = 'linear-gradient(90deg, #f59e0b, #d97706)';
      }

      // Actualizar tarjeta en viewAdminAccount
      if ($('adminStorageUsedText')) $('adminStorageUsedText').textContent = res.used_str;
      if ($('adminStorageTotalText')) $('adminStorageTotalText').textContent = res.total_str;
      if ($('adminStorageFreeText')) $('adminStorageFreeText').textContent = `${res.free_str} libres`;
      if ($('adminStoragePercentText')) $('adminStoragePercentText').textContent = `${res.percentage}%`;
      if ($('adminStorageFilesCount')) $('adminStorageFilesCount').textContent = `${res.files_count}`;
      if ($('adminStorageProgressBar')) {
        $('adminStorageProgressBar').style.width = `${pct}%`;
        $('adminStorageProgressBar').style.background = barColor;
      }

      // Actualizar barra dentro de modalCloudBackup
      if ($('modalStorageUsedText')) $('modalStorageUsedText').textContent = res.used_str;
      if ($('modalStorageFreeText')) $('modalStorageFreeText').textContent = `${res.free_str} libres`;
      if ($('modalStoragePercentText')) $('modalStoragePercentText').textContent = `${res.percentage}%`;
      if ($('modalStorageProgressBar')) {
        $('modalStorageProgressBar').style.width = `${pct}%`;
        $('modalStorageProgressBar').style.background = barColor;
      }

      // Consultar los últimos respaldos de Primaria y Bachillerato para mostrarlos en la tarjeta de admin
      try {
        const sumRes = await eel.get_latest_backups_summary()();
        if (sumRes && sumRes.success) {
          const bBach = sumRes.latest_bachillerato;
          const bPrim = sumRes.latest_primaria;

          if ($('adminLatestBachText')) {
            $('adminLatestBachText').textContent = bBach ? `${bBach.fecha} (${bBach.size})` : 'Ninguno en la nube';
          }
          if ($('adminLatestPrimText')) {
            $('adminLatestPrimText').textContent = bPrim ? `${bPrim.fecha} (${bPrim.size})` : 'Ninguno en la nube';
          }

          if ($('btnRestoreLatestCloud')) {
            $('btnRestoreLatestCloud').disabled = !sumRes.has_any;
          }
        }
      } catch (e_bk) {
        console.error("Error consultando últimos respaldos:", e_bk);
      }
    }
  } catch (e) {
    if (refreshIcon) refreshIcon.classList.remove('fa-spin');
    console.error("Error al obtener información de almacenamiento en la nube:", e);
  }
}
window.loadCloudStorageInfo = loadCloudStorageInfo;

async function restoreLatestCloudBackup() {
  try {
    const sumRes = await eel.get_latest_backups_summary()();
    if (!sumRes || !sumRes.success || !sumRes.has_any) {
      alert("No se encontraron respaldos guardados en Cloudflare R2 para restaurar.");
      return;
    }

    const bBach = sumRes.latest_bachillerato;
    const bPrim = sumRes.latest_primaria;
    const bTodos = sumRes.latest_todos;

    let detallesText = "";
    if (bTodos && (!bBach || bTodos.mtime >= bBach.mtime) && (!bPrim || bTodos.mtime >= bPrim.mtime)) {
      detallesText = `• Respaldo General (Todos): ${bTodos.filename} (${bTodos.fecha})`;
    } else {
      if (bBach) detallesText += `• Bachillerato: ${bBach.filename} (${bBach.fecha})\n`;
      if (bPrim) detallesText += `• Primaria / Preescolar: ${bPrim.filename} (${bPrim.fecha})\n`;
    }

    const confirmMsg = 
      `¿Deseas restaurar las últimas copias de seguridad de la nube?\n\n` +
      `Se recuperarán los datos de Primaria y Bachillerato al mismo tiempo:\n\n` +
      detallesText.trim() + `\n\n` +
      `Se actualizarán los estudiantes, notas y documentos en la base de datos de esta computadora.\n\n` +
      `¿Deseas continuar?`;

    if (!confirm(confirmMsg)) return;

    const btn = $('btnRestoreLatestCloud');
    let originalHTML = '';
    if (btn) {
      originalHTML = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Restaurando...';
    }

    const restoreRes = await eel.restore_latest_cloud_backup()();

    if (btn) {
      btn.disabled = false;
      btn.innerHTML = originalHTML;
    }

    if (restoreRes && restoreRes.success) {
      let filesList = "";
      if (restoreRes.details && restoreRes.details.length > 0) {
        filesList = restoreRes.details.map(d => `• ${d.nivel}: ${d.count} alumnos (${d.filename})`).join('\n');
      }

      alert(
        `¡Restauración Simultánea Completada con Éxito!\n\n` +
        `Se recuperaron los últimos datos de la nube:\n\n` +
        (filesList || `• Total de alumnos restaurados / actualizados: ${restoreRes.count}`) + `\n\n` +
        `Todos los estudiantes y notas de Primaria y Bachillerato están listos en el sistema.`
      );

      // Recargar alumnos en memoria y refrescar dashboard
      const updated = await eel.get_alumnos(null)();
      students = updated;
      await renderDashboard();
      await loadCloudStorageInfo();
    } else {
      alert("Error al restaurar: " + (restoreRes ? restoreRes.error : "Error desconocido"));
    }
  } catch (e) {
    alert("Error inesperado al restaurar: " + e);
  }
}
window.restoreLatestCloudBackup = restoreLatestCloudBackup;

// ============ MODAL COPIA EN LA NUBE (CLOUDFLARE R2) ============
async function updateModalCloudPeriodSelect() {
  const periodSel = $('cloudModalPeriodSelect');
  if (!periodSel) return;

  const isAdmin = currentUser && currentUser.isAdmin;
  let targetLvl = currentUser ? currentUser.level : currentLevel;
  if (isAdmin) {
    const selectLvl = $('cloudAdminLevelSelect');
    if (selectLvl) targetLvl = selectLvl.value;
  }

  periodSel.innerHTML = '<option value="">General (Todos los años/grados)</option>';
  try {
    const res = await eel.get_available_periods_for_backup(targetLvl)();
    if (res && res.success && res.periods && res.periods.length > 0) {
      res.periods.forEach(p => {
        const val = typeof p === 'object' ? p.periodo : p;
        const lbl = typeof p === 'object' ? `${p.periodo} (${p.nivel})` : p;
        const opt = document.createElement('option');
        opt.value = val;
        opt.textContent = lbl;
        periodSel.appendChild(opt);
      });
    }
  } catch (e) {
    console.error('Error cargando años/grados para modal:', e);
  }
}
window.updateModalCloudPeriodSelect = updateModalCloudPeriodSelect;

async function openCloudModal() {
  const modal = $('modalCloudBackup');
  if (!modal) return;
  
  const alertStatus = $('cloudAlertStatus');
  if (alertStatus) alertStatus.style.display = 'none';

  const isAdmin = currentUser && currentUser.isAdmin;
  const adminLevelBlock = $('cloudAdminLevelBlock');
  const levelBadge = $('cloudLevelBadge');
  const btnSave = $('btnSaveCloudBackup');

  if (isAdmin) {
    if (adminLevelBlock) adminLevelBlock.style.display = 'block';
    if (levelBadge) levelBadge.textContent = 'Selección del Administrador';
  } else {
    if (adminLevelBlock) adminLevelBlock.style.display = 'none';
    const userLvl = currentUser ? currentUser.level : currentLevel;
    if (levelBadge) levelBadge.textContent = levelNames[userLvl] || userLvl;
  }

  if (btnSave) btnSave.disabled = false;
  modal.style.display = 'flex';

  loadCloudStorageInfo();
  await updateModalCloudPeriodSelect();
  await loadCloudBackups();
}

function closeCloudModal() {
  const modal = $('modalCloudBackup');
  if (modal) modal.style.display = 'none';
}

async function saveStudentsToCloud() {
  const alertStatus = $('cloudAlertStatus');
  const isAdmin = currentUser && currentUser.isAdmin;
  let targetLvl = currentUser ? currentUser.level : currentLevel;

  if (isAdmin) {
    const selectLvl = $('cloudAdminLevelSelect');
    if (selectLvl) targetLvl = selectLvl.value;
  }

  const periodSel = $('cloudModalPeriodSelect');
  const periodoFilter = periodSel ? periodSel.value : '';

  const btn = $('btnSaveCloudBackup');
  const originalHTML = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Guardando y subiendo a Cloudflare R2...';

  if (alertStatus) alertStatus.style.display = 'none';

  try {
    const res = await eel.backup_to_cloud(currentUser ? currentUser.id : null, targetLvl, null, periodoFilter)();

    btn.disabled = false;
    btn.innerHTML = originalHTML;

    if (res.success) {
      if (alertStatus) {
        alertStatus.style.display = 'block';
        alertStatus.style.background = '#ecfdf5';
        alertStatus.style.color = '#065f46';
        alertStatus.style.border = '1px solid #a7f3d0';
        alertStatus.innerHTML = `
          <div style="font-weight:700; margin-bottom:4px;"><i class="fas fa-check-circle"></i> ¡Respaldo guardado y subido a Cloudflare R2 con éxito!</div>
          <div style="font-size:0.82rem;"><strong>Archivo:</strong> ${res.filename} (${res.size})</div>
          <div style="font-size:0.82rem;"><strong>Alumnos incluidos:</strong> ${res.count}</div>
          <div style="font-size:0.82rem;"><strong>Nube:</strong> Cloudflare R2 (10 GB Gratis)</div>
        `;
      }
      loadCloudStorageInfo();
      await loadCloudBackups();
    } else {
      if (alertStatus) {
        alertStatus.style.display = 'block';
        alertStatus.style.background = '#fef2f2';
        alertStatus.style.color = '#dc2626';
        alertStatus.style.border = '1px solid #fecaca';
        alertStatus.innerHTML = `<i class="fas fa-exclamation-triangle"></i> Error: ${res.error}`;
      }
    }
  } catch (e) {
    btn.disabled = false;
    btn.innerHTML = originalHTML;
    if (alertStatus) {
      alertStatus.style.display = 'block';
      alertStatus.style.background = '#fef2f2';
      alertStatus.style.color = '#dc2626';
      alertStatus.style.border = '1px solid #fecaca';
      alertStatus.innerHTML = `<i class="fas fa-exclamation-triangle"></i> Error inesperado: ${e}`;
    }
  }
}

async function loadCloudBackups() {
  const container = $('cloudBackupsContainer');
  if (!container) return;

  container.innerHTML = `
    <div style="padding:24px; text-align:center; color:#94a3b8; font-size:0.88rem;">
      <i class="fas fa-spinner fa-spin"></i> Conectando con Cloudflare R2...
    </div>
  `;

  try {
    const userLvl = currentUser ? currentUser.level : currentLevel;
    const res = await eel.get_cloud_backups(userLvl)();

    if (!res.success) {
      container.innerHTML = `
        <div style="padding:16px; background:#fef2f2; color:#dc2626; border-radius:10px; font-size:0.85rem; text-align:center;">
          <i class="fas fa-exclamation-circle"></i> No se pudo conectar a la nube: ${res.error || 'Error desconocido'}
        </div>
      `;
      return;
    }

    const backups = res.backups || [];
    if (backups.length === 0) {
      container.innerHTML = `
        <div style="padding:28px 16px; text-align:center; color:#64748b; background:#f8fafc; border:1px dashed #cbd5e1; border-radius:12px;">
          <i class="fas fa-cloud-upload-alt" style="font-size:2rem; color:#f38020; margin-bottom:8px; display:block;"></i>
          <strong style="color:#334151; display:block; margin-bottom:4px;">No hay respaldos guardados en Cloudflare R2 todavía</strong>
          <span style="font-size:0.8rem;">Haz clic arriba en "Guardar Alumnos en la Nube" para generar tu primera copia de seguridad.</span>
        </div>
      `;
      return;
    }

    container.innerHTML = backups.map(b => {
      const isMatch = (userLvl === 'bachillerato' && b.nivel.includes('Bachillerato')) ||
                      (userLvl !== 'bachillerato' && (b.nivel.includes('Primaria') || b.nivel.includes('General')));
      const badgeColor = isMatch ? '#f38020' : '#64748b';
      const countDisplay = b.count > 0 ? `<span><i class="fas fa-user-graduate"></i> <strong>${b.count}</strong> alumnos</span>` : '';

      return `
        <div style="background:#ffffff; border:1px solid #e2e8f0; border-radius:12px; padding:12px 16px; display:flex; justify-content:space-between; align-items:center; gap:12px; box-shadow:0 1px 3px rgba(0,0,0,0.05); transition:all 0.2s;">
          <div style="flex:1; min-width:0;">
            <div style="display:flex; align-items:center; gap:8px; margin-bottom:4px; flex-wrap:wrap;">
              <strong style="color:#1e293b; font-size:0.88rem; word-break:break-all;"><i class="fas fa-file-archive" style="color:#f38020; margin-right:4px;"></i>${b.filename}</strong>
              <span style="background:${badgeColor}; color:white; font-size:0.72rem; padding:2px 7px; border-radius:4px; font-weight:600;">${b.nivel}</span>
              <span style="font-size:0.72rem; background:#ecfdf5; color:#065f46; border:1px solid #a7f3d0; padding:1px 6px; border-radius:4px;"><i class="fas fa-cloud"></i> R2</span>
            </div>
            <div style="display:flex; gap:12px; font-size:0.76rem; color:#64748b; flex-wrap:wrap;">
              <span><i class="fas fa-calendar-alt"></i> ${b.fecha}</span>
              <span><i class="fas fa-weight-hanging"></i> ${b.size}</span>
              ${countDisplay}
            </div>
          </div>
          <div style="display:flex; gap:8px; flex-shrink:0; flex-wrap:wrap;">
            <button type="button" onclick="restoreFromCloud('${b.filename}')" style="background:#10b981; color:white; border:none; padding:8px 14px; border-radius:8px; cursor:pointer; font-size:0.82rem; font-weight:600; display:flex; align-items:center; gap:6px; white-space:nowrap; box-shadow:0 2px 5px rgba(16,185,129,0.25); transition:background 0.2s;">
              <i class="fas fa-database"></i> Usar en Base de Datos
            </button>
            ${(currentUser && currentUser.isAdmin) ? `
            <button type="button" onclick="deleteCloudBackup('${b.filename}')" style="background:#ef4444; color:white; border:none; padding:8px 12px; border-radius:8px; cursor:pointer; font-size:0.82rem; font-weight:600; display:flex; align-items:center; gap:5px; white-space:nowrap; box-shadow:0 2px 5px rgba(239,68,68,0.25);" title="Eliminar respaldo de la nube">
              <i class="fas fa-trash-alt"></i>
            </button>` : ''}
          </div>
        </div>
      `;
    }).join('');

  } catch (e) {
    container.innerHTML = `
      <div style="padding:16px; color:#ef4444; font-size:0.85rem; text-align:center;">
        Error cargando respaldos: ${e}
      </div>
    `;
  }
}

async function restoreFromCloud(filename) {
  if (!confirm(`¿Estás seguro de que deseas usar la copia "${filename}" en la base de datos?\n\n` +
               `• Se descargarán y restaurarán los alumnos, familiares y notas del respaldo.\n` +
               `• Si un alumno ya existe (misma cédula), solo se actualizará su información.\n` +
               `• No se crearán duplicados.\n\n` +
               `¿Deseas continuar?`)) {
    return;
  }

  const container = $('cloudBackupsContainer');
  if (container) {
    container.innerHTML = `
      <div style="padding:30px; text-align:center; color:#f38020; font-size:0.95rem; font-weight:600;">
        <i class="fas fa-spinner fa-spin" style="font-size:1.8rem; margin-bottom:10px; display:block;"></i>
        Descargando desde Cloudflare R2 y restaurando datos...
      </div>
    `;
  }

  try {
    const userLvl = currentUser ? currentUser.level : currentLevel;
    const res = await eel.restore_from_cloud(filename, userLvl)();

    if (res.success) {
      const nw = res.count_new || 0;
      const upd = res.count_updated || 0;
      let msg = `\u00a1\u00c9xito!\n\nRestauraci\u00f3n completada desde la nube:\n`;
      if (nw > 0) msg += `\u2022 ${nw} alumnos nuevos agregados\n`;
      if (upd > 0) msg += `\u2022 ${upd} alumnos existentes actualizados\n`;
      if (nw === 0 && upd === 0) msg += `\u2022 ${res.count} alumnos procesados\n`;
      msg += `\nTodos los documentos y notas han sido restaurados.`;
      alert(msg);

      const updated = await eel.get_alumnos(null)();
      students = updated;
      await renderDashboard();
      closeCloudModal();
    } else {
      alert("Error al restaurar la copia de seguridad: " + res.error);
      await loadCloudBackups();
    }
  } catch (e) {
    alert("Error inesperado al restaurar: " + e);
    await loadCloudBackups();
  }
}

// ============ ADMIN CLOUD CENTER ============

// --- Storage info for Cloud Center view ---
async function loadCldctrStorageInfo() {
  const bar = $('cldctrProgressBar');
  const usedTxt = $('cldctrUsedText');
  const pctTxt = $('cldctrPctText');
  const totalTxt = $('cldctrTotalText');
  const detailsEl = $('cldctrDetails');

  if (!bar && !usedTxt) return;

  try {
    const res = await eel.get_cloud_storage_info()();
    if (res && res.success) {
      const rawPct = res.percentage || 0;
      // Mínimo visual: si hay datos, mostrar al menos 3% para que la barra sea visible
      const pct = res.used_bytes > 0 ? Math.max(rawPct, 3) : 0;
      const color = rawPct > 85 ? '#ef4444' : rawPct > 60 ? '#f59e0b' : '#f38020';

      if (bar) {
        bar.style.width = pct + '%';
        bar.style.background = `linear-gradient(90deg,${color},${color}cc)`;
      }
      if (usedTxt) usedTxt.textContent = `Usado: ${res.used_str} de 10 GB`;
      if (pctTxt) { pctTxt.textContent = rawPct.toFixed(2) + '%'; pctTxt.style.color = color; }
      if (totalTxt) totalTxt.textContent = `10 GB (límite gratuito)`;
      if (detailsEl) {
        detailsEl.innerHTML = `
          <span style="background:#ecfdf5; color:#065f46; border:1px solid #a7f3d0; padding:4px 10px; border-radius:6px; font-weight:600;">
            <i class="fas fa-check-circle"></i> Libre: ${res.free_str}
          </span>
          <span style="background:#eff6ff; color:#1d4ed8; border:1px solid #bfdbfe; padding:4px 10px; border-radius:6px; font-weight:600;">
            <i class="fas fa-file-archive"></i> ${res.files_count || 0} respaldo(s)
          </span>
          <span style="background:#fafafa; color:#64748b; border:1px solid #e2e8f0; padding:4px 10px; border-radius:6px;">
            <i class="fas fa-database"></i> ${res.used_str}
          </span>`;
      }
    } else {
      if (usedTxt) usedTxt.textContent = 'Error al obtener datos de almacenamiento';
      if (pctTxt) pctTxt.textContent = '—';
    }
  } catch(e) {
    if (usedTxt) usedTxt.textContent = 'Error de conexión con la nube';
    if (pctTxt) pctTxt.textContent = '—';
  }
}
window.loadCldctrStorageInfo = loadCldctrStorageInfo;



// --- Cargar años/grados disponibles según nivel seleccionado ---
async function updateCloudPeriodSelect() {
  const levelSel = $('adminCloudLevelSelect');
  const periodSel = $('adminCloudPeriodSelect');
  if (!periodSel) return;

  const level = levelSel ? levelSel.value : 'Todos';
  periodSel.innerHTML = '<option value="">Todos los años/grados del nivel</option>';

  try {
    const res = await eel.get_available_periods_for_backup(level)();
    if (res.success && res.periods && res.periods.length > 0) {
      res.periods.forEach(p => {
        const val = typeof p === 'object' ? p.periodo : p;
        const lbl = typeof p === 'object' ? `${p.periodo} (${p.nivel})` : p;
        const opt = document.createElement('option');
        opt.value = val;
        opt.textContent = lbl;
        periodSel.appendChild(opt);
      });
    }
  } catch(e) {
    console.error('Error cargando períodos:', e);
  }
}
window.updateCloudPeriodSelect = updateCloudPeriodSelect;

// --- Guardar desde Centro de Nube (admin) ---
async function saveStudentsFromAdminCloud() {
  const btn = $('btnAdminSaveCloud');
  const levelSel = $('adminCloudLevelSelect');
  const periodSel = $('adminCloudPeriodSelect');
  const level = levelSel ? levelSel.value : 'Todos';
  const periodoFilter = periodSel ? periodSel.value : '';

  const labelTarget = periodoFilter
    ? `${level} — ${periodoFilter}`
    : level;

  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Guardando...';
  }

  try {
    const res = await eel.backup_to_cloud(null, level, null, periodoFilter)();
    if (res.success) {
      alert(`\u00a1\u00c9xito!\n\nRespaldo de "${labelTarget}" guardado en Cloudflare R2.\nArchivo: ${res.filename || ''}\nAlumnos respaldados: ${res.count || 0}`);
      await loadCldctrStorageInfo();
      await loadAdminCloudBackups();
    } else {
      alert('Error al guardar en la nube: ' + (res.error || 'Error desconocido'));
    }
  } catch (e) {
    alert('Error inesperado: ' + e);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<i class="fas fa-cloud-upload-alt"></i> Guardar en la Nube';
    }
  }
}
window.saveStudentsFromAdminCloud = saveStudentsFromAdminCloud;

// --- Recuperar ambos niveles desde Centro de Nube (admin) ---
async function adminRestoreBothLevels() {
  const btn = $('btnAdminRestoreBoth');
  if (!confirm('Se restaurar\u00e1n simult\u00e1neamente los \u00faltimos respaldos de Primaria y Bachillerato desde Cloudflare R2.\n\n\u00bfDeseas continuar?')) return;

  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Restaurando...';
  }

  try {
    const res = await eel.restore_latest_cloud_backup()();
    if (res.success) {
      let detailMsg = '';
      if (res.details && res.details.length) {
        detailMsg = '\n\nArchivos restaurados:\n' + res.details.map(d => {
          const nw = d.count_new || 0;
          const upd = d.count_updated || 0;
          return `\u2022 ${d.nivel}: ${d.filename} (${nw} nuevos, ${upd} actualizados)`;
        }).join('\n');
      }
      const totalNew = res.count_new || 0;
      const totalUpd = res.count_updated || 0;
      alert(`\u00a1Restauraci\u00f3n exitosa!\n\n\u2022 Alumnos nuevos agregados: ${totalNew}\n\u2022 Alumnos existentes actualizados (sin duplicar): ${totalUpd}${detailMsg}`);
      await loadCldctrStorageInfo();
      await loadAdminCloudBackups();
      // Refresh main student list if loaded
      try {
        const updated = await eel.get_alumnos(null)();
        if (updated) { students = updated; renderDashboard(); }
      } catch(_) {}
    } else {
      alert('Error al restaurar: ' + (res.error || 'Error desconocido'));
    }
  } catch (e) {
    alert('Error inesperado al restaurar: ' + e);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<i class="fas fa-cloud-download-alt"></i> Recuperar Ambos Niveles';
    }
  }
}
window.adminRestoreBothLevels = adminRestoreBothLevels;

// --- Cargar historial de respaldos en la vista admin ---
async function loadAdminCloudBackups() {
  const container = $('adminCloudHistoryContainer');
  if (!container) return;

  container.innerHTML = `
    <div style="padding:20px; text-align:center; color:#94a3b8; font-size:0.88rem;">
      <i class="fas fa-spinner fa-spin" style="font-size:1.5rem; display:block; margin-bottom:8px;"></i>
      Cargando historial desde Cloudflare R2...
    </div>`;

  try {
    const res = await eel.get_cloud_backups()();

    if (!res.success) {
      container.innerHTML = `
        <div style="padding:16px; color:#ef4444; background:#fef2f2; border:1px solid #fecaca; border-radius:10px; font-size:0.85rem; display:flex; align-items:center; gap:10px;">
          <i class="fas fa-exclamation-circle"></i>
          No se pudo conectar a Cloudflare R2: ${res.error || 'Error desconocido'}
        </div>`;
      return;
    }

    const backups = res.backups || [];
    if (backups.length === 0) {
      container.innerHTML = `
        <div style="padding:28px 16px; text-align:center; color:#64748b; background:#f8fafc; border:1px dashed #cbd5e1; border-radius:12px;">
          <i class="fas fa-cloud-upload-alt" style="font-size:2rem; color:#f38020; margin-bottom:8px; display:block;"></i>
          <strong style="color:#334155; display:block; margin-bottom:4px;">No hay respaldos en la nube todav\u00eda</strong>
          <span style="font-size:0.8rem;">Usa el bot\u00f3n "Guardar en la Nube" para crear tu primer respaldo.</span>
        </div>`;
      return;
    }

    container.innerHTML = backups.map(b => {
      const nivelColor = b.nivel.includes('Bachillerato') ? '#4f46e5' :
                         b.nivel.includes('Primaria') ? '#059669' : '#f38020';
      const countBadge = b.count > 0
        ? `<span style="font-size:0.72rem; background:#eff6ff; color:#1d4ed8; border:1px solid #bfdbfe; padding:1px 7px; border-radius:4px;"><i class="fas fa-user-graduate"></i> ${b.count} alumnos</span>`
        : '';

      return `
        <div style="background:#ffffff; border:1px solid #e2e8f0; border-radius:12px; padding:14px 18px; display:flex; justify-content:space-between; align-items:center; gap:14px; flex-wrap:wrap; box-shadow:0 1px 3px rgba(0,0,0,0.04);">
          <div style="flex:1; min-width:0;">
            <div style="display:flex; align-items:center; gap:8px; margin-bottom:5px; flex-wrap:wrap;">
              <i class="fas fa-file-archive" style="color:#f38020;"></i>
              <strong style="color:#1e293b; font-size:0.86rem; word-break:break-all;">${b.filename}</strong>
              <span style="background:${nivelColor}; color:white; font-size:0.72rem; padding:2px 7px; border-radius:4px; font-weight:600; white-space:nowrap;">${b.nivel}</span>
              ${countBadge}
            </div>
            <div style="display:flex; gap:14px; font-size:0.76rem; color:#64748b; flex-wrap:wrap;">
              <span><i class="fas fa-calendar-alt"></i> ${b.fecha}</span>
              <span><i class="fas fa-weight-hanging"></i> ${b.size}</span>
              <span style="background:#ecfdf5; color:#065f46; border:1px solid #a7f3d0; padding:1px 6px; border-radius:4px; font-size:0.7rem;"><i class="fas fa-cloud"></i> R2</span>
            </div>
          </div>
          <div style="display:flex; gap:8px; flex-shrink:0; flex-wrap:wrap;">
            <button type="button" onclick="restoreFromCloud('${b.filename}')"
              style="background:#10b981; color:white; border:none; padding:8px 13px; border-radius:8px; cursor:pointer; font-size:0.8rem; font-weight:600; display:flex; align-items:center; gap:5px; white-space:nowrap; box-shadow:0 2px 5px rgba(16,185,129,0.25);">
              <i class="fas fa-database"></i> Usar en BD
            </button>
            <button type="button" onclick="deleteCloudBackup('${b.filename}')"
              style="background:#ef4444; color:white; border:none; padding:8px 13px; border-radius:8px; cursor:pointer; font-size:0.8rem; font-weight:600; display:flex; align-items:center; gap:5px; white-space:nowrap; box-shadow:0 2px 5px rgba(239,68,68,0.25);"
              title="Eliminar este respaldo de Cloudflare R2 para liberar espacio">
              <i class="fas fa-trash-alt"></i> Eliminar
            </button>
          </div>
        </div>`;
    }).join('');

  } catch (e) {
    container.innerHTML = `
      <div style="padding:16px; color:#ef4444; font-size:0.85rem; text-align:center;">
        Error cargando historial: ${e}
      </div>`;
  }
}
window.loadAdminCloudBackups = loadAdminCloudBackups;

// --- Eliminar un respaldo de Cloudflare R2 ---
async function deleteCloudBackup(filename) {
  if (!confirm(
    `\u00bfEliminar definitivamente el respaldo "${filename}" de Cloudflare R2?\n\n` +
    `\u26a0\ufe0f Esta acci\u00f3n es IRREVERSIBLE y liberar\u00e1 espacio en la nube.\n\n` +
    `\u00bfDeseas continuar?`
  )) return;

  try {
    const res = await eel.delete_cloud_backup(filename)();
    if (res.success) {
      await loadCldctrStorageInfo();
      await loadAdminCloudBackups();
      // Also refresh modal list if open
      try { await loadCloudBackups(); } catch(_) {}
      // Show brief success toast
      const toast = document.createElement('div');
      toast.style.cssText = 'position:fixed;bottom:24px;right:24px;background:#1e293b;color:white;padding:12px 20px;border-radius:10px;font-size:0.88rem;font-weight:600;z-index:99999;display:flex;align-items:center;gap:10px;box-shadow:0 8px 24px rgba(0,0,0,0.3);';
      toast.innerHTML = '<i class="fas fa-check-circle" style="color:#10b981;"></i> Respaldo eliminado de la nube exitosamente';
      document.body.appendChild(toast);
      setTimeout(() => toast.remove(), 3500);
    } else {
      alert('Error al eliminar: ' + (res.error || 'Error desconocido'));
    }
  } catch (e) {
    alert('Error inesperado al eliminar: ' + e);
  }
}
window.deleteCloudBackup = deleteCloudBackup;

// --- Wire up admin cloud action buttons on load ---
(function setupAdminCloudButtons() {
  const saveBtn = $('btnAdminSaveCloud');
  if (saveBtn) saveBtn.addEventListener('click', saveStudentsFromAdminCloud);
  const restoreBtn = $('btnAdminRestoreBoth');
  if (restoreBtn) restoreBtn.addEventListener('click', adminRestoreBothLevels);
})();

// ============ INIT ============
showScreen('login');
