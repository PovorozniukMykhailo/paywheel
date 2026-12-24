const DEFAULT_COMPANIES = [
  {
    id: 1,
    name: 'Основная компания',
    budget: 300000,
    employees: [
      { id: 1, name: 'Алексей Смирнов', role: 'Разработчик', color: '#6366f1', salary: 65000, bonus: 12000, paid: true },
      { id: 2, name: 'Мария Иванова', role: 'Дизайнер', color: '#ec4899', salary: 48000, bonus: 7000, paid: false },
      { id: 3, name: 'Дмитрий Орлов', role: 'Менеджер', color: '#10b981', salary: 42000, bonus: 15000, paid: false },
      { id: 4, name: 'Елена Соколова', role: 'Маркетолог', color: '#f59e0b', salary: 38000, bonus: 5000, paid: true },
    ]
  }
];

const QUICK_COLORS = ['#6366f1', '#ec4899', '#10b981', '#f59e0b', '#06b6d4', '#8b5cf6', '#f43f5e'];
const TAX_RATE = 0.195;

// Загрузка компаний из localStorage
let companies = JSON.parse(localStorage.getItem('paywheel_companies')) || DEFAULT_COMPANIES;
let activeCompanyId = Number(localStorage.getItem('paywheel_active_company')) || companies[0].id;
let chartMode = 'employee';
let showNet = false;
let chartInstance = null;

function getActiveCompany() {
  let c = companies.find(item => item.id === activeCompanyId);
  if (!c) {
    c = companies[0];
    activeCompanyId = c.id;
  }
  return c;
}

const formatMoney = (num) => Math.round(num).toLocaleString('ru-RU') + ' ₴';
const getFactor = () => (showNet ? 1 - TAX_RATE : 1);

function saveState() {
  localStorage.setItem('paywheel_companies', JSON.stringify(companies));
  localStorage.setItem('paywheel_active_company', String(activeCompanyId));
}

// 1. ВКЛАДКИ КОМПАНИЙ
function renderCompanyTabs() {
  const desktopContainer = document.getElementById('companyTabsDesktop');
  const mobileContainer = document.getElementById('companyTabsMobile');

  desktopContainer.innerHTML = companies.map(c => {
    const active = c.id === activeCompanyId;
    return `
      <button onclick="switchCompany(${c.id})" class="w-full text-left px-3 py-2 rounded-xl text-xs font-medium transition truncate ${active ? 'bg-indigo-600 text-white' : 'bg-slate-800/50 text-slate-300 hover:bg-slate-800'}">
        ${c.name}
      </button>
    `;
  }).join('');

  mobileContainer.innerHTML = companies.map(c => {
    const active = c.id === activeCompanyId;
    return `
      <button onclick="switchCompany(${c.id})" class="shrink-0 px-3 py-1.5 rounded-xl text-xs font-medium border transition ${active ? 'bg-indigo-600 border-indigo-500 text-white' : 'bg-slate-900 border-slate-800 text-slate-300'}">
        ${c.name}
      </button>
    `;
  }).join('');

  const activeCompany = getActiveCompany();
  document.getElementById('activeCompanyHeading').textContent = activeCompany.name;
  document.getElementById('deleteCompanyBtn').classList.toggle('hidden', companies.length <= 1);
}

window.switchCompany = (id) => {
  activeCompanyId = id;
  saveState();
  renderAll();
};

function addCompany() {
  const name = prompt('Название новой компании или отдела:');
  if (!name || !name.trim()) return;
  const budgetStr = prompt('Месячный бюджет компании (₴):', '200000');
  const budget = Math.max(0, Number(budgetStr) || 200000);
  const newCompany = {
    id: Date.now(),
    name: name.trim(),
    budget,
    employees: []
  };
  companies.push(newCompany);
  activeCompanyId = newCompany.id;
  saveState();
  renderAll();
}

document.getElementById('addCompanyDesktopBtn').addEventListener('click', addCompany);
document.getElementById('addCompanyMobileBtn').addEventListener('click', addCompany);

document.getElementById('deleteCompanyBtn').addEventListener('click', () => {
  if (companies.length <= 1) return;
  const active = getActiveCompany();
  if (confirm(`Удалить компанию «${active.name}» и всех её сотрудников?`)) {
    companies = companies.filter(c => c.id !== active.id);
    activeCompanyId = companies[0].id;
    saveState();
    renderAll();
  }
});

// 2. НАВИГАЦИЯ МЕЖДУ 3 СТРАНИЦАМИ
document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const target = btn.dataset.page;
    document.querySelectorAll('.page-section').forEach(sec => sec.classList.add('hidden'));
    document.getElementById(`page-${target}`).classList.remove('hidden');

    document.querySelectorAll('.nav-btn').forEach(b => {
      const active = b.dataset.page === target;
      b.classList.toggle('text-indigo-400', active);
      b.classList.toggle('text-slate-400', !active);
      if (b.closest('aside')) {
        b.classList.toggle('bg-indigo-500/15', active);
      }
    });

    if (target === 'simulator') updateSimulator();
  });
});

// 3. ПЕРЕКЛЮЧАТЕЛИ НА ДАШБОРДЕ
document.querySelectorAll('.chart-mode-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    chartMode = btn.dataset.mode;
    document.querySelectorAll('.chart-mode-btn').forEach(b => {
      b.classList.toggle('bg-slate-800', b.dataset.mode === chartMode);
      b.classList.toggle('text-white', b.dataset.mode === chartMode);
      b.classList.toggle('text-slate-400', b.dataset.mode !== chartMode);
    });
    renderAll();
  });
});

document.getElementById('netToggle').addEventListener('change', (e) => {
  showNet = e.target.checked;
  renderAll();
});

// 4. ДАННЫЕ ДЛЯ КРУГА
function getGroupedData() {
  const factor = getFactor();
  const employees = getActiveCompany().employees;
  if (chartMode === 'employee') {
    return employees.map(e => ({
      label: e.name,
      sublabel: e.role,
      color: e.color,
      salary: e.salary * factor,
      bonus: e.bonus * factor,
      total: (e.salary + e.bonus) * factor,
      paid: e.paid,
      raw: e
    }));
  } else {
    const map = {};
    employees.forEach(e => {
      if (!map[e.role]) {
        map[e.role] = { label: e.role, sublabel: 'Должность', color: e.color, salary: 0, bonus: 0, total: 0, count: 0 };
      }
      map[e.role].salary += e.salary * factor;
      map[e.role].bonus += e.bonus * factor;
      map[e.role].total += (e.salary + e.bonus) * factor;
      map[e.role].count += 1;
    });
    return Object.values(map);
  }
}

// 5. ОТРИСОВКА ДАШБОРДА
function renderDashboard() {
  const company = getActiveCompany();
  const data = getGroupedData();
  const totalSum = data.reduce((acc, item) => acc + item.total, 0);
  const factor = getFactor();

  const paidSum = company.employees.filter(e => e.paid).reduce((a, e) => a + (e.salary + e.bonus) * factor, 0);
  const pendingSum = totalSum - paidSum;

  document.getElementById('centerAmount').textContent = formatMoney(totalSum);
  const budgetPercent = company.budget > 0 ? Math.round((totalSum / company.budget) * 100) : 0;
  const centerPercentEl = document.getElementById('centerPercent');
  centerPercentEl.textContent = `${budgetPercent}% от бюджета`;
  centerPercentEl.className = `text-xs font-medium mt-1 ${totalSum > company.budget ? 'text-rose-400' : 'text-emerald-400'}`;

  document.getElementById('statPaid').textContent = formatMoney(paidSum);
  document.getElementById('statPending').textContent = formatMoney(pendingSum);
  document.getElementById('sidebarBudget').textContent = formatMoney(company.budget);
  document.getElementById('mobileBudgetText').textContent = formatMoney(company.budget);
  document.getElementById('budgetWarningDesktop').classList.toggle('hidden', totalSum <= company.budget);

  const barsContainer = document.getElementById('breakdownBars');
  if (data.length === 0) {
    barsContainer.innerHTML = `<div class="text-center text-xs text-slate-500 py-2">В этой компании пока нет работников. Нажмите «+» справа снизу, чтобы добавить!</div>`;
  } else {
    barsContainer.innerHTML = data.map(item => {
      const pct = totalSum > 0 ? ((item.total / totalSum) * 100).toFixed(1) : 0;
      return `
        <div class="space-y-1">
          <div class="flex justify-between text-xs">
            <span class="flex items-center gap-2 font-medium text-slate-200">
              <span class="w-2.5 h-2.5 rounded-full" style="background:${item.color}"></span>
              ${item.label}
            </span>
            <span class="text-slate-400">${formatMoney(item.total)} · <strong class="text-white">${pct}%</strong></span>
          </div>
          <div class="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
            <div class="h-full rounded-full transition-all duration-500" style="width:${pct}%; background:${item.color}"></div>
          </div>
        </div>
      `;
    }).join('');
  }

  const ctx = document.getElementById('financeChart').getContext('2d');
  if (chartInstance) chartInstance.destroy();

  const chartData = data.length > 0 ? data : [{ label: 'Пусто', total: 1, color: '#1e293b' }];
  chartInstance = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: chartData.map(d => d.label),
      datasets: [{
        data: chartData.map(d => d.total),
        backgroundColor: chartData.map(d => d.color),
        borderWidth: 3,
        borderColor: '#0f172a',
        hoverOffset: data.length > 0 ? 10 : 0
      }]
    },
    options: {
      cutout: '72%',
      plugins: { legend: { display: false }, tooltip: { enabled: data.length > 0 } },
      onClick: (evt, elements) => {
        if (data.length > 0 && elements.length > 0) {
          showSelectedDetail(data[elements[0].index], totalSum);
        }
      }
    }
  });
}

function showSelectedDetail(item, totalSum) {
  const pct = totalSum > 0 ? ((item.total / totalSum) * 100).toFixed(1) : 0;
  document.getElementById('selectedDetailCard').innerHTML = `
    <div class="flex items-center justify-between mb-4">
      <div class="flex items-center gap-3">
        <div class="w-4 h-4 rounded-full" style="background:${item.color}"></div>
        <div>
          <h4 class="font-bold text-base">${item.label}</h4>
          <p class="text-xs text-slate-400">${item.sublabel}</p>
        </div>
      </div>
      <span class="text-sm font-bold px-2.5 py-1 rounded-lg bg-slate-800">${pct}%</span>
    </div>
    <div class="space-y-2 text-sm">
      <div class="flex justify-between"><span class="text-slate-400">Базовый оклад</span><span>${formatMoney(item.salary)}</span></div>
      <div class="flex justify-between"><span class="text-slate-400">Премии / бонусы</span><span class="text-emerald-400">+${formatMoney(item.bonus)}</span></div>
      <div class="flex justify-between pt-2 border-t border-slate-800 font-bold"><span>Итого к выплате</span><span>${formatMoney(item.total)}</span></div>
    </div>
  `;
}

// 6. СТРАНИЦА КОМАНДЫ
function renderTeam() {
  const query = document.getElementById('searchInput').value.toLowerCase();
  const factor = getFactor();
  const filtered = getActiveCompany().employees.filter(e =>
    e.name.toLowerCase().includes(query) || e.role.toLowerCase().includes(query)
  );

  if (filtered.length === 0) {
    document.getElementById('teamList').innerHTML = `<div class="col-span-full text-center text-sm text-slate-500 py-10">Работников не найдено. Нажмите «+», чтобы добавить первого!</div>`;
    return;
  }

  document.getElementById('teamList').innerHTML = filtered.map(e => `
    <div class="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex items-center justify-between gap-4 relative overflow-hidden">
      <div class="w-1.5 absolute left-0 top-0 bottom-0" style="background:${e.color}"></div>
      <div class="pl-2 min-w-0">
        <div class="flex items-center gap-2">
          <h4 class="font-semibold text-sm truncate">${e.name}</h4>
          <span class="w-2 h-2 rounded-full shrink-0 ${e.paid ? 'bg-emerald-400' : 'bg-amber-400'}"></span>
        </div>
        <p class="text-xs text-slate-400">${e.role}</p>
        <div class="mt-2 text-xs text-slate-300">
          Оклад: ${formatMoney(e.salary * factor)} ${e.bonus > 0 ? `<span class="text-emerald-400 ml-1">+${formatMoney(e.bonus * factor)}</span>` : ''}
        </div>
      </div>
      <div class="flex flex-col items-end gap-2 shrink-0">
        <button onclick="togglePaid(${e.id})" class="text-[11px] font-medium px-2.5 py-1 rounded-lg border transition ${e.paid ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400' : 'bg-amber-500/15 border-amber-500/30 text-amber-400'}">
          ${e.paid ? 'Выплачено' : 'Ожидает'}
        </button>
        <button onclick="openEditModal(${e.id})" class="text-xs text-indigo-400 hover:underline">Изменить</button>
      </div>
    </div>
  `).join('');
}

window.togglePaid = (id) => {
  const emp = getActiveCompany().employees.find(e => e.id === id);
  if (emp) {
    emp.paid = !emp.paid;
    saveState();
    renderAll();
  }
};

document.getElementById('searchInput').addEventListener('input', renderTeam);

// 7. МОДАЛЬНОЕ ОКНО (+)
const modal = document.getElementById('employeeModal');
const form = document.getElementById('employeeForm');

document.getElementById('quickColors').innerHTML = QUICK_COLORS.map(c =>
  `<button type="button" onclick="document.getElementById('empColor').value='${c}'" class="w-6 h-6 rounded-full border border-slate-700" style="background:${c}"></button>`
).join('');

document.getElementById('openAddModalBtn').addEventListener('click', () => {
  const employees = getActiveCompany().employees;
  document.getElementById('modalTitle').textContent = 'Новый работник';
  form.reset();
  document.getElementById('empId').value = '';
  document.getElementById('empColor').value = QUICK_COLORS[employees.length % QUICK_COLORS.length];
  document.getElementById('deleteEmpBtn').classList.add('hidden');
  modal.classList.remove('hidden');
});

window.openEditModal = (id) => {
  const emp = getActiveCompany().employees.find(e => e.id === id);
  if (!emp) return;
  document.getElementById('modalTitle').textContent = 'Редактировать работника';
  document.getElementById('empId').value = emp.id;
  document.getElementById('empName').value = emp.name;
  document.getElementById('empRole').value = emp.role;
  document.getElementById('empColor').value = emp.color;
  document.getElementById('empSalary').value = emp.salary;
  document.getElementById('empBonus').value = emp.bonus;
  document.getElementById('empPaid').checked = emp.paid;
  document.getElementById('deleteEmpBtn').classList.remove('hidden');
  modal.classList.remove('hidden');
};

document.getElementById('closeModalBtn').addEventListener('click', () => modal.classList.add('hidden'));

form.addEventListener('submit', (e) => {
  e.preventDefault();
  const company = getActiveCompany();
  const id = document.getElementById('empId').value;
  const payload = {
    id: id ? Number(id) : Date.now(),
    name: document.getElementById('empName').value.trim(),
    role: document.getElementById('empRole').value.trim(),
    color: document.getElementById('empColor').value,
    salary: Number(document.getElementById('empSalary').value) || 0,
    bonus: Number(document.getElementById('empBonus').value) || 0,
    paid: document.getElementById('empPaid').checked
  };

  if (id) {
    company.employees = company.employees.map(emp => emp.id === Number(id) ? payload : emp);
  } else {
    company.employees.push(payload);
  }
  saveState();
  modal.classList.add('hidden');
  renderAll();
});

document.getElementById('deleteEmpBtn').addEventListener('click', () => {
  const company = getActiveCompany();
  const id = Number(document.getElementById('empId').value);
  company.employees = company.employees.filter(e => e.id !== id);
  saveState();
  modal.classList.add('hidden');
  renderAll();
});

// Изменение бюджета
function editBudget() {
  const company = getActiveCompany();
  const val = prompt(`Введите месячный бюджет для «${company.name}» (₴):`, company.budget);
  if (val !== null && !isNaN(Number(val)) && Number(val) > 0) {
    company.budget = Number(val);
    saveState();
    renderAll();
  }
}
document.getElementById('editBudgetDesktop').addEventListener('click', editBudget);
document.getElementById('editBudgetMobile').addEventListener('click', editBudget);

// 8. СИМУЛЯТОР И ОТЧЕТ
function updateSimulator() {
  const employees = getActiveCompany().employees;
  const salPct = Number(document.getElementById('simSalary').value);
  const bonPct = Number(document.getElementById('simBonus').value);
  document.getElementById('simSalaryVal').textContent = (salPct > 0 ? '+' : '') + salPct + '%';
  document.getElementById('simBonusVal').textContent = (bonPct > 0 ? '+' : '') + bonPct + '%';

  const baseTotal = employees.reduce((a, e) => a + e.salary + e.bonus, 0);
  const simTotal = employees.reduce((a, e) => a + e.salary * (1 + salPct / 100) + e.bonus * (1 + bonPct / 100), 0);
  const diff = simTotal - baseTotal;

  document.getElementById('simTotal').textContent = formatMoney(simTotal);
  const diffEl = document.getElementById('simDiff');
  if (diff === 0) {
    diffEl.textContent = 'Без изменений относительно текущего плана';
    diffEl.className = 'text-xs text-slate-400 text-right';
  } else {
    diffEl.textContent = `${diff > 0 ? 'Рост' : 'Экономия'} на ${formatMoney(Math.abs(diff))}`;
    diffEl.className = `text-xs text-right font-medium ${diff > 0 ? 'text-rose-400' : 'text-emerald-400'}`;
  }
}

document.getElementById('simSalary').addEventListener('input', updateSimulator);
document.getElementById('simBonus').addEventListener('input', updateSimulator);

document.getElementById('copyReportBtn').addEventListener('click', () => {
  const company = getActiveCompany();
  const lines = company.employees.map(e => `• ${e.name} (${e.role}): ${formatMoney(e.salary + e.bonus)} [${e.paid ? 'Выплачено' : 'Ожидает'}]`);
  const total = company.employees.reduce((a, e) => a + e.salary + e.bonus, 0);
  const report = `Ведомость PayWheel — ${company.name}\n-------------------\n${lines.join('\n')}\n-------------------\nИтого: ${formatMoney(total)}`;
  const preview = document.getElementById('reportPreview');
  preview.textContent = report;
  preview.classList.remove('hidden');
  navigator.clipboard.writeText(report);
  alert('Отчет скопирован в буфер обмена!');
});

document.getElementById('resetDataBtn').addEventListener('click', () => {
  if (confirm('Вернуть тестовые данные?')) {
    companies = DEFAULT_COMPANIES;
    activeCompanyId = companies[0].id;
    saveState();
    renderAll();
  }
});

// Общий рендер
function renderAll() {
  renderCompanyTabs();
  renderDashboard();
  renderTeam();
  updateSimulator();
  lucide.createIcons();
}

renderAll();