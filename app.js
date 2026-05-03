/* ============================================
   智能排班助手 — Core Application Logic v3
   可配置排班规则版本
   ============================================ */

// ===== STATE =====
const state = {
  currentYear: new Date().getFullYear(),
  currentMonth: new Date().getMonth(),
  activeTab: 'drink',
  activeNightSubTab: 'male',
  staff: [],
  lastMonthUsed: { drink: [], night_male: [], night_female: [], taste: [] },
  lastQueuePos: { drink: 0, night_male: 0, night_female: 0, taste: 0 }, // tracks sequential position for next month continuity
  schedules: { drink: null, night: null, taste: null },
  history: [],
  confirmed: [],
  viewingHistoryId: null,
  historySubTab: 'drink',
  lockDayMode: false,
  showCycles: false,
  customTabs: [], // [{id:'custom_xxx', name:'中午值班', icon:'☀'}]
  nextMonthSchedules: {},
  showNextMonth: false,
  hiddenTabs: [], // default tabs that have been deleted/hidden
  futureMonthSchedules: {}, // {tab: [{year, month, schedule}, ...]} up to 4 months
  // Configurable rules per tab
  tabOrder: [], // ordered list of tab IDs for drag reorder
  subTabData: {}, // parentTab -> { subTabs: [{id, name}], activeSubTab: 'main' }
  rules: {
    drink: {
      filterPositions: [],    // empty = no filter (include all)
      excludePositions: ['传菜生', '前台'],
      filterGenders: [],      // empty = all genders
      filterGroups: [],       // empty = all groups
      excludeGroups: ['VIP组', '茶会组'],
      dailyCount: 1,          // 1-5
      pattern: 'sequential',  // 'sequential' or 'random'
      repeatRule: 'no-repeat', // 'repeat' or 'no-repeat'
      startGroup: '',          // sequential: first group to start (empty = default order)
      startStaff: '',          // sequential: first staff member to start (empty = first in group)
      groupOrder: [],          // draggable group ordering for sequential scheduling
      skipFirstCycleStaff: [], // staff names to skip in first cycle
      columnNames: [],         // custom names for each daily slot
      shiftTypeCount: 1,       // 1-5, number of shift types
      shiftTypeNames: [],      // names for each shift type
      shiftTypes: [],          // array of independent rule sets per type
      colorMode: 'group',      // 'group','gender','position','name' or any extra field key
      randomExcludeNextCycle: [], // staff names to exclude from next random cycle for cross-month continuity
    },
    night: {
      filterPositions: [],
      excludePositions: [],
      filterGenders: [],
      filterGroups: [],
      excludeGroups: [],
      dailyCount: 2,
      pattern: 'random',
      repeatRule: 'no-repeat',
      startGroup: '',
      startStaff: '',
      groupOrder: [],
      skipFirstCycleStaff: [],
      columnNames: [],
      shiftTypeCount: 1,
      shiftTypeNames: [],
      shiftTypes: [],
      colorMode: 'group',
      randomExcludeNextCycle: [],
    },
    taste: {
      filterPositions: [],
      excludePositions: [],
      filterGenders: [],
      filterGroups: [],
      excludeGroups: [],
      dailyCount: 2,
      pattern: 'random',
      repeatRule: 'no-repeat',
      startGroup: '',
      startStaff: '',
      groupOrder: [],
      skipFirstCycleStaff: [],
      columnNames: [],
      shiftTypeCount: 1,
      shiftTypeNames: [],
      shiftTypes: [],
      colorMode: 'group',
      randomExcludeNextCycle: [],
    }
  }
};

// ===== INIT =====
document.addEventListener('DOMContentLoaded', () => {
  loadState();
  updateMonthDisplay();
  renderAllGrids();
  renderHistory();
  renderAllRulePanels();
  updateAllRuleSummaries();
  initTabDragDrop();
  renderTabArrows();
  initSubTabBars();
});

// ===== PERSISTENCE =====
function saveState() {
  try {
    localStorage.setItem('scheduler_v3', JSON.stringify({
      staff: state.staff,
      lastMonthUsed: state.lastMonthUsed,
      lastQueuePos: state.lastQueuePos,
      schedules: state.schedules,
      currentYear: state.currentYear,
      currentMonth: state.currentMonth,
      confirmed: state.confirmed,
      rules: state.rules,
      customTabs: state.customTabs,
      nextMonthSchedules: state.nextMonthSchedules,
      hiddenTabs: state.hiddenTabs,
      futureMonthSchedules: state.futureMonthSchedules,
      tabOrder: state.tabOrder,
      subTabData: state.subTabData,
    }));
  } catch(e) {}
}

function loadState() {
  try {
    const raw = localStorage.getItem('scheduler_v3');
    if (raw) {
      const s = JSON.parse(raw);
      if (s.staff) state.staff = s.staff.map(st => ({
        ...st,
        restDays: Array.isArray(st.restDays) ? st.restDays : [],
        employmentType: st.employmentType || '',
        title: st.title || '',
        hireDate: st.hireDate || '',
      }));
      if (s.lastMonthUsed) state.lastMonthUsed = s.lastMonthUsed;
      if (s.lastQueuePos) state.lastQueuePos = { ...state.lastQueuePos, ...s.lastQueuePos };
      if (s.schedules) state.schedules = s.schedules;
      if (s.currentYear) state.currentYear = s.currentYear;
      if (s.currentMonth !== undefined) state.currentMonth = s.currentMonth;
      if (s.confirmed) state.confirmed = s.confirmed;
      if (s.rules) {
        // Merge saved rules with defaults
        for (const tab of ['drink', 'night', 'taste']) {
          if (s.rules[tab]) {
            state.rules[tab] = { ...state.rules[tab], ...s.rules[tab] };
            // Ensure new properties exist
            if (state.rules[tab].shiftTypeCount === undefined) state.rules[tab].shiftTypeCount = 1;
            if (!state.rules[tab].shiftTypeNames) state.rules[tab].shiftTypeNames = [];
            if (!state.rules[tab].shiftTypes) state.rules[tab].shiftTypes = [];
            if (!state.rules[tab].colorMode) state.rules[tab].colorMode = 'group';
            if (!state.rules[tab].randomExcludeNextCycle) state.rules[tab].randomExcludeNextCycle = [];
          }
        }
        // Also restore custom tab rules
        for (const key of Object.keys(s.rules)) {
          if (key.startsWith('custom_')) {
            state.rules[key] = s.rules[key];
            if (state.rules[key].shiftTypeCount === undefined) state.rules[key].shiftTypeCount = 1;
            if (!state.rules[key].shiftTypeNames) state.rules[key].shiftTypeNames = [];
            if (!state.rules[key].shiftTypes) state.rules[key].shiftTypes = [];
            if (!state.rules[key].colorMode) state.rules[key].colorMode = 'group';
            if (!state.rules[key].randomExcludeNextCycle) state.rules[key].randomExcludeNextCycle = [];
          }
        }
      }
      if (s.customTabs) state.customTabs = s.customTabs;
      if (s.nextMonthSchedules) state.nextMonthSchedules = s.nextMonthSchedules;
      if (s.hiddenTabs) state.hiddenTabs = s.hiddenTabs;
      if (s.futureMonthSchedules) state.futureMonthSchedules = s.futureMonthSchedules;
      if (s.tabOrder) state.tabOrder = s.tabOrder;
      if (s.subTabData) state.subTabData = s.subTabData;
    }
  } catch(e) {}
  updateStaffBar();
  if (state.customTabs.length) rebuildCustomTabsUI();
  // Apply hidden tabs
  applyHiddenTabs();
}

function applyHiddenTabs() {
  const hidden = state.hiddenTabs || [];
  for (const t of hidden) {
    const tabBtn = document.querySelector(`.tab[data-tab="${t}"]`);
    if (tabBtn) tabBtn.style.display = 'none';
  }
  // If current active tab is hidden, switch to first visible
  if (hidden.includes(state.activeTab)) {
    const first = getFirstVisibleTab();
    if (first) switchTab(first);
  }
}

// ===== MONTH NAVIGATION =====
function changeMonth(delta) {
  state.currentMonth += delta;
  if (state.currentMonth > 11) { state.currentMonth = 0; state.currentYear++; }
  if (state.currentMonth < 0) { state.currentMonth = 11; state.currentYear--; }
  const newSchedules = { drink: null, night: null, taste: null };
  for (const ct of state.customTabs) newSchedules[ct.id] = null;
  state.schedules = newSchedules;
  state.nextMonthSchedules = {};
  state.futureMonthSchedules = {};
  state.showNextMonth = false;
  state.history = [];
  document.getElementById('btnUndo').disabled = true;
  updateMonthDisplay();
  renderAllGrids();
  saveState();
}

function updateMonthDisplay() {
  const mn = ['1月','2月','3月','4月','5月','6月','7月','8月','9月','10月','11月','12月'];
  document.getElementById('currentMonth').textContent = `${state.currentYear}年 ${mn[state.currentMonth]}`;
}

// ===== TAB SWITCHING =====
function switchTab(tab) {
  state.activeTab = tab;
  state.showCycles = false;
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tab));
  document.querySelectorAll('.panel').forEach(p => p.classList.toggle('active', p.id === `panel-${tab}`));
  updateCycleButton();
  const isScheduleTab = (tab !== 'staff' && tab !== 'history' && tab !== 'dashboard');
  const actionBar = document.querySelector('.action-bar');
  if (actionBar) actionBar.style.display = isScheduleTab ? '' : 'none';
  const monthSelector = document.querySelector('.month-selector');
  if (monthSelector) monthSelector.style.display = isScheduleTab ? '' : 'none';
  const btnShareImage = document.getElementById('btnShareImage');
  if (btnShareImage) btnShareImage.style.display = isScheduleTab ? '' : 'none';
  // Show/hide delete tab button for schedule tabs
  const btnDeleteTab = document.getElementById('btnDeleteTab');
  if (btnDeleteTab) {
    const isDeletable = isScheduleTab && (tab === 'drink' || tab === 'night' || tab === 'taste' || tab.startsWith('custom_'));
    btnDeleteTab.style.display = isDeletable ? '' : 'none';
  }
  if (tab === 'history') {
    state.viewingHistoryId = null;
    renderHistory();
  }
  if (tab === 'staff') {
    renderStaffManagement();
  }
  if (tab === 'dashboard') {
    renderDashboard();
  }
}

function updateCycleButton() {
  const btn = document.getElementById('btnShowCycle');
  if (!btn) return;
  const tab = state.activeTab;
  const isScheduleTab = (tab !== 'staff' && tab !== 'history' && tab !== 'dashboard');
  const hasNoRepeat = isScheduleTab && state.rules[tab] && state.rules[tab].repeatRule === 'no-repeat';
  btn.style.display = hasNoRepeat ? '' : 'none';
  btn.classList.toggle('active', state.showCycles);
  btn.textContent = state.showCycles ? '隐藏循环标记' : '显示循环标记';
}

// Night sub-tab switching
function switchNightSubTab(tab) {
  state.activeNightSubTab = tab;
  document.querySelectorAll('.night-sub-tab').forEach(t => t.classList.toggle('active', t.dataset.nighttab === tab));
  document.getElementById('grid-night-male').style.display = tab === 'male' ? 'block' : 'none';
  document.getElementById('grid-night-female').style.display = tab === 'female' ? 'block' : 'none';
}

function toggleShowCycles() {
  state.showCycles = !state.showCycles;
  updateCycleButton();
  renderAllGrids();
}

// ===== RULE PANEL TOGGLE & RENDERING =====
function toggleRulePanel(tab) {
  const panel = document.getElementById(`rule-panel-${tab}`);
  if (panel.style.display === 'none') {
    panel.style.display = 'block';
    renderRulePanel(tab);
  } else {
    panel.style.display = 'none';
  }
}

function renderAllRulePanels() {
  const tabs = ['drink', 'night', 'taste', ...state.customTabs.map(ct => ct.id)];
  tabs.forEach(tab => {
    const panel = document.getElementById(`rule-panel-${tab}`);
    if (panel && panel.style.display !== 'none') renderRulePanel(tab);
  });
}

function renderRulePanel(tab) {
  const panel = document.getElementById(`rule-panel-${tab}`);
  if (!panel) return;
  const rules = state.rules[tab];

  // Get available options from staff
  const allPositions = [...new Set(state.staff.map(s => s.position).filter(Boolean))].sort();
  const allGroups = [...new Set(state.staff.map(s => s.group).filter(Boolean))].sort();
  const allGenders = [...new Set(state.staff.map(s => s.gender).filter(Boolean))].sort();

  // Build checkbox lists
  function buildCheckboxList(id, options, selected, type) {
    let html = `<div class="checkbox-list" id="${id}">`;
    for (const opt of options) {
      const checked = selected.includes(opt) ? 'checked' : '';
      html += `<label class="checkbox-item"><input type="checkbox" value="${opt}" ${checked} onchange="onRuleCheckboxChange('${tab}','${type}')"><span>${opt}</span></label>`;
    }
    if (!options.length) html += '<span class="no-options">暂无可选项（请先导入人员）</span>';
    html += '</div>';
    return html;
  }

  let html = `<div class="rule-panel-inner">
    <div class="rule-section">
      <div class="rule-section-title">人员筛选条件（包含）</div>
      <div class="rule-row">
        <div class="rule-col">
          <label class="rule-label">按工作岗位筛选（留空=全部）</label>
          ${buildCheckboxList(`rule-pos-${tab}`, allPositions, rules.filterPositions, 'filterPositions')}
        </div>
        <div class="rule-col">
          <label class="rule-label">按性别筛选（留空=全部）</label>
          ${buildCheckboxList(`rule-gender-${tab}`, allGenders, rules.filterGenders, 'filterGenders')}
        </div>
        <div class="rule-col">
          <label class="rule-label">按组别筛选（留空=全部）</label>
          ${buildCheckboxList(`rule-group-${tab}`, allGroups, rules.filterGroups, 'filterGroups')}
        </div>
      </div>
    </div>
    <div class="rule-section">
      <div class="rule-section-title">排除条件</div>
      <div class="rule-row">
        <div class="rule-col">
          <label class="rule-label">排除岗位</label>
          ${buildCheckboxList(`rule-expos-${tab}`, allPositions, rules.excludePositions, 'excludePositions')}
        </div>
        <div class="rule-col">
          <label class="rule-label">排除组别</label>
          ${buildCheckboxList(`rule-exgroup-${tab}`, allGroups, rules.excludeGroups, 'excludeGroups')}
        </div>
      </div>
    </div>
    <div class="rule-section">
      <div class="rule-section-title">姓名色块颜色规则</div>
      <div class="rule-row">
        <div class="rule-col">
          <label class="rule-label">色块依据字段</label>
          <select class="form-input" style="max-width:220px;" onchange="setColorMode('${tab}', this.value)">
            <option value="group" ${(rules.colorMode||'group')==='group'?'selected':''}>组别</option>
            <option value="gender" ${rules.colorMode==='gender'?'selected':''}>性别</option>
            <option value="position" ${rules.colorMode==='position'?'selected':''}>岗位</option>
            <option value="name" ${rules.colorMode==='name'?'selected':''}>姓名（每人独立颜色）</option>
            ${(function() {
              const stdKeys = ['name','position','group','gender','restDays','employmentType','title','hireDate','_idx'];
              const extraKeys = [...new Set(state.staff.flatMap(s => Object.keys(s).filter(k => !stdKeys.includes(k) && s[k])))];
              return extraKeys.map(k => '<option value="'+k+'" '+(rules.colorMode===k?'selected':'')+'>'+k+'</option>').join('');
            })()}
          </select>
          <div class="param-hint">选择以哪个字段区分姓名左侧的颜色色块</div>
          <div class="color-mode-preview" id="colorModePreview-${tab}" style="margin-top:10px;display:flex;flex-wrap:wrap;gap:6px;">
            ${(function() {
              const vals = getColorModeValues(tab);
              return vals.map((v, idx) => {
                const c = COLOR_PALETTE[idx % COLOR_PALETTE.length];
                return '<span style="display:inline-flex;align-items:center;gap:4px;padding:3px 10px;background:var(--bg-surface);border:1px solid var(--border);border-radius:6px;font-size:0.78rem;color:var(--text-secondary);border-left:4px solid '+c+';">'+v+'</span>';
              }).join('');
            })()}
          </div>
        </div>
      </div>
    </div>
    <div class="rule-section">
      <div class="rule-section-title">排班参数</div>
      <div class="rule-row rule-row-params">
        <div class="rule-param">
          <label class="rule-label">每日排班人数</label>
          <div class="param-input-group">
            <button class="param-btn" onclick="adjustDailyCount('${tab}', -1)">-</button>
            <span class="param-value" id="dailyCount-${tab}">${rules.dailyCount}</span>
            <button class="param-btn" onclick="adjustDailyCount('${tab}', 1)">+</button>
          </div>
        </div>
        <div class="rule-param">
          <label class="rule-label">排班班次类型数量</label>
          <div class="param-input-group">
            <button class="param-btn" onclick="adjustShiftTypeCount('${tab}', -1)">-</button>
            <span class="param-value" id="shiftTypeCount-${tab}">${rules.shiftTypeCount || 1}</span>
            <button class="param-btn" onclick="adjustShiftTypeCount('${tab}', 1)">+</button>
          </div>
        </div>
        <div class="rule-param">
          <label class="rule-label">排班规律</label>
          <div class="param-toggle-group">
            <button class="param-toggle ${rules.pattern === 'sequential' ? 'active' : ''}" onclick="setPattern('${tab}','sequential')">顺序排班</button>
            <button class="param-toggle ${rules.pattern === 'random' ? 'active' : ''}" onclick="setPattern('${tab}','random')">随机排班</button>
          </div>
          <div class="param-hint">${rules.pattern === 'sequential' ? '按组别和自然顺序排列' : '随机打乱顺序排列'}</div>
        </div>
        <div class="rule-param">
          <label class="rule-label">重复规则</label>
          <div class="param-toggle-group">
            <button class="param-toggle ${rules.repeatRule === 'no-repeat' ? 'active' : ''}" onclick="setRepeatRule('${tab}','no-repeat')">不重复</button>
            <button class="param-toggle ${rules.repeatRule === 'repeat' ? 'active' : ''}" onclick="setRepeatRule('${tab}','repeat')">可重复</button>
          </div>
          <div class="param-hint">${rules.repeatRule === 'no-repeat' ? '所有人轮完一轮才能重复' : '允许同一人多次出现'}</div>
        </div>
      </div>
    </div>
    ${(rules.shiftTypeCount || 1) > 1 ? renderShiftTypeConfig(tab, rules, allPositions, allGroups, allGenders) : ''}
    ${rules.dailyCount > 1 ? `
    <div class="rule-section">
      <div class="rule-section-title">值班人员列名称（可选）</div>
      <div class="rule-row" id="columnNames-${tab}">
        ${(function() { let inputs = ''; for (let ci = 0; ci < rules.dailyCount; ci++) { const val = (rules.columnNames && rules.columnNames[ci]) || ''; inputs += '<div class="rule-col" style="min-width:120px;max-width:200px;"><input type="text" class="form-input" placeholder="值班人员' + (ci+1) + '" value="' + val + '" onchange="onColumnNameChange(\'' + tab + '\',' + ci + ',this.value)"></div>'; } return inputs; })()}
      </div>
    </div>
    ` : ''}
    ${rules.pattern === 'sequential' ? `
    <div class="rule-section">
      <div class="rule-section-title">组别排班顺序（拖拽排序）</div>
      <div class="group-order-list" id="groupOrderList-${tab}">
        ${(function() {
          const eligibleGroups = [...new Set(getEligibleByRules(tab).map(s => s.group))].filter(Boolean);
          const ordered = (rules.groupOrder || []).filter(g => eligibleGroups.includes(g));
          const remaining = eligibleGroups.filter(g => !ordered.includes(g));
          const allOrdered = [...ordered, ...remaining];
          return allOrdered.map((g, i) => '<div class="group-order-item" draggable="true" data-group="' + g + '" data-tab="' + tab + '" data-index="' + i + '"><span class="group-order-handle">⠿</span><span class="group-order-name">' + g + '</span><span class="group-order-pos">#' + (i+1) + '</span></div>').join('');
        })()}
      </div>
      <div class="param-hint">拖拽调整组别排班顺序，排在前面的组优先排班</div>
      <div class="rule-row rule-row-params" style="margin-top:12px;">
        <div class="rule-param">
          <label class="rule-label">起始员工（留空=组内第一位）</label>
          <select class="form-input" style="max-width:200px;" onchange="setStartStaff('${tab}', this.value)">
            <option value="">组内第一位</option>
            ${getEligibleByRules(tab).filter(s => {
              const firstGroup = (rules.groupOrder && rules.groupOrder.length > 0) ? rules.groupOrder[0] : (rules.startGroup || '');
              return !firstGroup || s.group === firstGroup;
            }).map(s => `<option value="${s.name}" ${rules.startStaff === s.name ? 'selected' : ''}>${s.name}${s.group ? ' ('+s.group+')' : ''}</option>`).join('')}
          </select>
          <div class="param-hint">排班将从此员工开始排列</div>
        </div>
      </div>
    </div>
    <div class="rule-section">
      <div class="rule-section-title">第一次循环无需排班员工</div>
      <div class="param-hint" style="margin-bottom:8px;">勾选的员工在第一轮循环中将被跳过，从第二轮开始正常参与排班</div>
      <div class="skip-first-cycle-list" id="skipFirstCycleList-${tab}">
        ${(function() {
          const eligibleGroups = [...new Set(getEligibleByRules(tab).map(s => s.group))].filter(Boolean);
          const ordered = (rules.groupOrder || []).filter(g => eligibleGroups.includes(g));
          const remaining = eligibleGroups.filter(g => !ordered.includes(g));
          const allOrdered = [...ordered, ...remaining];
          const firstGroup = allOrdered[0] || '';
          const firstGroupStaff = getEligibleByRules(tab).filter(s => s.group === firstGroup);
          const skipList = rules.skipFirstCycleStaff || [];
          return firstGroupStaff.map(s => '<label class="skip-staff-checkbox"><input type="checkbox" ' + (skipList.includes(s.name) ? 'checked' : '') + ' onchange="toggleSkipFirstCycleStaff(\'' + tab + '\',\'' + s.name + '\',this.checked)"><span>' + s.name + '</span></label>').join('');
        })()}
      </div>
    </div>
    ` : ''}
    ${rules.pattern === 'random' && rules.repeatRule === 'no-repeat' ? `
    <div class="rule-section">
      <div class="rule-section-title">跨月排班 — 排除已排人员</div>
      <div class="param-hint" style="margin-bottom:8px;">当总人数少于当月天数时，部分人员会跨入下月继续排班。勾选下方人员可将其标记为"本轮已排"，生成下月排班时这些人将不会出现在下一轮的随机池中，避免连续重复。</div>
      <div class="random-exclude-info" id="randomExcludeInfo-${tab}" style="margin-bottom:10px;">
        ${(function() {
          const eligible = getEligibleByRules(tab);
          const total = eligible.length;
          const days = getDaysInMonth(state.currentYear, state.currentMonth);
          const dc = rules.dailyCount || 1;
          const slotsPerMonth = days * dc;
          if (total === 0) return '<span class="no-options">暂无符合条件的人员</span>';
          const fullCycles = Math.floor(slotsPerMonth / total);
          const remainder = slotsPerMonth % total;
          let info = '当前符合条件 <strong>' + total + '</strong> 人，本月 <strong>' + days + '</strong> 天';
          if (dc > 1) info += ' x ' + dc + ' 人/天 = <strong>' + slotsPerMonth + '</strong> 个排班位';
          if (remainder > 0) {
            info += '，可完成 <strong>' + fullCycles + '</strong> 轮完整循环，剩余 <strong>' + remainder + '</strong> 个位会进入下一轮';
          } else {
            info += '，刚好完成 <strong>' + fullCycles + '</strong> 轮循环，无跨月余量';
          }
          return '<span style="font-size:0.78rem;color:var(--text-secondary);">' + info + '</span>';
        })()}
      </div>
      <div class="skip-first-cycle-list" id="randomExcludeList-${tab}">
        ${(function() {
          const eligible = getEligibleByRules(tab);
          const excludeList = rules.randomExcludeNextCycle || [];
          if (!eligible.length) return '<span class="no-options">暂无可选项</span>';
          // Sort: excluded first, then alphabetical
          const sorted = [...eligible].sort((a, b) => {
            const aEx = excludeList.includes(a.name) ? 0 : 1;
            const bEx = excludeList.includes(b.name) ? 0 : 1;
            if (aEx !== bEx) return aEx - bEx;
            return a.name.localeCompare(b.name);
          });
          return sorted.map(s => {
            const checked = excludeList.includes(s.name) ? 'checked' : '';
            const groupTag = s.group ? ' <span style="font-size:0.7rem;color:var(--text-muted);">(' + s.group + ')</span>' : '';
            return '<label class="skip-staff-checkbox"><input type="checkbox" ' + checked + ' onchange="toggleRandomExclude(\'' + tab + '\',\'' + s.name + '\',this.checked)"><span>' + s.name + groupTag + '</span></label>';
          }).join('');
        })()}
      </div>
      <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;">
        <button class="btn-sm" onclick="autoFillRandomExclude('${tab}')">自动识别已排人员</button>
        <button class="btn-sm" onclick="showImportHistoryExclude('${tab}')" style="border-color:var(--purple);color:var(--purple);">从历史记录导入</button>
        <button class="btn-sm" onclick="clearRandomExclude('${tab}')">全部取消</button>
      </div>
      <div class="param-hint" style="margin-top:6px;">「自动识别」分析当前排班表 ·「从历史记录导入」可选择任意已锁定月份的排班数据来自动识别跨月人员</div>
    </div>
    ` : ''}
    <div class="rule-section">
      <div class="rule-section-title">跨月数据导入</div>
      <div class="param-hint" style="margin-bottom:10px;">从已锁定的历史排班中导入数据，自动识别上月最后一轮已排人员，生成本月排班时避免连续重复排班。</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
        <button class="btn-sm" onclick="showImportHistoryExclude('${tab}')" style="border-color:var(--purple);color:var(--purple);padding:6px 14px;font-size:0.8rem;">
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" style="vertical-align:-2px;margin-right:4px;"><path d="M8 1a7 7 0 110 14A7 7 0 018 1zM8 4v4l3 2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
          从历史记录导入
        </button>
        ${(function() {
          const exc = (rules.randomExcludeNextCycle || []).filter(n => getEligibleByRules(tab).some(e => e.name === n));
          if (exc.length > 0) {
            return '<span style="font-size:0.78rem;color:var(--accent);">已导入 <strong>' + exc.length + '</strong> 名跨月人员</span>';
          }
          return '<span style="font-size:0.78rem;color:var(--text-muted);">尚未导入跨月数据</span>';
        })()}
      </div>
      ${(function() {
        const exc = (rules.randomExcludeNextCycle || []).filter(n => getEligibleByRules(tab).some(e => e.name === n));
        if (exc.length > 0) {
          return '<div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:10px;">' +
            exc.map(n => '<span style="display:inline-block;padding:3px 10px;background:rgba(167,139,250,0.1);border:1px solid rgba(167,139,250,0.25);border-radius:6px;font-size:0.75rem;color:var(--purple);">' + n + '</span>').join('') +
            '</div><div style="margin-top:8px;"><button class="btn-sm" onclick="clearRandomExclude(\'' + tab + '\')" style="border-color:var(--danger);color:var(--danger);">清除导入数据</button></div>';
        }
        return '';
      })()}
    </div>
    <div class="rule-actions">
      <button class="btn-action btn-confirm" onclick="saveRulesAndClose('${tab}')">保存规则</button>
    </div>
  </div>`;

  panel.innerHTML = html;
  // Initialize drag-and-drop for group order if sequential
  if (rules.pattern === 'sequential') {
    initGroupOrderDragDrop(tab);
  }
}

function setStartGroup(tab, value) {
  state.rules[tab].startGroup = value;
  // Reset startStaff when group changes
  state.rules[tab].startStaff = '';
  renderRulePanel(tab);
  saveState();
}

function setColorMode(tab, value) {
  if (!state.rules[tab]) return;
  state.rules[tab].colorMode = value;
  saveState();
  renderRulePanel(tab);
  renderAllGrids();
}

function toggleRandomExclude(tab, staffName, checked) {
  if (!state.rules[tab]) return;
  if (!state.rules[tab].randomExcludeNextCycle) state.rules[tab].randomExcludeNextCycle = [];
  if (checked) {
    if (!state.rules[tab].randomExcludeNextCycle.includes(staffName)) {
      state.rules[tab].randomExcludeNextCycle.push(staffName);
    }
  } else {
    state.rules[tab].randomExcludeNextCycle = state.rules[tab].randomExcludeNextCycle.filter(n => n !== staffName);
  }
  saveState();
}

function clearRandomExclude(tab) {
  if (!state.rules[tab]) return;
  state.rules[tab].randomExcludeNextCycle = [];
  saveState();
  renderRulePanel(tab);
}

function autoFillRandomExclude(tab) {
  const s = state.schedules[tab];
  if (!s || !s.length) { showToast('当前没有排班数据，请先生成排班', 'error'); return; }
  const eligible = getEligibleByRules(tab);
  if (!eligible.length) return;

  // Collect all assigned names from the current month schedule
  const allNames = [];
  for (const item of s) {
    if (item.assignments) {
      for (const a of item.assignments) {
        if (a && a.name) allNames.push(a.name);
      }
    }
    if (item.typeAssignments) {
      for (const ta of item.typeAssignments) {
        if (ta.assignments) {
          for (const a of ta.assignments) {
            if (a && a.name) allNames.push(a.name);
          }
        }
      }
    }
    // Night format
    if (item.male) {
      const arr = Array.isArray(item.male) ? item.male : [item.male];
      for (const m of arr) { if (m && m.name) allNames.push(m.name); }
    }
    if (item.female) {
      const arr = Array.isArray(item.female) ? item.female : [item.female];
      for (const f of arr) { if (f && f.name) allNames.push(f.name); }
    }
  }

  // Use the actual unique names in the schedule as the cycle pool size
  // This accounts for rest days, rule changes, and actual participation
  const uniqueNamesInSchedule = [...new Set(allNames)];
  const poolSize = uniqueNamesInSchedule.length;
  if (!poolSize) { showToast('排班数据中无有效人员', 'error'); return; }

  const remainder = allNames.length % poolSize;

  if (remainder === 0) {
    // Perfect cycle, no overflow — next month starts fresh
    state.rules[tab].randomExcludeNextCycle = [];
    showToast('本月排班刚好完成完整循环，无需排除人员', 'info');
  } else {
    // The last `remainder` assignments are the incomplete cycle
    const lastCycleNames = allNames.slice(allNames.length - remainder);
    const uniqueLastCycle = [...new Set(lastCycleNames)];
    state.rules[tab].randomExcludeNextCycle = uniqueLastCycle;
    showToast(`已自动识别 ${uniqueLastCycle.length} 名本轮已排人员`, 'success');
  }
  saveState();
  renderRulePanel(tab);
}

// ===== IMPORT FROM HISTORY RECORD =====
function showImportHistoryExclude(tab) {
  if (!state.confirmed.length) {
    showToast('暂无历史记录，请先确认锁定排班后再使用此功能', 'error');
    return;
  }

  const monthNames = ['1月','2月','3月','4月','5月','6月','7月','8月','9月','10月','11月','12月'];
  const tabNames = { drink: '饮料机清洗', taste: '试吃排班', night: '晚间值班' };

  // Build list of history records that have data for the current tab (or any tab)
  let listHtml = '<div style="max-height:360px;overflow-y:auto;display:flex;flex-direction:column;gap:6px;margin-bottom:16px;">';

  // Group by month, newest first
  const grouped = {};
  for (const rec of state.confirmed) {
    const mk = rec.year + '-' + rec.month;
    if (!grouped[mk]) grouped[mk] = [];
    grouped[mk].push(rec);
  }

  const sortedKeys = Object.keys(grouped).sort().reverse();

  for (const mk of sortedKeys) {
    const records = grouped[mk];
    for (const rec of records) {
      // Check which tabs have schedule data in this record
      const availableTabs = [];
      if (rec.schedules) {
        for (const [tId, sData] of Object.entries(rec.schedules)) {
          if (sData && ((Array.isArray(sData) && sData.length > 0) || sData)) {
            const ct = state.customTabs ? state.customTabs.find(c => c.id === tId) : null;
            const tName = tabNames[tId] || (ct ? ct.name : tId);
            availableTabs.push({ id: tId, name: tName });
          }
        }
      }
      if (!availableTabs.length) continue;

      const monthLabel = rec.year + '年' + monthNames[rec.month];
      const vLabel = rec.version > 1 ? ' v' + rec.version : '';
      const dateLabel = rec.date ? new Date(rec.date).toLocaleDateString() : '';

      for (const at of availableTabs) {
        const isCurrentTab = at.id === tab;
        const highlight = isCurrentTab ? 'border-color:var(--accent);background:var(--accent-glow);' : '';
        const badge = isCurrentTab ? '<span style="font-size:0.68rem;padding:1px 6px;background:var(--accent);color:#0F1117;border-radius:8px;font-weight:600;">当前类型</span>' : '';
        listHtml += '<div class="history-import-item" style="display:flex;align-items:center;justify-content:space-between;padding:10px 14px;background:var(--bg-surface);border:1px solid var(--border);border-radius:var(--radius-sm);cursor:pointer;transition:var(--transition);' + highlight + '" '
          + 'onclick="importHistoryExclude(\'' + tab + '\',\'' + rec.id + '\',\'' + at.id + '\')" '
          + 'onmouseenter="this.style.borderColor=\'var(--accent)\';this.style.background=\'var(--accent-glow)\'" '
          + 'onmouseleave="this.style.borderColor=\'' + (isCurrentTab ? 'var(--accent)' : 'var(--border)') + '\';this.style.background=\'' + (isCurrentTab ? 'var(--accent-glow)' : 'var(--bg-surface)') + '\'">';
        listHtml += '<div style="display:flex;align-items:center;gap:8px;">';
        listHtml += '<span style="font-weight:600;color:var(--text-primary);font-size:0.88rem;">' + monthLabel + vLabel + '</span>';
        listHtml += '<span style="font-size:0.75rem;padding:2px 8px;border-radius:10px;border:1px solid var(--border-light);color:var(--text-secondary);">' + at.name + '</span>';
        listHtml += badge;
        listHtml += '</div>';
        listHtml += '<span style="font-size:0.72rem;color:var(--text-muted);">' + dateLabel + '</span>';
        listHtml += '</div>';
      }
    }
  }

  listHtml += '</div>';

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.id = 'historyImportModal';
  overlay.innerHTML = `
    <div class="modal-box" style="max-width:540px;">
      <div class="modal-title">从历史记录导入跨月数据</div>
      <div class="modal-text" style="margin-bottom:12px;">选择一条已锁定的排班记录，系统将分析该月最后一轮的已排人员，并自动勾选到排除列表中。</div>
      ${listHtml}
      <div class="modal-actions">
        <button class="btn-action" onclick="document.getElementById('historyImportModal').remove()">取消</button>
      </div>
    </div>
  `;
  overlay.addEventListener('click', function(e) {
    if (e.target === overlay) overlay.remove();
  });
  document.body.appendChild(overlay);
}

window.showImportHistoryExclude = showImportHistoryExclude;

function importHistoryExclude(currentTab, recordId, sourceTab) {
  const rec = state.confirmed.find(r => r.id === recordId);
  if (!rec || !rec.schedules || !rec.schedules[sourceTab]) {
    showToast('未找到对应的排班数据', 'error');
    return;
  }

  const schedule = rec.schedules[sourceTab];
  const currentEligible = getEligibleByRules(currentTab);
  if (!currentEligible.length) {
    showToast('当前排班无符合条件的人员', 'error');
    return;
  }

  // Collect all assigned names from the source schedule (in order)
  const allNames = [];
  if (Array.isArray(schedule)) {
    for (const item of schedule) {
      if (item.assignments) {
        for (const a of item.assignments) {
          if (a && a.name) allNames.push(a.name);
        }
      }
      if (item.typeAssignments) {
        for (const ta of item.typeAssignments) {
          if (ta.assignments) {
            for (const a of ta.assignments) {
              if (a && a.name) allNames.push(a.name);
            }
          }
        }
      }
      if (item.male) {
        const arr = Array.isArray(item.male) ? item.male : [item.male];
        for (const m of arr) { if (m && m.name) allNames.push(m.name); }
      }
      if (item.female) {
        const arr = Array.isArray(item.female) ? item.female : [item.female];
        for (const f of arr) { if (f && f.name) allNames.push(f.name); }
      }
    }
  }

  if (!allNames.length) {
    showToast('历史记录中无排班数据', 'error');
    return;
  }

  // Use the unique names from the HISTORICAL schedule as the cycle pool size
  // This reflects the actual pool used when that schedule was generated,
  // not the current month's eligible count (which may differ)
  const historicalUniqueNames = [...new Set(allNames)];
  const historicalPoolSize = historicalUniqueNames.length;

  // Calculate remainder using the historical pool size
  const remainder = allNames.length % historicalPoolSize;

  // Current eligible names (for filtering the result to only relevant people)
  const currentEligibleNames = new Set(currentEligible.map(e => e.name));

  if (remainder === 0) {
    state.rules[currentTab].randomExcludeNextCycle = [];
    showToast('该历史排班刚好完成完整循环，无需排除人员', 'info');
  } else {
    // The last `remainder` assignments are the incomplete cycle
    const lastCycleNames = allNames.slice(allNames.length - remainder);
    const uniqueLastCycle = [...new Set(lastCycleNames)];
    // Only include people who exist in current eligible pool
    const filtered = uniqueLastCycle.filter(n => currentEligibleNames.has(n));
    state.rules[currentTab].randomExcludeNextCycle = filtered;
    const monthNames = ['1月','2月','3月','4月','5月','6月','7月','8月','9月','10月','11月','12月'];
    const detail = filtered.length !== uniqueLastCycle.length
      ? `（历史记录中 ${uniqueLastCycle.length} 人，其中 ${filtered.length} 人在当前人员池中）`
      : '';
    showToast(`已从 ${rec.year}年${monthNames[rec.month]} 导入 ${filtered.length} 名跨月已排人员${detail}`, 'success');
  }

  // Close modal
  const modal = document.getElementById('historyImportModal');
  if (modal) modal.remove();

  saveState();
  renderRulePanel(currentTab);
}

window.importHistoryExclude = importHistoryExclude;

function setStartStaff(tab, value) {
  state.rules[tab].startStaff = value;
  saveState();
}

function toggleSkipFirstCycleStaff(tab, staffName, checked) {
  if (!state.rules[tab].skipFirstCycleStaff) state.rules[tab].skipFirstCycleStaff = [];
  if (checked) {
    if (!state.rules[tab].skipFirstCycleStaff.includes(staffName)) {
      state.rules[tab].skipFirstCycleStaff.push(staffName);
    }
  } else {
    state.rules[tab].skipFirstCycleStaff = state.rules[tab].skipFirstCycleStaff.filter(n => n !== staffName);
  }
  saveState();
}

function initGroupOrderDragDrop(tab) {
  const container = document.getElementById('groupOrderList-' + tab);
  if (!container) return;
  let draggedItem = null;

  container.querySelectorAll('.group-order-item').forEach(item => {
    item.addEventListener('dragstart', (e) => {
      draggedItem = item;
      item.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
    });
    item.addEventListener('dragend', () => {
      item.classList.remove('dragging');
      draggedItem = null;
      container.querySelectorAll('.group-order-item').forEach(el => el.classList.remove('drag-over-group'));
    });
    item.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      if (item !== draggedItem) {
        item.classList.add('drag-over-group');
      }
    });
    item.addEventListener('dragleave', () => {
      item.classList.remove('drag-over-group');
    });
    item.addEventListener('drop', (e) => {
      e.preventDefault();
      item.classList.remove('drag-over-group');
      if (draggedItem && draggedItem !== item) {
        const items = [...container.querySelectorAll('.group-order-item')];
        const fromIdx = items.indexOf(draggedItem);
        const toIdx = items.indexOf(item);
        if (fromIdx < toIdx) {
          item.after(draggedItem);
        } else {
          item.before(draggedItem);
        }
        // Update state
        const newOrder = [...container.querySelectorAll('.group-order-item')].map(el => el.dataset.group);
        state.rules[tab].groupOrder = newOrder;
        // Update position numbers
        container.querySelectorAll('.group-order-item').forEach((el, i) => {
          el.querySelector('.group-order-pos').textContent = '#' + (i + 1);
          el.dataset.index = i;
        });
        // Refresh skip first cycle section since first group may have changed
        renderRulePanel(tab);
        saveState();
      }
    });
  });
}

function onColumnNameChange(tab, idx, value) {
  if (!state.rules[tab].columnNames) state.rules[tab].columnNames = [];
  state.rules[tab].columnNames[idx] = value.trim();
  saveState();
}

function getColumnName(tab, idx) {
  const rules = state.rules[tab];
  if (!rules) return `值班人员${rules && rules.dailyCount > 1 ? (idx+1) : ''}`;
  const dailyCount = rules.dailyCount || 1;
  if (rules.columnNames && rules.columnNames[idx]) return rules.columnNames[idx];
  return `值班人员${dailyCount > 1 ? (idx+1) : ''}`;
}

function onRuleCheckboxChange(tab, type) {
  const panel = document.getElementById(`rule-panel-${tab}`);
  let id;
  switch(type) {
    case 'filterPositions': id = `rule-pos-${tab}`; break;
    case 'filterGenders': id = `rule-gender-${tab}`; break;
    case 'filterGroups': id = `rule-group-${tab}`; break;
    case 'excludePositions': id = `rule-expos-${tab}`; break;
    case 'excludeGroups': id = `rule-exgroup-${tab}`; break;
  }
  const checkboxes = document.querySelectorAll(`#${id} input[type="checkbox"]`);
  const selected = [];
  checkboxes.forEach(cb => { if (cb.checked) selected.push(cb.value); });
  state.rules[tab][type] = selected;
}

function adjustDailyCount(tab, delta) {
  let count = state.rules[tab].dailyCount + delta;
  if (count < 1) count = 1;
  if (count > 5) count = 5;
  state.rules[tab].dailyCount = count;
  document.getElementById(`dailyCount-${tab}`).textContent = count;
  saveState();
}

function adjustShiftTypeCount(tab, delta) {
  const rules = state.rules[tab];
  let count = (rules.shiftTypeCount || 1) + delta;
  if (count < 1) count = 1;
  if (count > 5) count = 5;
  rules.shiftTypeCount = count;
  // Initialize shiftTypeNames and shiftTypes arrays
  if (!rules.shiftTypeNames) rules.shiftTypeNames = [];
  if (!rules.shiftTypes) rules.shiftTypes = [];
  // Ensure arrays match the count
  while (rules.shiftTypeNames.length < count) {
    rules.shiftTypeNames.push('类型' + (rules.shiftTypeNames.length + 1));
  }
  while (rules.shiftTypes.length < count) {
    rules.shiftTypes.push({
      filterPositions: [], excludePositions: [], filterGenders: [],
      filterGroups: [], excludeGroups: [], dailyCount: 1,
      pattern: rules.pattern || 'sequential', repeatRule: rules.repeatRule || 'no-repeat',
      exclusiveWith: []
    });
  }
  // Trim if reduced
  rules.shiftTypeNames.length = count;
  rules.shiftTypes.length = count;
  document.getElementById(`shiftTypeCount-${tab}`).textContent = count;
  renderRulePanel(tab);
  saveState();
}

function renderShiftTypeConfig(tab, rules, allPositions, allGroups, allGenders) {
  const count = rules.shiftTypeCount || 1;
  if (count <= 1) return '';

  let html = '<div class="rule-section"><div class="rule-section-title">班次类型名称设置</div><div class="rule-row">';
  for (let i = 0; i < count; i++) {
    const name = (rules.shiftTypeNames && rules.shiftTypeNames[i]) || ('类型' + (i + 1));
    html += `<div class="rule-col" style="min-width:120px;max-width:200px;">
      <label class="rule-label">班次类型${i + 1}名称</label>
      <input type="text" class="form-input" value="${name}" onchange="onShiftTypeNameChange('${tab}',${i},this.value)">
    </div>`;
  }
  html += '</div></div>';

  // Render independent rule config for each type
  for (let i = 0; i < count; i++) {
    const st = (rules.shiftTypes && rules.shiftTypes[i]) || {};
    const typeName = (rules.shiftTypeNames && rules.shiftTypeNames[i]) || ('类型' + (i + 1));
    html += renderShiftTypeRuleSection(tab, i, typeName, st, allPositions, allGroups, allGenders, count);
  }

  return html;
}

function renderShiftTypeRuleSection(tab, typeIdx, typeName, st, allPositions, allGroups, allGenders, totalTypes) {
  function buildTypeCheckboxList(id, options, selected, field) {
    let h = '<div class="checkbox-list" id="' + id + '">';
    for (const opt of options) {
      const checked = (selected || []).includes(opt) ? 'checked' : '';
      h += '<label class="checkbox-item"><input type="checkbox" value="' + opt + '" ' + checked + ' onchange="onShiftTypeRuleCheckbox(\'' + tab + '\',' + typeIdx + ',\'' + field + '\')"><span>' + opt + '</span></label>';
    }
    if (!options.length) h += '<span class="no-options">暂无可选项</span>';
    h += '</div>';
    return h;
  }

  let html = `<div class="rule-section shift-type-section" style="border-left:3px solid var(--accent);padding-left:12px;margin-left:4px;">
    <div class="rule-section-title" style="color:var(--accent);">${typeName} — 独立规则配置</div>
    <div class="rule-row">
      <div class="rule-col">
        <label class="rule-label">按工作岗位筛选（留空=全部）</label>
        ${buildTypeCheckboxList('st-pos-' + tab + '-' + typeIdx, allPositions, st.filterPositions, 'filterPositions')}
      </div>
      <div class="rule-col">
        <label class="rule-label">按性别筛选（留空=全部）</label>
        ${buildTypeCheckboxList('st-gender-' + tab + '-' + typeIdx, allGenders, st.filterGenders, 'filterGenders')}
      </div>
      <div class="rule-col">
        <label class="rule-label">按组别筛选（留空=全部）</label>
        ${buildTypeCheckboxList('st-group-' + tab + '-' + typeIdx, allGroups, st.filterGroups, 'filterGroups')}
      </div>
    </div>
    <div class="rule-row">
      <div class="rule-col">
        <label class="rule-label">排除岗位</label>
        ${buildTypeCheckboxList('st-expos-' + tab + '-' + typeIdx, allPositions, st.excludePositions, 'excludePositions')}
      </div>
      <div class="rule-col">
        <label class="rule-label">排除组别</label>
        ${buildTypeCheckboxList('st-exgroup-' + tab + '-' + typeIdx, allGroups, st.excludeGroups, 'excludeGroups')}
      </div>
    </div>
    <div class="rule-row rule-row-params">
      <div class="rule-param">
        <label class="rule-label">每日排班人数</label>
        <div class="param-input-group">
          <button class="param-btn" onclick="adjustShiftTypeDailyCount('${tab}',${typeIdx},-1)">-</button>
          <span class="param-value" id="stDailyCount-${tab}-${typeIdx}">${st.dailyCount || 1}</span>
          <button class="param-btn" onclick="adjustShiftTypeDailyCount('${tab}',${typeIdx},1)">+</button>
        </div>
      </div>
      <div class="rule-param">
        <label class="rule-label">排班规律</label>
        <div class="param-toggle-group">
          <button class="param-toggle ${(st.pattern || 'sequential') === 'sequential' ? 'active' : ''}" onclick="setShiftTypePattern('${tab}',${typeIdx},'sequential')">顺序排班</button>
          <button class="param-toggle ${(st.pattern || 'sequential') === 'random' ? 'active' : ''}" onclick="setShiftTypePattern('${tab}',${typeIdx},'random')">随机排班</button>
        </div>
      </div>
      <div class="rule-param">
        <label class="rule-label">重复规则</label>
        <div class="param-toggle-group">
          <button class="param-toggle ${(st.repeatRule || 'no-repeat') === 'no-repeat' ? 'active' : ''}" onclick="setShiftTypeRepeatRule('${tab}',${typeIdx},'no-repeat')">不重复</button>
          <button class="param-toggle ${(st.repeatRule || 'no-repeat') === 'repeat' ? 'active' : ''}" onclick="setShiftTypeRepeatRule('${tab}',${typeIdx},'repeat')">可重复</button>
        </div>
      </div>
    </div>`;

  // Mutual exclusion checkboxes
  if (totalTypes > 1) {
    html += '<div class="rule-row" style="margin-top:8px;"><div class="rule-col"><label class="rule-label">互斥设置（与其他类型互斥）</label><div class="checkbox-list">';
    for (let j = 0; j < totalTypes; j++) {
      if (j === typeIdx) continue;
      const otherName = (state.rules[tab].shiftTypeNames && state.rules[tab].shiftTypeNames[j]) || ('类型' + (j + 1));
      const checked = (st.exclusiveWith || []).includes(j) ? 'checked' : '';
      html += `<label class="checkbox-item"><input type="checkbox" value="${j}" ${checked} onchange="onShiftTypeExclusiveChange('${tab}',${typeIdx})"><span>与「${otherName}」互斥</span></label>`;
    }
    html += '</div><div class="param-hint">互斥：同一天内，此类型排班的人员不会出现在互斥类型中</div></div></div>';
  }

  html += '</div>';
  return html;
}

function onShiftTypeNameChange(tab, idx, value) {
  if (!state.rules[tab].shiftTypeNames) state.rules[tab].shiftTypeNames = [];
  state.rules[tab].shiftTypeNames[idx] = value.trim() || ('类型' + (idx + 1));
  saveState();
}

function onShiftTypeRuleCheckbox(tab, typeIdx, field) {
  const rules = state.rules[tab];
  if (!rules.shiftTypes || !rules.shiftTypes[typeIdx]) return;
  const idMap = {
    filterPositions: 'st-pos-' + tab + '-' + typeIdx,
    filterGenders: 'st-gender-' + tab + '-' + typeIdx,
    filterGroups: 'st-group-' + tab + '-' + typeIdx,
    excludePositions: 'st-expos-' + tab + '-' + typeIdx,
    excludeGroups: 'st-exgroup-' + tab + '-' + typeIdx,
  };
  const checkboxes = document.querySelectorAll('#' + idMap[field] + ' input[type="checkbox"]');
  const selected = [];
  checkboxes.forEach(cb => { if (cb.checked) selected.push(cb.value); });
  rules.shiftTypes[typeIdx][field] = selected;
  saveState();
}

function adjustShiftTypeDailyCount(tab, typeIdx, delta) {
  const st = state.rules[tab].shiftTypes[typeIdx];
  if (!st) return;
  let count = (st.dailyCount || 1) + delta;
  if (count < 1) count = 1;
  if (count > 5) count = 5;
  st.dailyCount = count;
  const el = document.getElementById('stDailyCount-' + tab + '-' + typeIdx);
  if (el) el.textContent = count;
  saveState();
}

function setShiftTypePattern(tab, typeIdx, pattern) {
  const st = state.rules[tab].shiftTypes[typeIdx];
  if (st) st.pattern = pattern;
  renderRulePanel(tab);
  saveState();
}

function setShiftTypeRepeatRule(tab, typeIdx, rule) {
  const st = state.rules[tab].shiftTypes[typeIdx];
  if (st) st.repeatRule = rule;
  renderRulePanel(tab);
  saveState();
}

function onShiftTypeExclusiveChange(tab, typeIdx) {
  const rules = state.rules[tab];
  if (!rules.shiftTypes || !rules.shiftTypes[typeIdx]) return;
  const checkboxes = document.querySelectorAll('.shift-type-section:nth-of-type(' + (typeIdx + 1) + ') input[type="checkbox"][value]');
  // Better selector: find by ID pattern
  const section = document.getElementById('rule-panel-' + tab);
  if (!section) return;
  const allSections = section.querySelectorAll('.shift-type-section');
  if (!allSections[typeIdx]) return;
  const exclusiveCbs = allSections[typeIdx].querySelectorAll('.checkbox-list:last-child input[type="checkbox"]');
  const selected = [];
  exclusiveCbs.forEach(cb => { if (cb.checked) selected.push(parseInt(cb.value)); });
  rules.shiftTypes[typeIdx].exclusiveWith = selected;
  saveState();
}

function setPattern(tab, pattern) {
  state.rules[tab].pattern = pattern;
  renderRulePanel(tab);
  saveState();
}

function setRepeatRule(tab, rule) {
  state.rules[tab].repeatRule = rule;
  renderRulePanel(tab);
  saveState();
}

function saveRulesAndClose(tab) {
  saveState();
  document.getElementById(`rule-panel-${tab}`).style.display = 'none';
  updateRuleSummary(tab);
  showToast('排班规则已保存', 'success');
}

function updateAllRuleSummaries() {
  const tabs = ['drink', 'night', 'taste', ...state.customTabs.map(ct => ct.id)];
  tabs.forEach(tab => updateRuleSummary(tab));
}

function updateRuleSummary(tab) {
  const el = document.getElementById(`rule-summary-${tab}`);
  if (!el) return;
  const r = state.rules[tab];
  const parts = [];

  if (r.excludeGroups.length) parts.push(`排除${r.excludeGroups.join('、')}组`);
  if (r.excludePositions.length) parts.push(`排除${r.excludePositions.join('、')}`);
  if (r.filterGroups.length) parts.push(`仅含${r.filterGroups.join('、')}组`);
  if (r.filterPositions.length) parts.push(`仅含${r.filterPositions.join('、')}岗`);
  if (r.filterGenders.length) parts.push(`仅${r.filterGenders.join('、')}`);

  parts.push(`每日${r.dailyCount}人`);
  parts.push(r.pattern === 'sequential' ? '顺序排班' : '随机排班');
  parts.push(r.repeatRule === 'no-repeat' ? '不重复' : '可重复');
  if (r.pattern === 'sequential' && r.groupOrder && r.groupOrder.length > 0) parts.push(`组序:${r.groupOrder.join('→')}`);
  else if (r.pattern === 'sequential' && r.startGroup) parts.push(`起始组:${r.startGroup}`);
  if (r.pattern === 'sequential' && r.startStaff) parts.push(`起始人:${r.startStaff}`);
  if (r.pattern === 'sequential' && r.skipFirstCycleStaff && r.skipFirstCycleStaff.length > 0) parts.push(`首轮跳过${r.skipFirstCycleStaff.length}人`);
  if ((r.shiftTypeCount || 1) > 1) parts.push(`${r.shiftTypeCount}个班次类型`);
  parts.push('公休日不排班');

  el.textContent = parts.join(' · ');
}

// ===== FILE UPLOAD & PARSE =====
function handleFileUpload(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function(e) {
    try {
      const data = new Uint8Array(e.target.result);
      const wb = XLSX.read(data, { type: 'array' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const json = XLSX.utils.sheet_to_json(sheet, { defval: '' });
      parseStaffData(json);
    } catch(err) {
      showToast('文件解析失败，请检查格式', 'error');
    }
  };
  reader.readAsArrayBuffer(file);
  event.target.value = '';
}

function parseStaffData(rows) {
  const newStaffList = [];
  const fm = {
    name: ['姓名','名字','name'],
    position: ['工作岗位','岗位','position','job'],
    group: ['组别','分组','小组','group','team'],
    restDays: ['公休日','休息日','公休','rest','restdays','rest_days','day_off','休假日','公休天'],
    gender: ['性别','gender','sex'],
    employmentType: ['用工性质','用工类型','用工方式','employment_type','employmenttype','employment'],
    title: ['职位','职称','title','rank','job_title'],
    hireDate: ['入职日期','入职时间','入职','hire_date','hiredate','start_date','join_date'],
  };
  function ff(row, keys) {
    for (const k of keys) for (const rk of Object.keys(row)) if (rk.trim().toLowerCase()===k.toLowerCase()) return row[rk];
    return '';
  }
  // Detect any extra columns not in the standard mapping
  const standardKeys = new Set();
  Object.values(fm).forEach(arr => arr.forEach(k => standardKeys.add(k.toLowerCase())));

  let extraFields = new Set();
  if (rows.length > 0) {
    for (const rk of Object.keys(rows[0])) {
      const rkLower = rk.trim().toLowerCase();
      let isStandard = false;
      for (const keys of Object.values(fm)) {
        if (keys.some(k => k.toLowerCase() === rkLower)) { isStandard = true; break; }
      }
      if (!isStandard && rk.trim()) extraFields.add(rk.trim());
    }
  }

  for (const row of rows) {
    const name = String(ff(row,fm.name)).trim();
    if (!name) continue;
    const staffObj = {
      name,
      position: String(ff(row,fm.position)).trim(),
      group: String(ff(row,fm.group)).trim(),
      restDays: parseRestDays(String(ff(row,fm.restDays)).trim()),
      gender: normalizeGender(String(ff(row,fm.gender)).trim()),
      employmentType: String(ff(row,fm.employmentType)).trim(),
      title: String(ff(row,fm.title)).trim(),
      hireDate: String(ff(row,fm.hireDate)).trim(),
    };
    // Store extra fields
    for (const ef of extraFields) {
      staffObj[ef] = String(row[ef] || '').trim();
    }
    newStaffList.push(staffObj);
  }
  if (!newStaffList.length) { showToast('未找到有效人员数据','error'); return; }

  // Smart merge: match by name
  const existingMap = {};
  state.staff.forEach((s, idx) => { existingMap[s.name] = idx; });

  let addedCount = 0, updatedCount = 0, unchangedCount = 0;

  for (const newS of newStaffList) {
    if (existingMap.hasOwnProperty(newS.name)) {
      // Existing staff - check for changes
      const idx = existingMap[newS.name];
      const old = state.staff[idx];
      let changed = false;
      for (const key of Object.keys(newS)) {
        if (key === 'restDays') {
          if (JSON.stringify(old.restDays) !== JSON.stringify(newS.restDays)) { changed = true; break; }
        } else if ((old[key] || '') !== (newS[key] || '')) {
          changed = true; break;
        }
      }
      if (changed) {
        state.staff[idx] = { ...old, ...newS };
        updatedCount++;
      } else {
        unchangedCount++;
      }
      delete existingMap[newS.name]; // Mark as processed
    } else {
      // New staff
      state.staff.push(newS);
      addedCount++;
    }
  }

  // Staff not in import remain unchanged (existingMap still has them but we don't remove)

  state.schedules = { drink: null, night: null, taste: null };
  for (const ct of state.customTabs) state.schedules[ct.id] = null;
  state.history = [];
  updateStaffBar();
  renderAllGrids();
  renderAllRulePanels();
  updateAllRuleSummaries();
  saveState();

  const parts = [];
  if (addedCount) parts.push(`新增 ${addedCount} 人`);
  if (updatedCount) parts.push(`更新 ${updatedCount} 人`);
  if (unchangedCount) parts.push(`${unchangedCount} 人无变化`);
  const keptCount = Object.keys(existingMap).length;
  if (keptCount) parts.push(`保留 ${keptCount} 人`);
  showToast(`导入完成：${parts.join('，')}（共 ${state.staff.length} 人）`, 'success');
}

function parseRestDays(raw) {
  if (!raw) return [];
  const days = [];
  const weekMap = {'日':0,'天':0,'七':0,'0':0,'7':0,'一':1,'1':1,'二':2,'2':2,'三':3,'3':3,'四':4,'4':4,'五':5,'5':5,'六':6,'6':6};
  const cleaned = raw.replace(/星期|周/g, '');
  const parts = cleaned.split(/[,，、\s;；]+/).filter(Boolean);
  for (const p of parts) {
    const trimmed = p.trim();
    if (weekMap.hasOwnProperty(trimmed)) {
      days.push(weekMap[trimmed]);
    }
  }
  return [...new Set(days)];
}

function normalizeGender(g) {
  if (/^(男|male|m)$/i.test(g.trim())) return '男';
  if (/^(女|female|f)$/i.test(g.trim())) return '女';
  return g || '未知';
}

function updateStaffBar() {
  const bar = document.getElementById('staffBar');
  if (!state.staff.length) {
    bar.innerHTML = `<div class="staff-bar-empty"><svg width="20" height="20" viewBox="0 0 20 20" fill="none"><circle cx="10" cy="7" r="3" stroke="currentColor" stroke-width="1.5"/><path d="M3 17c0-3.3 2.7-6 7-6s7 2.7 7 6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>请先导入人员数据 — 点击右上角「导入人员」按钮上传 CSV/Excel 文件</div>`;
    return;
  }
  const males = state.staff.filter(s=>s.gender==='男').length;
  const females = state.staff.filter(s=>s.gender==='女').length;
  const groups = [...new Set(state.staff.map(s=>s.group).filter(Boolean))];
  bar.innerHTML = `<div class="staff-bar-stats">
    <div class="stat-item"><span class="stat-dot total"></span>总人数 <span class="stat-value">${state.staff.length}</span></div>
    <div class="stat-item"><span class="stat-dot male"></span>男 <span class="stat-value">${males}</span></div>
    <div class="stat-item"><span class="stat-dot female"></span>女 <span class="stat-value">${females}</span></div>
    <div class="stat-item"><span class="stat-dot groups"></span>组别 <span class="stat-value">${groups.join(' / ')||'无'}</span></div>
    <button class="btn-staff-mgmt" onclick="switchTab('staff')">管理人员</button>
  </div>`;
}

function downloadTemplate() {
  const h = ['姓名','性别','用工性质','职位','工作岗位','组别','公休日(星期)','入职日期'];
  const d = [
    ['张三','男','全职','主管','服务员','A组','一,三,五','2024-03-15'],
    ['李四','女','全职','领班','服务员','B组','二,四,六','2024-06-01'],
    ['王五','男','兼职','员工','领班','VIP组','日,三','2025-01-10'],
    ['赵六','女','全职','员工','服务员','茶会组','一,五','2023-11-20'],
  ];
  const ws = XLSX.utils.aoa_to_sheet([h,...d]);
  ws['!cols']=[{wch:10},{wch:6},{wch:10},{wch:10},{wch:12},{wch:10},{wch:18},{wch:14}];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb,ws,'人员信息');
  XLSX.writeFile(wb,'排班人员模板.xlsx');
  showToast('模板已下载','info');
}

// ===== HELPERS =====
function getDaysInMonth(y,m) { return new Date(y,m+1,0).getDate(); }
function getDayOfWeek(y,m,d) { return new Date(y,m,d).getDay(); }
const weekNames = ['日','一','二','三','四','五','六'];
function isRestDay(s, d, year, month) {
  if (!Array.isArray(s.restDays) || !s.restDays.length) return false;
  const y = year !== undefined ? year : state.currentYear;
  const m = month !== undefined ? month : state.currentMonth;
  const dow = getDayOfWeek(y, m, d);
  return s.restDays.includes(dow);
}
function shuffle(a) { const b=[...a]; for(let i=b.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[b[i],b[j]]=[b[j],b[i]];} return b; }
function monthKey(y,m) { return `${y}-${String(m+1).padStart(2,'0')}`; }

// ===== GET ELIGIBLE STAFF BY RULES =====
function getEligibleByRules(tab, staffPool) {
  const rules = state.rules[tab];
  const pool = staffPool || state.staff;
  return pool.filter(s => {
    // Exclude positions
    if (rules.excludePositions.length) {
      const pos = (s.position || '').toLowerCase();
      if (rules.excludePositions.some(ep => pos.includes(ep.toLowerCase()))) return false;
    }
    // Exclude groups
    if (rules.excludeGroups.length) {
      const grp = (s.group || '').toLowerCase();
      if (rules.excludeGroups.some(eg => grp.toLowerCase().includes(eg.toLowerCase()))) return false;
    }
    // Filter positions (include only)
    if (rules.filterPositions.length) {
      const pos = (s.position || '');
      if (!rules.filterPositions.some(fp => pos.includes(fp))) return false;
    }
    // Filter genders
    if (rules.filterGenders.length) {
      if (!rules.filterGenders.includes(s.gender)) return false;
    }
    // Filter groups
    if (rules.filterGroups.length) {
      const grp = (s.group || '');
      if (!rules.filterGroups.some(fg => grp.includes(fg))) return false;
    }
    return true;
  });
}

// Build queue based on pattern
function buildQueue(eligible, tab) {
  const rules = state.rules[tab];
  if (rules.pattern === 'sequential') {
    // Sort by group then by natural order (import order)
    let groups = [...new Set(eligible.map(s => s.group))];

    // Use groupOrder if available
    if (rules.groupOrder && rules.groupOrder.length > 0) {
      const ordered = rules.groupOrder.filter(g => groups.includes(g));
      const remaining = groups.filter(g => !ordered.includes(g));
      groups = [...ordered, ...remaining];
    } else if (rules.startGroup && groups.includes(rules.startGroup)) {
      const startIdx = groups.indexOf(rules.startGroup);
      groups = [...groups.slice(startIdx), ...groups.slice(0, startIdx)];
    }

    const queue = [];
    for (const g of groups) {
      const groupMembers = eligible.filter(s => s.group === g);
      queue.push(...groupMembers);
    }

    // If startStaff is set, rotate queue to start from that person
    if (rules.startStaff) {
      const staffIdx = queue.findIndex(s => s.name === rules.startStaff);
      if (staffIdx > 0) {
        return [...queue.slice(staffIdx), ...queue.slice(0, staffIdx)];
      }
    }

    return queue;
  } else {
    return shuffle(eligible);
  }
}

// ===== GROUP-BASED SEQUENTIAL SCHEDULING =====
function generateSequentialSchedule(eligible, tab, days, dailyCount, rules, useInherit) {
  let groups = [...new Set(eligible.map(s => s.group))];
  // Use groupOrder if available
  if (rules.groupOrder && rules.groupOrder.length > 0) {
    const ordered = rules.groupOrder.filter(g => groups.includes(g));
    const remaining = groups.filter(g => !ordered.includes(g));
    groups = [...ordered, ...remaining];
  } else if (rules.startGroup && groups.includes(rules.startGroup)) {
    const startIdx = groups.indexOf(rules.startGroup);
    groups = [...groups.slice(startIdx), ...groups.slice(0, startIdx)];
  }

  const skipStaff = (rules.skipFirstCycleStaff && rules.skipFirstCycleStaff.length > 0) ? rules.skipFirstCycleStaff : [];

  const groupMemberLists = {};
  for (const g of groups) {
    let members = eligible.filter(s => s.group === g);
    if (rules.startStaff && g === groups[0]) {
      const staffIdx = members.findIndex(s => s.name === rules.startStaff);
      if (staffIdx > 0) {
        members = [...members.slice(staffIdx), ...members.slice(0, staffIdx)];
      }
    }
    groupMemberLists[g] = members;
  }

  let currentGroupIdx = 0;
  let cycleNum = 0;

  // Track members borrowed from other groups to fill rest-day gaps
  const borrowedNames = new Set();

  // Build initial pending list for a group, excluding borrowed members and skipFirstCycleStaff
  function buildPendingForGroup(gIdx, cycle) {
    const g = groups[gIdx];
    let members = [...(groupMemberLists[g] || [])];
    if (cycle === 0 && gIdx === 0 && skipStaff.length > 0) {
      members = members.filter(m => !skipStaff.includes(m.name));
    }
    // Exclude members already borrowed/used as fallback in current cycle
    members = members.filter(m => !borrowedNames.has(m.name));
    return members;
  }

  let currentGroupPending = buildPendingForGroup(0, cycleNum);

  // Restore position for month continuation
  if (useInherit) {
    const inherit = getInheritanceData();
    const lastPos = inherit.lastQueuePos[tab] || 0;
    if (lastPos > 0) {
      const totalMembers = eligible.length;
      const posInCycle = lastPos % totalMembers;
      if (posInCycle > 0) {
        let cumulative = 0;
        for (let gi = 0; gi < groups.length; gi++) {
          const gMembers = groupMemberLists[groups[gi]];
          if (cumulative + gMembers.length > posInCycle) {
            currentGroupIdx = gi;
            const skipCount = posInCycle - cumulative;
            currentGroupPending = [...gMembers.slice(skipCount)];
            break;
          }
          cumulative += gMembers.length;
          if (cumulative === posInCycle) {
            currentGroupIdx = (gi + 1) % groups.length;
            if (gi + 1 >= groups.length) cycleNum++;
            currentGroupPending = [...(groupMemberLists[groups[currentGroupIdx]] || [])];
            break;
          }
        }
      }
    }
  }

  const schedule = [];
  let totalAssigned = 0;
  for (let d = 1; d <= days; d++) {
    const dayAssignments = [];

    for (let n = 0; n < dailyCount; n++) {
      let assigned = null;

      // Try to assign from current group's pending members (flexible reorder: skip rest-day members)
      for (let t = 0; t < currentGroupPending.length; t++) {
        const candidate = currentGroupPending[t];
        if (!isRestDay(candidate, d) && !dayAssignments.some(a => a.name === candidate.name)) {
          assigned = currentGroupPending.splice(t, 1)[0];
          break;
        }
      }

      // If all remaining members in current group are on rest today,
      // try to borrow from upcoming groups to avoid empty slots.
      // Borrowed members are tracked and excluded from their own group's pending later.
      if (!assigned && currentGroupPending.length > 0) {
        for (let offset = 1; offset < groups.length; offset++) {
          const nextGIdx = (currentGroupIdx + offset) % groups.length;
          const nextGroup = groups[nextGIdx];
          const nextMembers = (groupMemberLists[nextGroup] || []);
          for (const member of nextMembers) {
            if (!isRestDay(member, d) &&
                !dayAssignments.some(a => a.name === member.name) &&
                !borrowedNames.has(member.name) &&
                !currentGroupPending.some(p => p.name === member.name)) {
              assigned = member;
              borrowedNames.add(member.name);
              break;
            }
          }
          if (assigned) break;
        }
        // Ultimate fallback: try any eligible person not yet borrowed or pending
        if (!assigned) {
          for (const person of eligible) {
            if (!isRestDay(person, d) &&
                !dayAssignments.some(a => a.name === person.name) &&
                !borrowedNames.has(person.name) &&
                !currentGroupPending.some(p => p.name === person.name)) {
              assigned = person;
              borrowedNames.add(person.name);
              break;
            }
          }
        }
      }

      // If assigned and current group pending is now empty, advance to next group
      if (assigned && currentGroupPending.length === 0) {
        currentGroupIdx++;
        if (currentGroupIdx >= groups.length) {
          currentGroupIdx = 0;
          cycleNum++;
          borrowedNames.clear();
        }
        currentGroupPending = buildPendingForGroup(currentGroupIdx, cycleNum);
      }

      // If current group pending is empty and no one assigned (shouldn't normally happen),
      // advance to next group and try from there
      if (!assigned && currentGroupPending.length === 0) {
        currentGroupIdx++;
        if (currentGroupIdx >= groups.length) {
          currentGroupIdx = 0;
          cycleNum++;
          borrowedNames.clear();
        }
        currentGroupPending = buildPendingForGroup(currentGroupIdx, cycleNum);
        // Try once from new group
        for (let t = 0; t < currentGroupPending.length; t++) {
          const candidate = currentGroupPending[t];
          if (!isRestDay(candidate, d) && !dayAssignments.some(a => a.name === candidate.name)) {
            assigned = currentGroupPending.splice(t, 1)[0];
            break;
          }
        }
        if (assigned && currentGroupPending.length === 0) {
          currentGroupIdx++;
          if (currentGroupIdx >= groups.length) {
            currentGroupIdx = 0;
            cycleNum++;
            borrowedNames.clear();
          }
          currentGroupPending = buildPendingForGroup(currentGroupIdx, cycleNum);
        }
      }
      if (assigned) {
        dayAssignments.push({
          name: assigned.name,
          group: assigned.group,
          gender: assigned.gender,
          cycle: cycleNum
        });
        totalAssigned++;
      }
    }

    schedule.push({
      day: d,
      assignments: dayAssignments,
      rest: dayAssignments.length === 0
    });
  }

  state.lastMonthUsed[tab] = schedule.flatMap(s => s.assignments.map(a => a.name));
  state.lastQueuePos[tab] = totalAssigned;

  return schedule;
}

// ===== GET LAST MONTH INHERITANCE =====
function getInheritanceData() {
  // First: check if any tab has randomExcludeNextCycle set (manual/history import)
  // These take priority over auto-detection

  // Try previous month from confirmed records
  const prevMonth = state.currentMonth === 0 ? 11 : state.currentMonth - 1;
  const prevYear = state.currentMonth === 0 ? state.currentYear - 1 : state.currentYear;
  const key = monthKey(prevYear, prevMonth);
  const records = state.confirmed.filter(r => monthKey(r.year, r.month) === key);
  if (records.length > 0) {
    const latest = records[records.length - 1];
    return {
      lastMonthUsed: latest.lastMonthUsed || { drink: [], night_male: [], night_female: [], taste: [] },
      lastQueuePos: latest.lastQueuePos || { drink: 0, night_male: 0, night_female: 0, taste: 0 },
    };
  }

  // Fallback: try to find any confirmed record (scan all months)
  if (state.confirmed.length > 0) {
    const sorted = [...state.confirmed].sort((a, b) => {
      const ka = a.year * 12 + a.month;
      const kb = b.year * 12 + b.month;
      return kb - ka; // newest first
    });
    // Find the most recent record before current month
    const currentKey = state.currentYear * 12 + state.currentMonth;
    const prev = sorted.find(r => (r.year * 12 + r.month) < currentKey);
    if (prev && prev.lastMonthUsed) {
      return {
        lastMonthUsed: prev.lastMonthUsed,
        lastQueuePos: prev.lastQueuePos || { drink: 0, night_male: 0, night_female: 0, taste: 0 },
      };
    }
  }

  return {
    lastMonthUsed: state.lastMonthUsed,
    lastQueuePos: state.lastQueuePos,
  };
}

// ===== UNIFIED SCHEDULING CORE =====
function generateScheduleForTab(tab, useInherit = true) {
  const rules = state.rules[tab];
  const eligible = getEligibleByRules(tab);
  if (!eligible.length) return null;

  const days = getDaysInMonth(state.currentYear, state.currentMonth);
  const dailyCount = rules.dailyCount;

  // Multi-type scheduling
  if ((rules.shiftTypeCount || 1) > 1 && rules.shiftTypes && rules.shiftTypes.length > 1) {
    // For night tab with multi-type, use standard multi-type logic instead of gender split
    return generateMultiTypeSchedule(tab, rules, days, useInherit);
  }

  // For night tab with gender split, handle separately
  if (tab === 'night') {
    return generateNightScheduleNew(useInherit);
  }

  // Sequential pattern: use group-based scheduling
  if (rules.pattern === 'sequential') {
    return generateSequentialSchedule(eligible, tab, days, dailyCount, rules, useInherit);
  }

  // Random pattern
  const queue = shuffle(eligible);
  const schedule = [];
  let currentCycleUsed = []; // Track only the current (possibly incomplete) cycle's used names
  let pending;

  if (rules.repeatRule === 'no-repeat') {
    if (useInherit) {
      const inherit = getInheritanceData();
      if (inherit.lastMonthUsed[tab] && inherit.lastMonthUsed[tab].length > 0) {
        // Inherit only the last incomplete cycle's used names
        currentCycleUsed = [...inherit.lastMonthUsed[tab]];
      }
    }
    // Also apply manual randomExcludeNextCycle exclusions
    const manualExclude = rules.randomExcludeNextCycle || [];
    if (manualExclude.length > 0) {
      for (const name of manualExclude) {
        if (!currentCycleUsed.includes(name)) {
          currentCycleUsed.push(name);
        }
      }
    }
    pending = shuffle(queue.filter(s => !currentCycleUsed.includes(s.name)));
    if (!pending.length) { pending = shuffle([...eligible]); currentCycleUsed = []; }
  } else {
    pending = [...queue];
  }

  let idx = 0;
  let cycleNum = 0;

  for (let d = 1; d <= days; d++) {
    const dayAssignments = [];

    for (let n = 0; n < dailyCount; n++) {
      let assigned = null;

      if (rules.repeatRule === 'no-repeat') {
        if (!pending.length) {
          pending = shuffle([...eligible]);
          currentCycleUsed = [];
          cycleNum++;
        }
        for (let t = 0; t < pending.length; t++) {
          const candidate = pending[t];
          if (!isRestDay(candidate, d) && !dayAssignments.some(a => a.name === candidate.name)) {
            assigned = pending.splice(t, 1)[0];
            break;
          }
        }
        if (!assigned) {
          const fallback = eligible.filter(s => !isRestDay(s, d) && !dayAssignments.some(a => a.name === s.name));
          if (fallback.length) {
            assigned = fallback[Math.floor(Math.random() * fallback.length)];
          }
        }
        if (assigned && !currentCycleUsed.includes(assigned.name)) {
          currentCycleUsed.push(assigned.name);
        }
      } else {
        let tried = 0;
        while (tried < queue.length) {
          const pos = idx % queue.length;
          const candidate = queue[pos];
          idx++;
          tried++;
          if (!isRestDay(candidate, d) && !dayAssignments.some(a => a.name === candidate.name)) {
            assigned = candidate;
            break;
          }
        }
        if (!assigned) idx -= tried;
      }

      if (assigned) {
        dayAssignments.push({
          name: assigned.name,
          group: assigned.group,
          gender: assigned.gender,
          cycle: cycleNum
        });
      }
    }

    if (dayAssignments.length > 0) {
      schedule.push({ day: d, assignments: dayAssignments });
    } else {
      schedule.push({ day: d, assignments: [], rest: true });
    }
  }

  // Save only the current incomplete cycle's used names for cross-month continuity
  // If the cycle completed exactly at month end, currentCycleUsed has all names — next month starts fresh
  // If incomplete, next month will exclude these names and complete the cycle first
  state.lastMonthUsed[tab] = [...currentCycleUsed];
  state.lastQueuePos[tab] = idx % (queue.length || 1);
  return schedule;
}

// ===== MULTI-TYPE SCHEDULING =====
function generateMultiTypeSchedule(tab, rules, days, useInherit) {
  const typeCount = rules.shiftTypeCount;
  const typeSchedules = []; // array of schedules per type
  // Track day->staff exclusions across types
  const dayExclusions = {}; // { day: Set of staff names }
  for (let d = 1; d <= days; d++) dayExclusions[d] = new Set();

  for (let ti = 0; ti < typeCount; ti++) {
    const st = rules.shiftTypes[ti] || {};
    const typeDailyCount = st.dailyCount || 1;
    const typePattern = st.pattern || 'sequential';
    const typeRepeatRule = st.repeatRule || 'no-repeat';

    // Build eligible staff for this type using its own filter rules
    const typeEligible = getEligibleByShiftType(tab, st);
    if (!typeEligible.length) {
      typeSchedules.push(Array.from({length: days}, (_, d) => ({ day: d+1, assignments: [], rest: true })));
      continue;
    }

    // Determine which types this type is exclusive with
    const exclusiveWith = st.exclusiveWith || [];

    const schedule = [];
    let pending, queue, cycleNum = 0, idx = 0;

    if (typePattern === 'sequential') {
      // Simple sequential without full group logic for multi-type
      queue = buildQueueForShiftType(typeEligible, st);
      pending = [...queue];
    } else {
      queue = shuffle(typeEligible);
      pending = [...queue];
    }

    let currentCycleUsed = [];
    // Apply manual exclusions for multi-type random scheduling
    if (typePattern === 'random' && typeRepeatRule === 'no-repeat') {
      const mtExclude = rules.randomExcludeNextCycle || [];
      if (mtExclude.length > 0) {
        currentCycleUsed = mtExclude.filter(n => typeEligible.some(e => e.name === n));
        pending = shuffle(queue.filter(s => !currentCycleUsed.includes(s.name)));
        if (!pending.length) { pending = shuffle([...typeEligible]); currentCycleUsed = []; }
      }
    }

    for (let d = 1; d <= days; d++) {
      const dayAssignments = [];
      const dayExcluded = dayExclusions[d]; // staff already assigned by exclusive types

      for (let n = 0; n < typeDailyCount; n++) {
        let assigned = null;

        if (typeRepeatRule === 'no-repeat') {
          if (!pending.length) {
            if (typePattern === 'sequential') {
              pending = [...queue];
            } else {
              pending = shuffle([...typeEligible]);
            }
            currentCycleUsed = [];
            cycleNum++;
          }
          for (let t = 0; t < pending.length; t++) {
            const candidate = pending[t];
            if (!isRestDay(candidate, d) &&
                !dayAssignments.some(a => a.name === candidate.name) &&
                !dayExcluded.has(candidate.name)) {
              assigned = pending.splice(t, 1)[0];
              break;
            }
          }
          if (!assigned) {
            const fallback = typeEligible.filter(s =>
              !isRestDay(s, d) &&
              !dayAssignments.some(a => a.name === s.name) &&
              !dayExcluded.has(s.name));
            if (fallback.length) assigned = fallback[Math.floor(Math.random() * fallback.length)];
          }
          if (assigned && !currentCycleUsed.includes(assigned.name)) {
            currentCycleUsed.push(assigned.name);
          }
        } else {
          let tried = 0;
          while (tried < queue.length) {
            const pos = idx % queue.length;
            const candidate = queue[pos];
            idx++; tried++;
            if (!isRestDay(candidate, d) &&
                !dayAssignments.some(a => a.name === candidate.name) &&
                !dayExcluded.has(candidate.name)) {
              assigned = candidate;
              break;
            }
          }
          if (!assigned) idx -= tried;
        }

        if (assigned) {
          dayAssignments.push({
            name: assigned.name, group: assigned.group,
            gender: assigned.gender, cycle: cycleNum
          });
        }
      }

      schedule.push({ day: d, assignments: dayAssignments, rest: dayAssignments.length === 0 });

      // Add assigned staff to exclusion map for types that are exclusive with this type
      if (exclusiveWith.length > 0) {
        for (const a of dayAssignments) {
          dayExclusions[d].add(a.name);
        }
      }
    }

    typeSchedules.push(schedule);

    // After generating this type, add its assignments to exclusion map for subsequent types
    // Case 1: future types list this type in their exclusiveWith
    // Case 2: this type lists future types in its exclusiveWith (bidirectional)
    for (let futureIdx = ti + 1; futureIdx < typeCount; futureIdx++) {
      const futureSt = rules.shiftTypes[futureIdx] || {};
      const futureExcludes = (futureSt.exclusiveWith || []).includes(ti);
      const thisExcludes = exclusiveWith.includes(futureIdx);
      if (futureExcludes || thisExcludes) {
        for (const item of schedule) {
          for (const a of item.assignments) {
            dayExclusions[item.day].add(a.name);
          }
        }
        break; // already added all, no need to repeat
      }
    }
  }

  // Combine into unified schedule format
  const combinedSchedule = [];
  for (let d = 1; d <= days; d++) {
    const typeAssignments = [];
    for (let ti = 0; ti < typeCount; ti++) {
      const typeName = (rules.shiftTypeNames && rules.shiftTypeNames[ti]) || ('类型' + (ti + 1));
      const dayData = typeSchedules[ti][d - 1];
      typeAssignments.push({
        typeName: typeName,
        assignments: dayData ? dayData.assignments : []
      });
    }
    combinedSchedule.push({ day: d, typeAssignments: typeAssignments });
  }

  return combinedSchedule;
}

function getEligibleByShiftType(tab, shiftTypeRules) {
  const pool = state.staff;
  return pool.filter(s => {
    if (shiftTypeRules.excludePositions && shiftTypeRules.excludePositions.length) {
      const pos = (s.position || '').toLowerCase();
      if (shiftTypeRules.excludePositions.some(ep => pos.includes(ep.toLowerCase()))) return false;
    }
    if (shiftTypeRules.excludeGroups && shiftTypeRules.excludeGroups.length) {
      const grp = (s.group || '').toLowerCase();
      if (shiftTypeRules.excludeGroups.some(eg => grp.toLowerCase().includes(eg.toLowerCase()))) return false;
    }
    if (shiftTypeRules.filterPositions && shiftTypeRules.filterPositions.length) {
      const pos = (s.position || '');
      if (!shiftTypeRules.filterPositions.some(fp => pos.includes(fp))) return false;
    }
    if (shiftTypeRules.filterGenders && shiftTypeRules.filterGenders.length) {
      if (!shiftTypeRules.filterGenders.includes(s.gender)) return false;
    }
    if (shiftTypeRules.filterGroups && shiftTypeRules.filterGroups.length) {
      const grp = (s.group || '');
      if (!shiftTypeRules.filterGroups.some(fg => grp.includes(fg))) return false;
    }
    // Also apply parent tab's top-level filters
    return true;
  });
}

function buildQueueForShiftType(eligible, shiftTypeRules) {
  if ((shiftTypeRules.pattern || 'sequential') === 'sequential') {
    let groups = [...new Set(eligible.map(s => s.group))];
    const queue = [];
    for (const g of groups) {
      queue.push(...eligible.filter(s => s.group === g));
    }
    return queue;
  }
  return shuffle(eligible);
}

// Night schedule: split by gender, each gender scheduled independently
function generateNightScheduleNew(useInherit = true) {
  const rules = state.rules['night'];
  const eligible = getEligibleByRules('night');
  const males = eligible.filter(s => s.gender === '男');
  const females = eligible.filter(s => s.gender === '女');
  const days = getDaysInMonth(state.currentYear, state.currentMonth);
  const dailyCount = Math.max(1, Math.floor(rules.dailyCount / 2));

  function scheduleGender(pool, inheritKey) {
    if (!pool.length) return Array(days).fill([]);

    if (rules.pattern === 'sequential') {
      // Group-based sequential for this gender
      let groups = [...new Set(pool.map(s => s.group))];
      if (rules.startGroup && groups.includes(rules.startGroup)) {
        const si = groups.indexOf(rules.startGroup);
        groups = [...groups.slice(si), ...groups.slice(0, si)];
      }
      const groupMembers = {};
      for (const g of groups) {
        groupMembers[g] = pool.filter(s => s.group === g);
      }

      let curGIdx = 0;
      let curPending = [...(groupMembers[groups[0]] || [])];
      let cycleNum = 0;

      if (useInherit) {
        const inherit = getInheritanceData();
        const lastPos = inherit.lastQueuePos[inheritKey] || 0;
        if (lastPos > 0) {
          const totalMembers = pool.length;
          const posInCycle = lastPos % totalMembers;
          if (posInCycle > 0) {
            let cum = 0;
            for (let gi = 0; gi < groups.length; gi++) {
              const gm = groupMembers[groups[gi]];
              if (cum + gm.length > posInCycle) {
                curGIdx = gi;
                curPending = [...gm.slice(posInCycle - cum)];
                break;
              }
              cum += gm.length;
              if (cum === posInCycle) {
                curGIdx = (gi + 1) % groups.length;
                if (gi + 1 >= groups.length) cycleNum++;
                curPending = [...(groupMembers[groups[curGIdx]] || [])];
                break;
              }
            }
          }
        }
      }

      const result = [];
      let totalAssigned = 0;
      const borrowedNight = new Set();

      // Helper to build pending excluding borrowed members
      function buildNightPending(gIdx) {
        return [...(groupMembers[groups[gIdx]] || [])].filter(m => !borrowedNight.has(m.name));
      }

      for (let d = 1; d <= days; d++) {
        const dayAssign = [];

        for (let n = 0; n < dailyCount; n++) {
          let assigned = null;
          for (let t = 0; t < curPending.length; t++) {
            if (!isRestDay(curPending[t], d) && !dayAssign.some(a => a.name === curPending[t].name)) {
              assigned = curPending.splice(t, 1)[0];
              break;
            }
          }
          // Fallback: if all remaining group members on rest, borrow from other groups
          if (!assigned && curPending.length > 0) {
            for (let offset = 1; offset < groups.length; offset++) {
              const nextGIdx = (curGIdx + offset) % groups.length;
              const nextMembers = (groupMembers[groups[nextGIdx]] || []);
              for (const member of nextMembers) {
                if (!isRestDay(member, d) &&
                    !dayAssign.some(a => a.name === member.name) &&
                    !borrowedNight.has(member.name) &&
                    !curPending.some(p => p.name === member.name)) {
                  assigned = member;
                  borrowedNight.add(member.name);
                  break;
                }
              }
              if (assigned) break;
            }
            if (!assigned) {
              for (const person of pool) {
                if (!isRestDay(person, d) &&
                    !dayAssign.some(a => a.name === person.name) &&
                    !borrowedNight.has(person.name) &&
                    !curPending.some(p => p.name === person.name)) {
                  assigned = person;
                  borrowedNight.add(person.name);
                  break;
                }
              }
            }
          }
          if (assigned && curPending.length === 0) {
            curGIdx++;
            if (curGIdx >= groups.length) {
              curGIdx = 0;
              cycleNum++; borrowedNight.clear();
            }
            curPending = buildNightPending(curGIdx);
          }
          if (!assigned && curPending.length === 0) {
            curGIdx++;
            if (curGIdx >= groups.length) {
              curGIdx = 0;
              cycleNum++; borrowedNight.clear();
            }
            curPending = buildNightPending(curGIdx);
            for (let t = 0; t < curPending.length; t++) {
              if (!isRestDay(curPending[t], d) && !dayAssign.some(a => a.name === curPending[t].name)) {
                assigned = curPending.splice(t, 1)[0];
                break;
              }
            }
            if (assigned && curPending.length === 0) {
              curGIdx++;
              if (curGIdx >= groups.length) {
                curGIdx = 0;
                cycleNum++; borrowedNight.clear();
              }
              curPending = buildNightPending(curGIdx);
            }
          }
          if (assigned) {
            dayAssign.push({ name: assigned.name, gender: assigned.gender, group: assigned.group, cycle: cycleNum });
            totalAssigned++;
          }
        }
        result.push(dayAssign);
      }
      state.lastMonthUsed[inheritKey] = result.flat().map(a => a.name);
      state.lastQueuePos[inheritKey] = totalAssigned;
      return result;
    }

    // Random pattern
    let queue = shuffle([...pool]);
    let currentCycleUsed = [];
    if (useInherit && rules.repeatRule === 'no-repeat') {
      const inherit = getInheritanceData();
      if (inherit.lastMonthUsed[inheritKey] && inherit.lastMonthUsed[inheritKey].length > 0) currentCycleUsed = [...inherit.lastMonthUsed[inheritKey]];
    }
    // Also apply manual randomExcludeNextCycle exclusions
    const nightManualExclude = rules.randomExcludeNextCycle || [];
    if (nightManualExclude.length > 0) {
      for (const name of nightManualExclude) {
        if (!currentCycleUsed.includes(name)) currentCycleUsed.push(name);
      }
    }
    let pending;
    if (rules.repeatRule === 'no-repeat') {
      pending = shuffle(queue.filter(s => !currentCycleUsed.includes(s.name)));
      if (!pending.length) { pending = shuffle([...pool]); currentCycleUsed = []; }
    } else {
      pending = [...queue];
    }

    let cycleNum = 0;
    const result = [];
    let idx = 0;

    for (let d = 1; d <= days; d++) {
      const dayAssign = [];

      for (let n = 0; n < dailyCount; n++) {
        let assigned = null;
        if (rules.repeatRule === 'no-repeat') {
          if (!pending.length) {
            pending = shuffle([...pool]);
            currentCycleUsed = [];
            cycleNum++;
          }
          for (let t = 0; t < pending.length; t++) {
            if (!isRestDay(pending[t], d) && !dayAssign.some(a => a.name === pending[t].name)) {
              assigned = pending.splice(t, 1)[0];
              break;
            }
          }
          if (!assigned) {
            const fallback = pool.filter(s => !isRestDay(s, d) && !dayAssign.some(a => a.name === s.name));
            if (fallback.length) {
              assigned = fallback[Math.floor(Math.random() * fallback.length)];
            }
          }
          if (assigned && !currentCycleUsed.includes(assigned.name)) {
            currentCycleUsed.push(assigned.name);
          }
        } else {
          let tried = 0;
          while (tried < queue.length) {
            const pos = idx % queue.length;
            const candidate = queue[pos];
            idx++; tried++;
            if (!isRestDay(candidate, d) && !dayAssign.some(a => a.name === candidate.name)) {
              assigned = candidate;
              break;
            }
          }
          if (!assigned) idx -= tried;
        }
        if (assigned) {
          dayAssign.push({ name: assigned.name, gender: assigned.gender, group: assigned.group, cycle: cycleNum });
        }
      }
      result.push(dayAssign);
    }
    // Save only the current incomplete cycle's used names for cross-month continuity
    state.lastMonthUsed[inheritKey] = [...currentCycleUsed];
    state.lastQueuePos[inheritKey] = idx % (queue.length || 1);
    return result;
  }

  const ms = scheduleGender(males, 'night_male');
  const fs = scheduleGender(females, 'night_female');

  return Array.from({ length: days }, (_, i) => ({
    day: i+1,
    male: ms[i],
    female: fs[i],
  }));
}

// ===== GENERATE / UNDO =====
function generateSchedule() {
  if (!state.staff.length) { showToast('请先导入人员数据','error'); return; }
  pushHistory();
  const t = state.activeTab;
  if (t === 'night' && (state.rules.night.shiftTypeCount || 1) <= 1) {
    state.schedules.night = generateNightScheduleNew(false);
  } else {
    // Check if we're on a sub-tab
    const subData = state.subTabData[t];
    if (subData && subData.activeSubTab && subData.activeSubTab !== 'main') {
      const subId = subData.activeSubTab;
      state.schedules[t + '.' + subId] = generateSubTabSchedule(t, subId);
      renderSubTabGrid(t, subId);
    } else {
      state.schedules[t] = generateScheduleForTab(t, false);
    }
  }
  // Also generate all sub-tabs for this tab
  const subData = state.subTabData[t];
  if (subData && subData.subTabs && subData.subTabs.length && (!subData.activeSubTab || subData.activeSubTab === 'main')) {
    for (const sub of subData.subTabs) {
      state.schedules[t + '.' + sub.id] = generateSubTabSchedule(t, sub.id);
    }
  }
  // Clear next month for this tab
  if (state.nextMonthSchedules) delete state.nextMonthSchedules[t];
  if (state.futureMonthSchedules) delete state.futureMonthSchedules[t];
  state.showNextMonth = false;
  renderAllGrids();
  saveState();
  showToast('排班生成完成','success');
}

function pushHistory() {
  state.history.push(JSON.parse(JSON.stringify(state.schedules)));
  if (state.history.length > 20) state.history.shift();
  document.getElementById('btnUndo').disabled = false;
}

function undoSchedule() {
  if (!state.history.length) return;
  state.schedules = state.history.pop();
  if (!state.history.length) document.getElementById('btnUndo').disabled = true;
  renderAllGrids();
  saveState();
  showToast('已撤回','info');
}

// ===== CLEAR SCHEDULE =====
function clearSchedule() {
  const t = state.activeTab;
  if (!state.schedules[t]) {
    showToast('当前没有排班数据可以清除', 'error');
    return;
  }
  showModal('清除排班', `确定要清除当前「${getTabLabel(t)}」的排班数据吗？包括已生成的续月数据都会被清除。`, '确认清除', () => {
    pushHistory();
    state.schedules[t] = null;
    // Clear multi-month data for this tab
    if (state.futureMonthSchedules && state.futureMonthSchedules[t]) {
      delete state.futureMonthSchedules[t];
    }
    // Legacy single next month
    if (state.nextMonthSchedules && state.nextMonthSchedules[t]) {
      delete state.nextMonthSchedules[t];
    }
    renderAllGrids();
    saveState();
    showToast('排班数据已清除', 'info');
  });
}

function getTabLabel(tab) {
  if (tab === 'drink') return '饮料机清洗';
  if (tab === 'night') return '晚间值班';
  if (tab === 'taste') return '试吃排班';
  const ct = state.customTabs.find(c => c.id === tab);
  return ct ? ct.name : tab;
}

// ===== DELETE CURRENT TAB =====
function deleteCurrentTab() {
  const t = state.activeTab;
  const label = getTabLabel(t);
  const isDefault = ['drink', 'night', 'taste'].includes(t);
  const isCustom = t.startsWith('custom_');

  if (!isDefault && !isCustom) {
    showToast('此排班类型不可删除', 'error');
    return;
  }

  showModal('删除排班类型', `确定要删除「${label}」排班类型吗？所有排班数据和规则将被清除。`, '确认删除', () => {
    if (isCustom) {
      // Use existing custom tab deletion logic
      state.customTabs = state.customTabs.filter(c => c.id !== t);
      delete state.rules[t];
      delete state.schedules[t];
      delete state.lastMonthUsed[t];
      delete state.lastQueuePos[t];
      if (state.futureMonthSchedules) delete state.futureMonthSchedules[t];
      if (state.nextMonthSchedules) delete state.nextMonthSchedules[t];
      rebuildCustomTabsUI();
    } else {
      // Default tab: hide it and clear data
      state.hiddenTabs = state.hiddenTabs || [];
      if (!state.hiddenTabs.includes(t)) state.hiddenTabs.push(t);
      state.schedules[t] = null;
      if (state.futureMonthSchedules) delete state.futureMonthSchedules[t];
      if (state.nextMonthSchedules) delete state.nextMonthSchedules[t];
      // Hide the tab button and panel
      const tabBtn = document.querySelector(`.tab[data-tab="${t}"]`);
      if (tabBtn) tabBtn.style.display = 'none';
      const panel = document.getElementById(`panel-${t}`);
      if (panel) panel.classList.remove('active');
    }
    saveState();
    // Switch to first visible tab
    const firstVisible = getFirstVisibleTab();
    if (firstVisible) switchTab(firstVisible);
    showToast(`已删除排班类型：${label}`, 'info');
  });
}

function getFirstVisibleTab() {
  const defaults = ['drink', 'night', 'taste'];
  const hidden = state.hiddenTabs || [];
  for (const t of defaults) {
    if (!hidden.includes(t)) return t;
  }
  for (const ct of state.customTabs) {
    return ct.id;
  }
  return 'staff';
}

// ===== CONFIRM / LOCK =====
function confirmSchedule() {
  const s = state.schedules;
  const hasAny = Object.values(s).some(v => v !== null);
  if (!hasAny) {
    showToast('当前没有排班数据可以确认','error');
    return;
  }
  showModal(
    '确认锁定排班',
    `确认后，${state.currentYear}年${state.currentMonth+1}月的排班将被保存到历史记录中，下月排班将自动继承本月的排班逻辑。`,
    '确认锁定',
    () => {
      const key = monthKey(state.currentYear, state.currentMonth);
      const existing = state.confirmed.filter(r => monthKey(r.year, r.month) === key);
      const version = existing.length + 1;
      const record = {
        id: Date.now().toString(36) + Math.random().toString(36).slice(2,6),
        year: state.currentYear,
        month: state.currentMonth,
        version,
        date: new Date().toISOString(),
        schedules: JSON.parse(JSON.stringify(s)),
        lastMonthUsed: JSON.parse(JSON.stringify(state.lastMonthUsed)),
        lastQueuePos: JSON.parse(JSON.stringify(state.lastQueuePos)),
        staff: JSON.parse(JSON.stringify(state.staff)),
        rules: JSON.parse(JSON.stringify(state.rules)),
        nextMonthSchedules: state.nextMonthSchedules ? JSON.parse(JSON.stringify(state.nextMonthSchedules)) : null,
        futureMonthSchedules: state.futureMonthSchedules ? JSON.parse(JSON.stringify(state.futureMonthSchedules)) : null,
      };
      state.confirmed.push(record);

      // Save all future month schedules as separate history records
      const allFutureMonths = {}; // {monthKey: {schedules: {tab: schedule}}}
      // Collect from futureMonthSchedules (new multi-month)
      if (state.futureMonthSchedules) {
        for (const [tab, months] of Object.entries(state.futureMonthSchedules)) {
          if (!Array.isArray(months)) continue;
          for (const fm of months) {
            const mk = monthKey(fm.year, fm.month);
            if (!allFutureMonths[mk]) allFutureMonths[mk] = { year: fm.year, month: fm.month, schedules: {} };
            allFutureMonths[mk].schedules[tab] = fm.schedule;
          }
        }
      }
      // Also collect from legacy nextMonthSchedules
      if (state.nextMonthSchedules && !state.futureMonthSchedules) {
        for (const [tab, data] of Object.entries(state.nextMonthSchedules)) {
          if (data && data.schedule) {
            let nmYear = state.currentYear, nmMonth = state.currentMonth + 1;
            if (nmMonth > 11) { nmMonth = 0; nmYear++; }
            const mk = monthKey(nmYear, nmMonth);
            if (!allFutureMonths[mk]) allFutureMonths[mk] = { year: nmYear, month: nmMonth, schedules: {} };
            allFutureMonths[mk].schedules[tab] = data.schedule;
          }
        }
      }
      // Create a history record for each future month
      for (const mk of Object.keys(allFutureMonths).sort()) {
        const fm = allFutureMonths[mk];
        if (Object.keys(fm.schedules).length === 0) continue;
        const fmExisting = state.confirmed.filter(r => monthKey(r.year, r.month) === mk);
        const fmVersion = fmExisting.length + 1;
        const fmRecord = {
          id: Date.now().toString(36) + Math.random().toString(36).slice(2,8),
          year: fm.year,
          month: fm.month,
          version: fmVersion,
          date: new Date().toISOString(),
          schedules: JSON.parse(JSON.stringify(fm.schedules)),
          lastMonthUsed: JSON.parse(JSON.stringify(state.lastMonthUsed)),
          lastQueuePos: JSON.parse(JSON.stringify(state.lastQueuePos)),
          staff: JSON.parse(JSON.stringify(state.staff)),
          rules: JSON.parse(JSON.stringify(state.rules)),
        };
        state.confirmed.push(fmRecord);
      }

      saveState();
      showToast(`${state.currentYear}年${state.currentMonth+1}月 排班已确认锁定（版本${version}）`, 'success');
      renderHistory();
    }
  );
}

// ===== MODAL =====
function showModal(title, text, confirmText, onConfirm) {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `<div class="modal-box">
    <div class="modal-title">${title}</div>
    <div class="modal-text">${text}</div>
    <div class="modal-actions">
      <button class="btn-action btn-back" id="modalCancel">取消</button>
      <button class="btn-action btn-confirm" id="modalConfirm">${confirmText}</button>
    </div>
  </div>`;
  document.body.appendChild(overlay);
  overlay.querySelector('#modalCancel').onclick = () => overlay.remove();
  overlay.querySelector('#modalConfirm').onclick = () => { overlay.remove(); onConfirm(); };
  overlay.addEventListener('click', e => { if (e.target === overlay) overlay.remove(); });
}

// ===== HISTORY RENDERING =====
function renderHistory() {
  const list = document.getElementById('history-list');
  const detail = document.getElementById('history-detail');

  if (state.viewingHistoryId) {
    list.style.display = 'none';
    detail.style.display = 'block';
    renderHistoryDetail();
    return;
  }

  list.style.display = 'flex';
  detail.style.display = 'none';

  if (!state.confirmed.length) {
    list.innerHTML = '<div class="history-empty"><svg width="48" height="48" viewBox="0 0 48 48" fill="none" style="display:block;margin:0 auto 12px;opacity:.3"><rect x="6" y="10" width="36" height="30" rx="4" stroke="currentColor" stroke-width="2"/><path d="M6 18h36M16 10V6M32 10V6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>暂无已确认的历史排班记录</div>';
    return;
  }

  const grouped = {};
  for (const r of state.confirmed) {
    const k = monthKey(r.year, r.month);
    if (!grouped[k]) grouped[k] = [];
    grouped[k].push(r);
  }

  let html = '';
  const sortedKeys = Object.keys(grouped).sort().reverse();
  for (const k of sortedKeys) {
    const records = grouped[k];
    for (const r of records) {
      const mn = ['1月','2月','3月','4月','5月','6月','7月','8月','9月','10月','11月','12月'];
      const label = `${r.year}年${mn[r.month]}`;
      const tags = [];
      if (r.schedules.drink) tags.push('<span class="history-tag drink">饮料机</span>');
      if (r.schedules.night) tags.push('<span class="history-tag night">晚值班</span>');
      if (r.schedules.taste) tags.push('<span class="history-tag taste">试吃</span>');
      for (const ct of state.customTabs) {
        if (r.schedules[ct.id]) tags.push(`<span class="history-tag drink">${ct.name}</span>`);
      }
      const d = new Date(r.date);
      const dateStr = `${d.getMonth()+1}/${d.getDate()} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
      html += `<div class="history-card" onclick="viewHistory('${r.id}')">
        <div class="history-card-left">
          <span class="history-month">${label}</span>
          <div class="history-meta">${tags.join('')}</div>
        </div>
        <div class="history-card-right">
          <span class="history-version-badge">V${r.version}</span>
          <span class="history-locked-badge">已锁定</span>
          <span class="history-date">${dateStr}</span>
        </div>
      </div>`;
    }
  }
  list.innerHTML = html;
}

function viewHistory(id) {
  state.viewingHistoryId = id;
  state.historySubTab = 'drink';
  state.lockDayMode = false;
  renderHistory();
}

function backToHistoryList() {
  state.viewingHistoryId = null;
  state.lockDayMode = false;
  renderHistory();
}

function renderHistoryDetail() {
  const detail = document.getElementById('history-detail');
  const record = state.confirmed.find(r => r.id === state.viewingHistoryId);
  if (!record) { backToHistoryList(); return; }

  const mn = ['1月','2月','3月','4月','5月','6月','7月','8月','9月','10月','11月','12月'];
  const label = `${record.year}年${mn[record.month]} — 版本${record.version}`;
  const sub = state.historySubTab;

  if (!record.schedules[sub]) {
    if (record.schedules.drink) state.historySubTab = 'drink';
    else if (record.schedules.night) state.historySubTab = 'night';
    else if (record.schedules.taste) state.historySubTab = 'taste';
    else {
      for (const ct of state.customTabs) {
        if (record.schedules[ct.id]) { state.historySubTab = ct.id; break; }
      }
    }
  }
  const activeSub = state.historySubTab;

  let subTabs = '';
  if (record.schedules.drink) subTabs += `<button class="history-sub-tab ${activeSub==='drink'?'active':''}" onclick="switchHistorySubTab('drink')">饮料机清洗</button>`;
  if (record.schedules.night) subTabs += `<button class="history-sub-tab ${activeSub==='night'?'active':''}" onclick="switchHistorySubTab('night')">晚间值班</button>`;
  if (record.schedules.taste) subTabs += `<button class="history-sub-tab ${activeSub==='taste'?'active':''}" onclick="switchHistorySubTab('taste')">试吃排班</button>`;
  for (const ct of state.customTabs) {
    if (record.schedules[ct.id]) subTabs += `<button class="history-sub-tab ${activeSub===ct.id?'active':''}" onclick="switchHistorySubTab('${ct.id}')">${ct.name}</button>`;
  }

  const schedule = record.schedules[activeSub];
  let nightSubTabsHtml = '';
  if (activeSub === 'night' && schedule) {
    const nightSub = state.historyNightSubTab || 'all';
    nightSubTabsHtml = `<div class="night-sub-tabs" style="margin-top:8px;">
      <button class="night-sub-tab ${nightSub==='all'?'active':''}" style="${nightSub==='all'?'color:var(--accent);border-bottom-color:var(--accent)':''}" onclick="switchHistoryNightSubTab('all')">全部</button>
      <button class="night-sub-tab ${nightSub==='male'?'active':''}" data-nighttab="male" onclick="switchHistoryNightSubTab('male')">&#9794; 男生值班</button>
      <button class="night-sub-tab ${nightSub==='female'?'active':''}" data-nighttab="female" onclick="switchHistoryNightSubTab('female')">&#9792; 女生值班</button>
    </div>`;
  }

  let tableHtml = '';
  if (schedule) {
    tableHtml = renderHistoryTable(activeSub, schedule, record);
  } else {
    tableHtml = '<div class="empty-grid">该类型无排班数据</div>';
  }

  detail.innerHTML = `
    <div class="history-detail-header">
      <span class="history-detail-title">${label}</span>
      <div class="history-detail-actions">
        <button class="btn-action btn-back" onclick="backToHistoryList()">&#9664; 返回列表</button>
        <button class="btn-action btn-export" onclick="exportHistorySchedule('${record.id}')">导出</button>
        <button class="btn-action btn-share-img" onclick="generateHistoryShareImage('${record.id}')">生成分享图片</button>
        <button class="btn-action btn-delete-history" onclick="deleteHistory('${record.id}')">删除</button>
      </div>
    </div>
    <div class="history-sub-tabs">${subTabs}</div>
    ${nightSubTabsHtml}
    <div class="schedule-grid">${tableHtml}</div>
  `;
}

function switchHistorySubTab(tab) {
  state.historySubTab = tab;
  renderHistoryDetail();
}

function renderHistoryTable(type, schedule, record) {
  // Custom tabs use same format as drink/taste
  if (type === 'drink' || type === 'taste' || type.startsWith('custom_')) {
    const isMulti = schedule[0] && schedule[0].assignments;
    if (isMulti) {
      // New format
      let headers = '<th>日期</th><th>星期</th>';
      const count = state.rules[type]?.dailyCount || 1;
      for (let i = 0; i < count; i++) headers += `<th>${getColumnName(type, i)}</th>`;
      headers += '<th>组别</th>';
      let html = `<table class="schedule-table"><thead><tr>${headers}</tr></thead><tbody>`;
      for (const item of schedule) {
        const dow = getDayOfWeek(record.year, record.month, item.day);
        const dn = weekNames[dow]; const we = dow===0||dow===6;
        let cells = '';
        if (item.rest || !item.assignments || !item.assignments.length) {
          for (let i = 0; i < count; i++) cells += '<td><span class="rest-badge">公休</span></td>';
          cells += '<td>—</td>';
        } else {
          for (let i = 0; i < count; i++) {
            const a = item.assignments[i];
            if (a) cells += `<td>${staffNameHtml(a, type)}</td>`;
            else cells += '<td>—</td>';
          }
          cells += `<td>${item.assignments.map(a=>a?.group||'').filter(Boolean).join(', ')}</td>`;
        }
        html += `<tr><td><span class="day-num">${item.day}</span></td><td><span class="day-week" style="${we?'color:var(--danger)':''}">${dn}</span></td>${cells}</tr>`;
      }
      return html + '</tbody></table>';
    }
    // Legacy format
    if (type === 'drink') {
      let html = '<table class="schedule-table"><thead><tr><th>日期</th><th>星期</th><th>值班人员</th><th>组别</th></tr></thead><tbody>';
      for (const item of schedule) {
        const dow = getDayOfWeek(record.year, record.month, item.day);
        const dn = weekNames[dow]; const we = dow===0||dow===6;
        if (item.rest || !item.name) {
          html += `<tr><td><span class="day-num">${item.day}</span></td><td><span class="day-week" style="${we?'color:var(--danger)':''}">${dn}</span></td><td><span class="rest-badge">公休</span></td><td>—</td></tr>`;
        } else {
          html += `<tr><td><span class="day-num">${item.day}</span></td><td><span class="day-week" style="${we?'color:var(--danger)':''}">${dn}</span></td><td>${staffNameHtml(item, 'drink')}</td><td>${item.group}</td></tr>`;
        }
      }
      return html + '</tbody></table>';
    }
    if (type === 'taste') {
      let html = '<table class="schedule-table"><thead><tr><th>日期</th><th>星期</th><th>午宴试吃</th><th>晚宴试吃</th></tr></thead><tbody>';
      for (const item of schedule) {
        const dow = getDayOfWeek(record.year, record.month, item.day);
        const dn = weekNames[dow]; const we = dow===0||dow===6;
        const lc = item.lunch ? staffNameHtml(item.lunch, 'taste') : '<span class="rest-badge">公休</span>';
        const dc = item.dinner ? staffNameHtml(item.dinner, 'taste') : '<span class="rest-badge">公休</span>';
        html += `<tr><td><span class="day-num">${item.day}</span></td><td><span class="day-week" style="${we?'color:var(--danger)':''}">${dn}</span></td><td>${lc}</td><td>${dc}</td></tr>`;
      }
      return html + '</tbody></table>';
    }
  }
  if (type === 'night') {
    const nightSub = state.historyNightSubTab || 'all';
    const isNewFormat = schedule[0] && Array.isArray(schedule[0].male);

    if (nightSub === 'male') {
      let html = '<table class="schedule-table"><thead><tr><th>日期</th><th>星期</th><th>男生值班</th></tr></thead><tbody>';
      for (const item of schedule) {
        const dow = getDayOfWeek(record.year, record.month, item.day);
        const dn = weekNames[dow]; const we = dow===0||dow===6;
        let mc;
        if (isNewFormat) {
          mc = item.male && item.male.length ? item.male.map(m => staffNameHtml(m, 'night')).join(' ') : '<span class="rest-badge">公休</span>';
        } else {
          mc = item.male ? staffNameHtml(item.male, 'night') : '<span class="rest-badge">公休</span>';
        }
        html += `<tr><td><span class="day-num">${item.day}</span></td><td><span class="day-week" style="${we?'color:var(--danger)':''}">${dn}</span></td><td>${mc}</td></tr>`;
      }
      return html + '</tbody></table>';
    }

    if (nightSub === 'female') {
      let html = '<table class="schedule-table"><thead><tr><th>日期</th><th>星期</th><th>女生值班</th></tr></thead><tbody>';
      for (const item of schedule) {
        const dow = getDayOfWeek(record.year, record.month, item.day);
        const dn = weekNames[dow]; const we = dow===0||dow===6;
        let fc;
        if (isNewFormat) {
          fc = item.female && item.female.length ? item.female.map(f => staffNameHtml(f, 'night')).join(' ') : '<span class="rest-badge">公休</span>';
        } else {
          fc = item.female ? staffNameHtml(item.female, 'night') : '<span class="rest-badge">公休</span>';
        }
        html += `<tr><td><span class="day-num">${item.day}</span></td><td><span class="day-week" style="${we?'color:var(--danger)':''}">${dn}</span></td><td>${fc}</td></tr>`;
      }
      return html + '</tbody></table>';
    }

    // 'all' view - combined
    let html = '<table class="schedule-table"><thead><tr><th>日期</th><th>星期</th><th>男生值班</th><th>女生值班</th></tr></thead><tbody>';
    for (const item of schedule) {
      const dow = getDayOfWeek(record.year, record.month, item.day);
      const dn = weekNames[dow]; const we = dow===0||dow===6;
      let mc, fc;
      if (isNewFormat) {
        mc = item.male && item.male.length ? item.male.map(m => staffNameHtml(m, 'night')).join(' ') : '<span class="rest-badge">公休</span>';
        fc = item.female && item.female.length ? item.female.map(f => staffNameHtml(f, 'night')).join(' ') : '<span class="rest-badge">公休</span>';
      } else {
        mc = item.male ? staffNameHtml(item.male, 'night') : '<span class="rest-badge">公休</span>';
        fc = item.female ? staffNameHtml(item.female, 'night') : '<span class="rest-badge">公休</span>';
      }
      html += `<tr><td><span class="day-num">${item.day}</span></td><td><span class="day-week" style="${we?'color:var(--danger)':''}">${dn}</span></td><td>${mc}</td><td>${fc}</td></tr>`;
    }
    return html + '</tbody></table>';
  }
  return '';
}

function deleteHistory(id) {
  showModal('删除历史记录', '确定要删除这条历史排班记录吗？此操作不可撤回。', '确认删除', () => {
    state.confirmed = state.confirmed.filter(r => r.id !== id);
    state.viewingHistoryId = null;
    saveState();
    renderHistory();
    showToast('历史记录已删除', 'info');
  });
}

function exportHistorySchedule(id) {
  const record = state.confirmed.find(r => r.id === id);
  if (!record) return;
  const sub = state.historySubTab;
  const schedule = record.schedules[sub];
  if (!schedule) { showToast('该类型无排班数据','error'); return; }

  const label = `${record.year}年${record.month+1}月_V${record.version}`;
  let rows = [], sheetName = '';
  if (sub === 'drink' || sub === 'taste' || sub.startsWith('custom_')) {
    const isNewFormat = schedule[0] && schedule[0].assignments;
    if (isNewFormat) {
      const count = schedule.reduce((max, item) => Math.max(max, item.assignments ? item.assignments.length : 0), 0);
      const ctMatch = state.customTabs.find(c => c.id === sub);
      sheetName = sub === 'drink' ? '饮料机清洗' : sub === 'taste' ? '试吃排班' : (ctMatch ? ctMatch.name : '排班表');
      const header = ['日期', '星期'];
      for (let i = 0; i < count; i++) header.push(getColumnName(sub, i));
      rows.push(header);
      for (const i of schedule) {
        const row = [`${record.month+1}月${i.day}日`, weekNames[getDayOfWeek(record.year,record.month,i.day)]];
        for (let n = 0; n < count; n++) {
          row.push(i.assignments && i.assignments[n] ? i.assignments[n].name : '公休');
        }
        rows.push(row);
      }
    } else if (sub === 'drink') {
      sheetName = '饮料机清洗';
      rows.push(['日期','星期','值班人员','组别']);
      for (const i of schedule) rows.push([`${record.month+1}月${i.day}日`, weekNames[getDayOfWeek(record.year,record.month,i.day)], i.name||'公休', i.group||'']);
    } else {
      sheetName = '试吃排班';
      rows.push(['日期','星期','午宴试吃','晚宴试吃']);
      for (const i of schedule) rows.push([`${record.month+1}月${i.day}日`, weekNames[getDayOfWeek(record.year,record.month,i.day)], i.lunch?.name||'公休', i.dinner?.name||'公休']);
    }
  } else if (sub === 'night') {
    sheetName = '晚间值班';
    rows.push(['日期','星期','男生值班','女生值班']);
    for (const i of schedule) {
      const maleNames = Array.isArray(i.male) && i.male.length ? i.male.map(m=>m.name).join(', ') : (i.male?.name||'公休');
      const femaleNames = Array.isArray(i.female) && i.female.length ? i.female.map(f=>f.name).join(', ') : (i.female?.name||'公休');
      rows.push([`${record.month+1}月${i.day}日`, weekNames[getDayOfWeek(record.year,record.month,i.day)], maleNames, femaleNames]);
    }
  }
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols']=[{wch:12},{wch:8},{wch:14},{wch:14}];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb,ws,sheetName);
  XLSX.writeFile(wb,`${label}_${sheetName}.xlsx`);
  showToast('排班表已导出','success');
}

// ===== RENDER GRIDS (main view) =====
function renderMultiTypeGrid(tab, schedule) {
  const rules = state.rules[tab];
  if (!schedule || !schedule.length || !schedule[0].typeAssignments) return '';
  const typeCount = schedule[0].typeAssignments.length;

  // Build headers: date, weekday, then columns for each type
  let headers = '<th>日期</th><th>星期</th>';
  for (let ti = 0; ti < typeCount; ti++) {
    const typeName = schedule[0].typeAssignments[ti].typeName || ('类型' + (ti + 1));
    const st = (rules.shiftTypes && rules.shiftTypes[ti]) || {};
    const typeDailyCount = st.dailyCount || 1;
    if (typeDailyCount > 1) {
      for (let n = 0; n < typeDailyCount; n++) {
        headers += `<th>${typeName}(${n + 1})</th>`;
      }
    } else {
      headers += `<th>${typeName}</th>`;
    }
  }

  let h = `<table class="schedule-table"><thead><tr>${headers}</tr></thead><tbody>`;
  for (const item of schedule) {
    const dow = getDayOfWeek(state.currentYear, state.currentMonth, item.day);
    const dn = weekNames[dow]; const we = dow === 0 || dow === 6;
    let cells = '';
    for (let ti = 0; ti < typeCount; ti++) {
      const ta = item.typeAssignments[ti];
      const st = (rules.shiftTypes && rules.shiftTypes[ti]) || {};
      const typeDailyCount = st.dailyCount || 1;
      if (!ta.assignments || !ta.assignments.length) {
        for (let n = 0; n < typeDailyCount; n++) {
          cells += '<td><span class="rest-badge">公休</span></td>';
        }
      } else {
        for (let n = 0; n < typeDailyCount; n++) {
          const a = ta.assignments[n];
          if (a) {
            cells += `<td>${staffNameHtml(a, tab)}</td>`;
          } else {
            cells += '<td>—</td>';
          }
        }
      }
    }
    h += `<tr><td><span class="day-num">${item.day}</span></td><td><span class="day-week" style="${we ? 'color:var(--danger)' : ''}">${dn}</span></td>${cells}</tr>`;
  }
  h += '</tbody></table>';
  h += renderContinueButton(tab);
  h += renderScheduleStats(schedule, tab);
  return h;
}

function renderAllGrids() { renderDrinkGrid(); renderNightGrid(); renderTasteGrid(); renderCustomGrids(); }

function groupColorClass(group) {
  const gs = [...new Set(state.staff.map(s=>s.group))];
  const idx = gs.indexOf(group);
  return ['group-a','group-b','group-c','group-d'][idx%4]||'';
}

// ===== COLOR BLOCK SYSTEM =====
const COLOR_PALETTE = [
  '#E8C872','#72A8E8','#E872B8','#6ECB8B','#A78BFA','#F0946C','#5CC8D4',
  '#E8727E','#88D66C','#D4A05C','#7C8CF0','#C872E8','#72E8C8','#E8D472',
  '#F07C7C','#6CBCF0','#B8E872','#E89872','#72D4E8','#D472E8','#E8B872',
  '#72E890','#C87272','#7290E8','#90E872','#E87290','#72C8E8','#D4E872'
];

function getColorModeValues(tab) {
  const mode = (state.rules[tab] && state.rules[tab].colorMode) || 'group';
  const staffList = state.staff;
  if (mode === 'group') return [...new Set(staffList.map(s => s.group).filter(Boolean))].sort();
  if (mode === 'gender') return [...new Set(staffList.map(s => s.gender).filter(Boolean))].sort();
  if (mode === 'position') return [...new Set(staffList.map(s => s.position).filter(Boolean))].sort();
  if (mode === 'name') return [...new Set(staffList.map(s => s.name).filter(Boolean))].sort();
  // Extra field
  return [...new Set(staffList.map(s => (s[mode] || '')).filter(Boolean))].sort();
}

function getStaffColorByMode(assignment, tab) {
  const mode = (state.rules[tab] && state.rules[tab].colorMode) || 'group';
  let value = '';
  if (mode === 'group') value = assignment.group || '';
  else if (mode === 'gender') value = assignment.gender || '';
  else if (mode === 'position') value = assignment.position || '';
  else if (mode === 'name') value = assignment.name || '';
  else {
    // Look up staff to get extra field
    const staff = state.staff.find(s => s.name === assignment.name);
    value = staff ? (staff[mode] || '') : '';
  }
  if (!value) return '';
  const values = getColorModeValues(tab);
  const idx = values.indexOf(value);
  if (idx < 0) return '';
  return COLOR_PALETTE[idx % COLOR_PALETTE.length];
}

function staffNameHtml(assignment, tab, extraAttrs, cycleHighlight) {
  const color = getStaffColorByMode(assignment, tab);
  const style = color ? `border-left:4px solid ${color};` : '';
  const attrs = extraAttrs || '';
  const cycleClass = cycleHighlight ? ' cycle-name-highlight' : '';
  return `<span class="staff-name${cycleClass}" style="${style}" ${attrs}>${assignment.name}</span>`;
}

// ===== SCHEDULE STATISTICS =====
function collectScheduleNames(schedule, tab) {
  const counts = {};
  if (!schedule || !schedule.length) return counts;
  for (const item of schedule) {
    if (item.assignments && item.assignments.length) {
      for (const a of item.assignments) {
        if (a && a.name) counts[a.name] = (counts[a.name] || 0) + 1;
      }
    }
    if (item.male) {
      const arr = Array.isArray(item.male) ? item.male : [item.male];
      for (const m of arr) { if (m && m.name) counts[m.name] = (counts[m.name] || 0) + 1; }
    }
    if (item.female) {
      const arr = Array.isArray(item.female) ? item.female : [item.female];
      for (const f of arr) { if (f && f.name) counts[f.name] = (counts[f.name] || 0) + 1; }
    }
    if (item.typeAssignments) {
      for (const ta of item.typeAssignments) {
        if (ta.assignments) {
          for (const a of ta.assignments) {
            if (a && a.name) counts[a.name] = (counts[a.name] || 0) + 1;
          }
        }
      }
    }
  }
  return counts;
}

// Collect stats per month: returns array of { label, counts }
function collectAllMonthStats(tab) {
  const result = [];
  const mn = ['1月','2月','3月','4月','5月','6月','7月','8月','9月','10月','11月','12月'];
  const s = state.schedules[tab];
  if (s && s.length) {
    result.push({
      label: state.currentYear + '年' + mn[state.currentMonth],
      counts: collectScheduleNames(s, tab)
    });
  }
  const futureList = (state.futureMonthSchedules && state.futureMonthSchedules[tab]) || [];
  for (const fm of futureList) {
    if (fm.schedule && fm.schedule.length) {
      result.push({
        label: fm.year + '年' + mn[fm.month],
        counts: collectScheduleNames(fm.schedule, tab)
      });
    }
  }
  return result;
}

function renderScheduleStats(schedule, tab) {
  const monthStats = collectAllMonthStats(tab);
  if (!monthStats.length) return '';

  // Gather all unique names across all months
  const allNames = new Set();
  for (const ms of monthStats) {
    for (const name of Object.keys(ms.counts)) allNames.add(name);
  }
  if (!allNames.size) return '';

  // Build totals
  const totals = {};
  for (const name of allNames) totals[name] = 0;
  for (const ms of monthStats) {
    for (const [name, count] of Object.entries(ms.counts)) {
      totals[name] += count;
    }
  }

  const sortedNames = [...allNames].sort((a, b) => totals[b] - totals[a] || a.localeCompare(b));
  const grandTotal = Object.values(totals).reduce((s, v) => s + v, 0);
  const maxTotal = Math.max(...Object.values(totals), 1);
  const hasMultiMonth = monthStats.length > 1;

  // Unique collapse id per tab
  const collapseId = 'stats-collapse-' + tab;

  let h = '<div class="schedule-stats">';

  // --- Header (clickable to toggle) ---
  h += '<div class="schedule-stats-header" onclick="toggleStatsCollapse(\'' + collapseId + '\', this)">';
  h += '<div class="schedule-stats-header-left">';
  h += '<div class="schedule-stats-title">值班次数统计</div>';
  h += '<span class="stats-badge">' + sortedNames.length + ' 人 / ' + grandTotal + ' 次</span>';
  if (hasMultiMonth) h += '<span class="stats-badge" style="border-color:rgba(167,139,250,0.2);color:var(--purple);background:rgba(167,139,250,0.08);">含 ' + monthStats.length + ' 个月</span>';
  h += '</div>';
  h += '<div class="schedule-stats-header-right">';
  h += '<button class="btn-export-stats" onclick="event.stopPropagation();exportScheduleStats(\'' + tab + '\')"><svg width="14" height="14" viewBox="0 0 16 16" fill="none" style="vertical-align:-1px"><path d="M8 11V1M4 7l4 4 4-4M2 12v2h12v-2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>导出</button>';
  h += '<span class="stats-collapse-arrow" id="arrow-' + collapseId + '">&#9660;</span>';
  h += '</div></div>';

  // --- Body (collapsible) ---
  h += '<div class="schedule-stats-body" id="' + collapseId + '">';

  // Summary
  h += '<div class="schedule-stats-summary">共 <strong>' + sortedNames.length + '</strong> 人参与排班，合计 <strong>' + grandTotal + '</strong> 次值班';
  if (hasMultiMonth) h += '（含续月共 ' + monthStats.length + ' 个月）';
  h += '</div>';

  // Table
  h += '<div class="schedule-stats-table-wrap"><table class="schedule-stats-table">';
  h += '<thead><tr><th style="width:40px">#</th><th>姓名</th>';
  for (const ms of monthStats) {
    h += '<th>' + ms.label + '</th>';
  }
  if (hasMultiMonth) h += '<th>合计</th>';
  h += '</tr></thead><tbody>';

  for (let i = 0; i < sortedNames.length; i++) {
    const name = sortedNames[i];
    const color = getStaffColorByMode({ name, group: '', gender: '' }, tab);
    const rank = i + 1;
    const rankClass = rank <= 3 ? 'rank-' + rank : 'rank-other';

    h += '<tr>';
    h += '<td class="stats-idx"><span class="stats-rank ' + rankClass + '">' + rank + '</span></td>';
    h += '<td><span class="stats-name-cell" style="border-left:4px solid ' + (color || 'var(--border-light)') + ';">' + name + '</span></td>';
    for (const ms of monthStats) {
      const c = ms.counts[name] || 0;
      if (c > 0) {
        h += '<td><span class="stats-num-cell has-value">' + c + '</span></td>';
      } else {
        h += '<td><span class="stats-num-cell">-</span></td>';
      }
    }
    if (hasMultiMonth) {
      h += '<td><span class="stats-num-cell total-cell">' + totals[name] + '</span></td>';
    }
    h += '</tr>';
  }

  // Footer totals row
  h += '<tr class="stats-footer"><td></td><td>合计</td>';
  for (const ms of monthStats) {
    const monthTotal = Object.values(ms.counts).reduce((s, v) => s + v, 0);
    h += '<td class="stats-num">' + monthTotal + '</td>';
  }
  if (hasMultiMonth) h += '<td class="stats-num stats-total">' + grandTotal + '</td>';
  h += '</tr>';

  h += '</tbody></table></div></div></div>';
  return h;
}

// Toggle stats collapse
window.toggleStatsCollapse = function(id, headerEl) {
  const body = document.getElementById(id);
  const arrow = document.getElementById('arrow-' + id);
  if (!body) return;
  if (body.classList.contains('collapsed')) {
    body.style.maxHeight = body.scrollHeight + 'px';
    body.classList.remove('collapsed');
    if (arrow) arrow.classList.remove('collapsed');
  } else {
    body.style.maxHeight = body.scrollHeight + 'px';
    requestAnimationFrame(() => {
      body.style.maxHeight = '0px';
      body.classList.add('collapsed');
      if (arrow) arrow.classList.add('collapsed');
    });
  }
};

function exportScheduleStats(tab) {
  const monthStats = collectAllMonthStats(tab);
  if (!monthStats.length) { showToast('当前没有统计数据可导出', 'error'); return; }

  const allNames = new Set();
  for (const ms of monthStats) {
    for (const name of Object.keys(ms.counts)) allNames.add(name);
  }
  const totals = {};
  for (const name of allNames) totals[name] = 0;
  for (const ms of monthStats) {
    for (const [name, count] of Object.entries(ms.counts)) totals[name] += count;
  }
  const sortedNames = [...allNames].sort((a, b) => totals[b] - totals[a] || a.localeCompare(b));
  const hasMultiMonth = monthStats.length > 1;

  const header = ['序号', '姓名'];
  for (const ms of monthStats) header.push(ms.label);
  if (hasMultiMonth) header.push('合计');
  const rows = [header];

  for (let i = 0; i < sortedNames.length; i++) {
    const name = sortedNames[i];
    const row = [i + 1, name];
    for (const ms of monthStats) row.push(ms.counts[name] || 0);
    if (hasMultiMonth) row.push(totals[name]);
    rows.push(row);
  }
  // Footer
  const footerRow = ['', '合计'];
  for (const ms of monthStats) footerRow.push(Object.values(ms.counts).reduce((s, v) => s + v, 0));
  if (hasMultiMonth) footerRow.push(Object.values(totals).reduce((s, v) => s + v, 0));
  rows.push(footerRow);

  const tabNames = { drink: '饮料机清洗', taste: '试吃排班', night: '晚间值班' };
  const ct = state.customTabs.find(c => c.id === tab);
  const sn = tabNames[tab] || (ct ? ct.name : '排班统计');

  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [{wch:6},{wch:10},...monthStats.map(()=>({wch:12}))];
  if (hasMultiMonth) ws['!cols'].push({wch:8});
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sn + '_统计');
  XLSX.writeFile(wb, `${sn}_值班统计.xlsx`);
  showToast('统计数据已导出', 'success');
}

function renderEmptyGrid(id, msg) {
  document.getElementById(id).innerHTML = `<div class="empty-grid"><svg width="48" height="48" viewBox="0 0 48 48" fill="none" style="display:block;margin:0 auto 16px;opacity:.3"><rect x="6" y="10" width="36" height="30" rx="4" stroke="currentColor" stroke-width="2"/><path d="M6 18h36M16 10V6M32 10V6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>${msg}</div>`;
}

// Helper: determine if a cycle should be highlighted (alternating odd cycles)
function shouldHighlightCycle(cycle, offset) {
  const absoluteCycle = (cycle || 0) + (offset || 0);
  return absoluteCycle % 2 === 1;
}

// Helper: get max cycle number from a standard schedule (assignments-based)
function getMaxCycleFromSchedule(schedule) {
  if (!schedule || !schedule.length) return 0;
  return schedule.reduce((max, item) => Math.max(max, ...(item.assignments || []).map(a => a.cycle || 0)), 0);
}

// Helper: get max cycle number from a night schedule for a specific gender
function getMaxCycleFromNightSchedule(schedule, gender) {
  if (!schedule || !schedule.length) return 0;
  return schedule.reduce((max, item) => Math.max(max, ...(item[gender] || []).map(a => a.cycle || 0)), 0);
}

// Helper: get total cycle count across current + future months for standard grids
function getTotalCycleInfo(tab, currentSchedule) {
  let maxCycle = getMaxCycleFromSchedule(currentSchedule);
  let totalOffset = maxCycle;
  const futureList = (state.futureMonthSchedules && state.futureMonthSchedules[tab]) ? state.futureMonthSchedules[tab] : [];
  const allMonths = [...futureList];
  if (!allMonths.length && state.nextMonthSchedules && state.nextMonthSchedules[tab]) {
    allMonths.push(state.nextMonthSchedules[tab]);
  }
  for (const nm of allMonths) {
    const fmMax = getMaxCycleFromSchedule(nm.schedule);
    totalOffset += fmMax;
  }
  return { totalCycles: totalOffset + 1, currentMaxCycle: maxCycle };
}

// Helper: render future month rows for standard grids (drink, taste, custom)
function renderFutureMonthRows(tab, dailyCount, hasGroupCol, cycleOffset) {
  const futureList = (state.futureMonthSchedules && state.futureMonthSchedules[tab]) ? state.futureMonthSchedules[tab] : [];
  // Also check legacy nextMonthSchedules for backward compat
  let allMonths = [...futureList];
  if (!allMonths.length && state.nextMonthSchedules && state.nextMonthSchedules[tab]) {
    allMonths = [state.nextMonthSchedules[tab]];
  }
  if (!allMonths.length) return '';

  let h = '';
  const mn = ['1月','2月','3月','4月','5月','6月','7月','8月','9月','10月','11月','12月'];
  const colSpan = 2 + dailyCount + (hasGroupCol ? 1 : 0);
  let runningOffset = cycleOffset || 0;

  for (const nm of allMonths) {
    h += `<tr class="month-separator"><td colspan="${colSpan}">${nm.year}年${mn[nm.month]} 排班</td></tr>`;
    for (const i of nm.schedule) {
      const dow = getDayOfWeek(nm.year, nm.month, i.day);
      const dn = weekNames[dow]; const we = dow===0||dow===6;
      let cells = '';
      if (i.rest || !i.assignments || !i.assignments.length) {
        for (let n = 0; n < dailyCount; n++) cells += '<td><span class="rest-badge">公休</span></td>';
        if (hasGroupCol) cells += '<td>—</td>';
      } else {
        for (let n = 0; n < dailyCount; n++) {
          const a = i.assignments[n];
          if (a) {
            const hl = state.showCycles && shouldHighlightCycle(a.cycle || 0, runningOffset);
            cells += `<td>${staffNameHtml(a, tab, '', hl)}</td>`;
          }
          else cells += '<td>—</td>';
        }
        if (hasGroupCol) cells += `<td>${i.assignments.map(a=>a?.group||'').filter(Boolean).join(', ')}</td>`;
      }
      h += `<tr><td><span class="day-num">${i.day}</span></td><td><span class="day-week" style="${we?'color:var(--danger)':''}">${dn}</span></td>${cells}</tr>`;
    }
    // Advance offset for the next future month
    runningOffset += getMaxCycleFromSchedule(nm.schedule);
  }
  return h;
}

// Helper: render future month rows for night grids
function renderFutureNightRows(gender, cycleOffset) {
  const futureList = (state.futureMonthSchedules && state.futureMonthSchedules.night) ? state.futureMonthSchedules.night : [];
  let allMonths = [...futureList];
  if (!allMonths.length && state.nextMonthSchedules && state.nextMonthSchedules.night) {
    allMonths = [state.nextMonthSchedules.night];
  }
  if (!allMonths.length) return '';

  let h = '';
  const mn = ['1月','2月','3月','4月','5月','6月','7月','8月','9月','10月','11月','12月'];
  let runningOffset = cycleOffset || 0;

  for (const nm of allMonths) {
    h += `<tr class="month-separator"><td colspan="3">${nm.year}年${mn[nm.month]} 排班</td></tr>`;
    for (const i of nm.schedule) {
      const dow = getDayOfWeek(nm.year, nm.month, i.day);
      const dn = weekNames[dow]; const we = dow===0||dow===6;
      const arr = i[gender];
      const cell = arr && arr.length ? arr.map(m => {
        const hl = state.showCycles && shouldHighlightCycle(m.cycle || 0, runningOffset);
        return staffNameHtml(m, 'night', '', hl);
      }).join(' ') : '<span class="rest-badge">公休</span>';
      h += `<tr><td><span class="day-num">${i.day}</span></td><td><span class="day-week" style="${we?'color:var(--danger)':''}">${dn}</span></td><td>${cell}</td></tr>`;
    }
    runningOffset += getMaxCycleFromNightSchedule(nm.schedule, gender);
  }
  return h;
}

function renderContinueButton(tab) {
  const futureCount = (state.futureMonthSchedules && state.futureMonthSchedules[tab]) ? state.futureMonthSchedules[tab].length : 0;
  if (futureCount >= 4) return '';
  return `<button class="btn-continue-month" onclick="continueNextMonth()">&#9654; 继续下月排班（已续${futureCount}/4月）</button>`;
}

function renderDrinkGrid() {
  const c = document.getElementById('grid-drink');
  const s = state.schedules.drink;
  if (!s) { renderEmptyGrid('grid-drink','配置排班规则后，点击「生成排班」来生成排班表'); return; }

  // Check if multi-type format
  if (s[0] && s[0].typeAssignments) {
    c.innerHTML = renderMultiTypeGrid('drink', s);
    enableDragDrop('grid-drink');
    return;
  }

  const dailyCount = state.rules.drink.dailyCount;
  let headers = '<th>日期</th><th>星期</th>';
  for (let i = 0; i < dailyCount; i++) headers += `<th>${getColumnName('drink', i)}</th>`;
  headers += '<th>组别</th>';

  const currentMaxCycle = getMaxCycleFromSchedule(s);
  let h = '';
  if (state.showCycles) {
    const info = getTotalCycleInfo('drink', s);
    if (info.totalCycles > 1) {
      h += `<div class="cycle-legend"><span class="cycle-legend-dot"></span>紫色高亮标记表示新一轮循环开始（含跨月，共 ${info.totalCycles} 轮）</div>`;
    }
  }
  h += `<table class="schedule-table"><thead><tr>${headers}</tr></thead><tbody>`;
  for (const i of s) {
    const dow = getDayOfWeek(state.currentYear,state.currentMonth,i.day);
    const dn = weekNames[dow]; const we = dow===0||dow===6;
    let cells = '';
    if (i.rest || !i.assignments || !i.assignments.length) {
      for (let n = 0; n < dailyCount; n++) cells += '<td><span class="rest-badge">公休</span></td>';
      cells += '<td>—</td>';
    } else {
      for (let n = 0; n < dailyCount; n++) {
        const a = i.assignments[n];
        if (a) {
          const hl = state.showCycles && shouldHighlightCycle(a.cycle || 0, 0);
          cells += `<td>${staffNameHtml(a, 'drink', 'draggable="true" data-tab="drink" data-day="'+i.day+'" data-slot="'+n+'"', hl)}</td>`;
        }
        else cells += '<td>—</td>';
      }
      cells += `<td>${i.assignments.map(a=>a?.group||'').filter(Boolean).join(', ')}</td>`;
    }
    h += `<tr><td><span class="day-num">${i.day}</span></td><td><span class="day-week" style="${we?'color:var(--danger)':''}">${dn}</span></td>${cells}</tr>`;
  }
  // Future months data (up to 4), pass current month's max cycle as offset
  h += renderFutureMonthRows('drink', dailyCount, true, currentMaxCycle);
  h += '</tbody></table>';
  const futureCount = (state.futureMonthSchedules && state.futureMonthSchedules.drink) ? state.futureMonthSchedules.drink.length : 0;
  if (futureCount < 4) {
    h += `<button class="btn-continue-month" onclick="continueNextMonth()">&#9654; 继续下月排班（已续${futureCount}/4月）</button>`;
  }
  h += renderScheduleStats(s, 'drink');
  c.innerHTML = h;
  enableDragDrop('grid-drink');
}

function renderNightGrid() {
  const cMale = document.getElementById('grid-night-male');
  const cFemale = document.getElementById('grid-night-female');
  const s = state.schedules.night;
  if (!s) {
    const emptyMsg = '配置排班规则后，点击「生成排班」来生成晚间值班排班表';
    cMale.innerHTML = `<div class="empty-grid"><svg width="48" height="48" viewBox="0 0 48 48" fill="none" style="display:block;margin:0 auto 16px;opacity:.3"><rect x="6" y="10" width="36" height="30" rx="4" stroke="currentColor" stroke-width="2"/><path d="M6 18h36M16 10V6M32 10V6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>${emptyMsg}</div>`;
    cFemale.innerHTML = `<div class="empty-grid"><svg width="48" height="48" viewBox="0 0 48 48" fill="none" style="display:block;margin:0 auto 16px;opacity:.3"><rect x="6" y="10" width="36" height="30" rx="4" stroke="currentColor" stroke-width="2"/><path d="M6 18h36M16 10V6M32 10V6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>${emptyMsg}</div>`;
    return;
  }

  // If multi-type format, render in male grid only and hide female grid
  if (s[0] && s[0].typeAssignments) {
    cMale.innerHTML = renderMultiTypeGrid('night', s);
    cFemale.innerHTML = '';
    // Hide the night sub-tabs since multi-type replaces gender split
    const nightSubTabs = document.querySelector('.night-sub-tabs');
    if (nightSubTabs) nightSubTabs.style.display = 'none';
    cMale.style.display = 'block';
    cFemale.style.display = 'none';
    enableDragDrop('grid-night-male');
    return;
  }

  // Restore night sub-tabs visibility for standard mode
  const nightSubTabs = document.querySelector('.night-sub-tabs');
  if (nightSubTabs) nightSubTabs.style.display = '';

  const maxCycleMale = getMaxCycleFromNightSchedule(s, 'male');
  const maxCycleFemale = getMaxCycleFromNightSchedule(s, 'female');

  // Cycle legend for night (including cross-month)
  let cycleLegendMale = '', cycleLegendFemale = '';
  if (state.showCycles) {
    let totalMale = maxCycleMale, totalFemale = maxCycleFemale;
    const futureList = (state.futureMonthSchedules && state.futureMonthSchedules.night) ? state.futureMonthSchedules.night : [];
    for (const nm of futureList) {
      totalMale += getMaxCycleFromNightSchedule(nm.schedule, 'male');
      totalFemale += getMaxCycleFromNightSchedule(nm.schedule, 'female');
    }
    if (totalMale > 0) cycleLegendMale = `<div class="cycle-legend"><span class="cycle-legend-dot"></span>紫色高亮标记表示新一轮循环开始（含跨月，共 ${totalMale + 1} 轮）</div>`;
    if (totalFemale > 0) cycleLegendFemale = `<div class="cycle-legend"><span class="cycle-legend-dot"></span>紫色高亮标记表示新一轮循环开始（含跨月，共 ${totalFemale + 1} 轮）</div>`;
  }

  // Render male grid
  let hm = cycleLegendMale + '<table class="schedule-table"><thead><tr><th>日期</th><th>星期</th><th>男生值班</th></tr></thead><tbody>';
  for (const i of s) {
    const dow = getDayOfWeek(state.currentYear,state.currentMonth,i.day);
    const dn = weekNames[dow]; const we = dow===0||dow===6;
    const mc = i.male && i.male.length ? i.male.map((m, mi) => {
      const hl = state.showCycles && shouldHighlightCycle(m.cycle || 0, 0);
      return staffNameHtml(m, 'night', 'draggable="true" data-tab="night" data-day="'+i.day+'" data-slot="'+mi+'" data-gender="male"', hl);
    }).join(' ') : '<span class="rest-badge">公休</span>';
    hm += `<tr><td><span class="day-num">${i.day}</span></td><td><span class="day-week" style="${we?'color:var(--danger)':''}">${dn}</span></td><td>${mc}</td></tr>`;
  }
  // Future months male, pass current month's max cycle as offset
  hm += renderFutureNightRows('male', maxCycleMale);
  hm += '</tbody></table>';
  hm += renderContinueButton('night');
  hm += renderScheduleStats(s, 'night');
  cMale.innerHTML = hm;
  enableDragDrop('grid-night-male');

  // Render female grid
  let hf = cycleLegendFemale + '<table class="schedule-table"><thead><tr><th>日期</th><th>星期</th><th>女生值班</th></tr></thead><tbody>';
  for (const i of s) {
    const dow = getDayOfWeek(state.currentYear,state.currentMonth,i.day);
    const dn = weekNames[dow]; const we = dow===0||dow===6;
    const fc = i.female && i.female.length ? i.female.map((f, fi) => {
      const hl = state.showCycles && shouldHighlightCycle(f.cycle || 0, 0);
      return staffNameHtml(f, 'night', 'draggable="true" data-tab="night" data-day="'+i.day+'" data-slot="'+fi+'" data-gender="female"', hl);
    }).join(' ') : '<span class="rest-badge">公休</span>';
    hf += `<tr><td><span class="day-num">${i.day}</span></td><td><span class="day-week" style="${we?'color:var(--danger)':''}">${dn}</span></td><td>${fc}</td></tr>`;
  }
  // Future months female
  hf += renderFutureNightRows('female', maxCycleFemale);
  hf += '</tbody></table>';
  hf += renderContinueButton('night');
  hf += renderScheduleStats(s, 'night');
  cFemale.innerHTML = hf;
  enableDragDrop('grid-night-female');
}

function renderTasteGrid() {
  const c = document.getElementById('grid-taste');
  const s = state.schedules.taste;
  if (!s) { renderEmptyGrid('grid-taste','配置排班规则后，点击「生成排班」来生成试吃排班表'); return; }

  // Check if multi-type format
  if (s[0] && s[0].typeAssignments) {
    c.innerHTML = renderMultiTypeGrid('taste', s);
    enableDragDrop('grid-taste');
    return;
  }

  const dailyCount = state.rules.taste.dailyCount;
  let headers = '<th>日期</th><th>星期</th>';
  for (let i = 0; i < dailyCount; i++) headers += `<th>${getColumnName('taste', i)}</th>`;

  const currentMaxCycle = getMaxCycleFromSchedule(s);
  let h = '';
  if (state.showCycles) {
    const info = getTotalCycleInfo('taste', s);
    if (info.totalCycles > 1) {
      h += `<div class="cycle-legend"><span class="cycle-legend-dot"></span>紫色高亮标记表示新一轮循环开始（含跨月，共 ${info.totalCycles} 轮）</div>`;
    }
  }
  h += `<table class="schedule-table"><thead><tr>${headers}</tr></thead><tbody>`;
  for (const i of s) {
    const dow = getDayOfWeek(state.currentYear,state.currentMonth,i.day);
    const dn = weekNames[dow]; const we = dow===0||dow===6;
    let cells = '';
    if (i.rest || !i.assignments || !i.assignments.length) {
      for (let n = 0; n < dailyCount; n++) cells += '<td><span class="rest-badge">公休</span></td>';
    } else {
      for (let n = 0; n < dailyCount; n++) {
        const a = i.assignments[n];
        if (a) {
          const hl = state.showCycles && shouldHighlightCycle(a.cycle || 0, 0);
          cells += `<td>${staffNameHtml(a, 'taste', 'draggable="true" data-tab="taste" data-day="'+i.day+'" data-slot="'+n+'"', hl)}</td>`;
        }
        else cells += '<td>—</td>';
      }
    }
    h += `<tr><td><span class="day-num">${i.day}</span></td><td><span class="day-week" style="${we?'color:var(--danger)':''}">${dn}</span></td>${cells}</tr>`;
  }
  // Future months data
  h += renderFutureMonthRows('taste', dailyCount, false, currentMaxCycle);
  h += '</tbody></table>';
  h += renderContinueButton('taste');
  h += renderScheduleStats(s, 'taste');
  c.innerHTML = h;
  enableDragDrop('grid-taste');
}

// ===== EXPORT (main view) =====
function exportSchedule() {
  const t = state.activeTab;
  const s = state.schedules[t];
  if (!s) { showToast('当前没有排班数据可导出','error'); return; }
  const label = `${state.currentYear}年${state.currentMonth+1}月`;
  let rows = [], sn = '';

  // Check for multi-type format
  if (s[0] && s[0].typeAssignments) {
    const rules = state.rules[t];
    const tabNames = { drink: '饮料机清洗', taste: '试吃排班', night: '晚间值班' };
    const ct = state.customTabs.find(c => c.id === t);
    sn = tabNames[t] || (ct ? ct.name : '排班表');
    const header = ['日期', '星期'];
    const typeCount = s[0].typeAssignments.length;
    for (let ti = 0; ti < typeCount; ti++) {
      const typeName = s[0].typeAssignments[ti].typeName || ('类型' + (ti + 1));
      const st = (rules.shiftTypes && rules.shiftTypes[ti]) || {};
      const dc = st.dailyCount || 1;
      if (dc > 1) {
        for (let n = 0; n < dc; n++) header.push(typeName + '(' + (n+1) + ')');
      } else {
        header.push(typeName);
      }
    }
    rows.push(header);
    for (const item of s) {
      const row = [`${state.currentMonth+1}月${item.day}日`, weekNames[getDayOfWeek(state.currentYear,state.currentMonth,item.day)]];
      for (let ti = 0; ti < typeCount; ti++) {
        const ta = item.typeAssignments[ti];
        const st = (rules.shiftTypes && rules.shiftTypes[ti]) || {};
        const dc = st.dailyCount || 1;
        for (let n = 0; n < dc; n++) {
          row.push(ta.assignments && ta.assignments[n] ? ta.assignments[n].name : '公休');
        }
      }
      rows.push(row);
    }
  } else if (t === 'night') {
    sn='晚间值班'; rows.push(['日期','星期','男生值班','女生值班']);
    for (const i of s) {
      const maleNames = i.male && i.male.length ? i.male.map(m=>m.name).join(', ') : '公休';
      const femaleNames = i.female && i.female.length ? i.female.map(f=>f.name).join(', ') : '公休';
      rows.push([`${state.currentMonth+1}月${i.day}日`,weekNames[getDayOfWeek(state.currentYear,state.currentMonth,i.day)],maleNames,femaleNames]);
    }
  } else {
    const tabNames = { drink: '饮料机清洗', taste: '试吃排班' };
    const ct = state.customTabs.find(c => c.id === t);
    sn = tabNames[t] || (ct ? ct.name : '排班表');
    const count = state.rules[t] ? state.rules[t].dailyCount : 1;
    const header = ['日期','星期'];
    for (let n = 0; n < count; n++) header.push(getColumnName(t, n));
    rows.push(header);
    for (const i of s) {
      const row = [`${state.currentMonth+1}月${i.day}日`, weekNames[getDayOfWeek(state.currentYear,state.currentMonth,i.day)]];
      for (let n = 0; n < count; n++) {
        row.push(i.assignments && i.assignments[n] ? i.assignments[n].name : '公休');
      }
      rows.push(row);
    }
  }

  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols']=[{wch:12},{wch:8},{wch:14},{wch:14}];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb,ws,sn);
  XLSX.writeFile(wb,`${label}_${sn}.xlsx`);
  showToast('排班表已导出','success');
}

// ===== TOAST =====
function showToast(msg, type = 'info') {
  const c = document.getElementById('toastContainer');
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  t.textContent = msg;
  c.appendChild(t);
  setTimeout(() => { t.style.opacity='0'; t.style.transform='translateX(20px)'; t.style.transition='0.3s ease'; setTimeout(()=>t.remove(),300); }, 3000);
}

// ===== STAFF MANAGEMENT =====
function getStaffAttributeFields() {
  // Standard fields
  const fields = [
    { key: 'gender', label: '性别' },
    { key: 'group', label: '组别' },
    { key: 'position', label: '工作岗位' },
    { key: 'employmentType', label: '用工性质' },
    { key: 'title', label: '职位' },
  ];
  // Detect extra fields from staff data
  if (state.staff.length > 0) {
    const knownKeys = new Set(['name','gender','group','position','employmentType','title','restDays','hireDate','_idx']);
    for (const s of state.staff) {
      for (const k of Object.keys(s)) {
        if (!knownKeys.has(k) && !fields.some(f => f.key === k)) {
          fields.push({ key: k, label: k });
        }
      }
    }
  }
  return fields;
}

function updateStaffFilters() {
  const container = document.getElementById('staffDynamicFilters');
  if (!container) return;

  const fields = getStaffAttributeFields();
  // Only show filters for fields that have at least 2 distinct values
  const activeFields = fields.filter(f => {
    const vals = [...new Set(state.staff.map(s => s[f.key]).filter(Boolean))];
    return vals.length >= 2;
  });

  // Preserve current selections
  const currentSelections = {};
  container.querySelectorAll('.staff-filter-select').forEach(sel => {
    if (sel.value) currentSelections[sel.dataset.field] = sel.value;
  });

  let html = '';
  for (const f of activeFields) {
    const values = [...new Set(state.staff.map(s => s[f.key]).filter(Boolean))].sort();
    const curVal = currentSelections[f.key] || '';
    html += `<select class="staff-filter-select" data-field="${f.key}" onchange="renderStaffManagement()">`;
    html += `<option value="">全部${f.label}</option>`;
    for (const v of values) {
      html += `<option value="${v}" ${v===curVal?'selected':''}>${v}</option>`;
    }
    html += '</select>';
  }
  container.innerHTML = html;
}

function getFilteredStaff() {
  const searchEl = document.getElementById('staffSearchInput');
  const keyword = (searchEl ? searchEl.value : '').trim().toLowerCase();

  // Collect all dynamic filter values
  const filterContainer = document.getElementById('staffDynamicFilters');
  const filters = {};
  if (filterContainer) {
    filterContainer.querySelectorAll('.staff-filter-select').forEach(sel => {
      if (sel.value) filters[sel.dataset.field] = sel.value;
    });
  }

  return state.staff.map((s, idx) => ({ ...s, _idx: idx })).filter(s => {
    if (keyword) {
      const hay = Object.values(s).filter(v => typeof v === 'string').join('').toLowerCase();
      if (!hay.includes(keyword)) return false;
    }
    for (const [field, val] of Object.entries(filters)) {
      if (s[field] !== val) return false;
    }
    return true;
  });
}

function renderStaffManagement() {
  const container = document.getElementById('staff-mgmt-table');
  if (!container) return;
  updateStaffFilters();

  // Reset batch selection state
  state.batchSelected = state.batchSelected || new Set();

  if (!state.staff.length) {
    container.innerHTML = '<div class="empty-grid"><svg width="48" height="48" viewBox="0 0 48 48" fill="none" style="display:block;margin:0 auto 16px;opacity:.3"><circle cx="24" cy="18" r="8" stroke="currentColor" stroke-width="2"/><path d="M8 42c0-8 7-14 16-14s16 6 16 14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>暂无人员数据，请导入或添加人员</div>';
    updateBatchDeleteBtn();
    return;
  }

  const filtered = getFilteredStaff();
  if (!filtered.length) {
    container.innerHTML = '<div class="empty-grid" style="padding:40px 20px;">没有匹配的人员记录</div>';
    updateBatchDeleteBtn();
    return;
  }

  // Build dynamic column headers from staff attributes
  const attrFields = getStaffAttributeFields();

  let html = '<table class="schedule-table staff-table"><thead><tr>';
  html += '<th><input type="checkbox" class="batch-select-all" onchange="toggleSelectAll(this)"></th>';
  html += '<th>序号</th><th>姓名</th>';
  for (const f of attrFields) {
    html += `<th>${f.label}</th>`;
  }
  html += '<th>公休日</th><th>入职日期</th><th>操作</th></tr></thead><tbody>';

  const weekDayNames = ['日','一','二','三','四','五','六'];
  filtered.forEach((s, displayIdx) => {
    const restDaysStr = (Array.isArray(s.restDays) && s.restDays.length) ? s.restDays.map(d => '星期' + weekDayNames[d]).join(', ') : '—';
    const checked = state.batchSelected.has(s._idx) ? 'checked' : '';
    html += `<tr>`;
    html += `<td><input type="checkbox" class="batch-cb" data-idx="${s._idx}" ${checked} onchange="onBatchCheckChange(${s._idx}, this.checked)"></td>`;
    html += `<td>${displayIdx + 1}</td>`;
    html += `<td>${staffNameHtml(s, 'staff')}</td>`;
    for (const f of attrFields) {
      if (f.key === 'gender') {
        html += `<td><span class="gender-badge ${s.gender === '男' ? 'male' : 'female'}">${s.gender}</span></td>`;
      } else {
        html += `<td>${s[f.key] || '—'}</td>`;
      }
    }
    html += `<td>${restDaysStr}</td>`;
    html += `<td>${s.hireDate || '—'}</td>`;
    html += `<td class="action-cell">
      <button class="btn-sm btn-edit" onclick="showEditStaffModal(${s._idx})">编辑</button>
      <button class="btn-sm btn-del" onclick="deleteStaff(${s._idx})">删除</button>
    </td>`;
    html += `</tr>`;
  });
  html += '</tbody></table>';
  html += `<div class="staff-count-bar">显示 ${filtered.length} / ${state.staff.length} 人 · 已选 ${state.batchSelected.size} 人</div>`;
  container.innerHTML = html;
  updateBatchDeleteBtn();
}

function toggleSelectAll(cb) {
  const checkboxes = document.querySelectorAll('.batch-cb');
  checkboxes.forEach(c => {
    c.checked = cb.checked;
    const idx = parseInt(c.dataset.idx);
    if (cb.checked) state.batchSelected.add(idx);
    else state.batchSelected.delete(idx);
  });
  updateBatchDeleteBtn();
  const countBar = document.querySelector('.staff-count-bar');
  if (countBar) {
    const filtered = getFilteredStaff();
    countBar.textContent = `显示 ${filtered.length} / ${state.staff.length} 人 · 已选 ${state.batchSelected.size} 人`;
  }
}

function onBatchCheckChange(idx, checked) {
  if (!state.batchSelected) state.batchSelected = new Set();
  if (checked) state.batchSelected.add(idx);
  else state.batchSelected.delete(idx);
  updateBatchDeleteBtn();
  const countBar = document.querySelector('.staff-count-bar');
  if (countBar) {
    const filtered = getFilteredStaff();
    countBar.textContent = `显示 ${filtered.length} / ${state.staff.length} 人 · 已选 ${state.batchSelected.size} 人`;
  }
}

function updateBatchDeleteBtn() {
  const btn = document.getElementById('btnBatchDelete');
  if (btn) {
    const count = state.batchSelected ? state.batchSelected.size : 0;
    btn.style.display = count > 0 ? '' : 'none';
    btn.innerHTML = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M3 6h10M5 6V4a2 2 0 012-2h2a2 2 0 012 2v2M6 10v3M10 10v3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg> 批量删除 (${count})`;
  }
}

function batchDeleteStaff() {
  if (!state.batchSelected || !state.batchSelected.size) return;
  const count = state.batchSelected.size;
  showModal('批量删除人员', `确定要删除选中的 ${count} 名人员吗？此操作不可撤回。`, '确认删除', () => {
    const indices = [...state.batchSelected].sort((a, b) => b - a);
    for (const idx of indices) {
      if (idx >= 0 && idx < state.staff.length) {
        state.staff.splice(idx, 1);
      }
    }
    state.batchSelected = new Set();
    updateStaffBar();
    renderStaffManagement();
    saveState();
    showToast(`已批量删除 ${count} 名人员`, 'info');
  });
}

function showAddStaffModal() {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `<div class="modal-box modal-form">
    <div class="modal-title">添加人员</div>
    <div class="modal-form-body">
      <label class="form-label">姓名 <input type="text" id="staffFormName" class="form-input" placeholder="请输入姓名"></label>
      <label class="form-label">性别
        <select id="staffFormGender" class="form-input">
          <option value="男">男</option>
          <option value="女">女</option>
        </select>
      </label>
      <label class="form-label">用工性质 <input type="text" id="staffFormEmploymentType" class="form-input" placeholder="如：全职、兼职"></label>
      <label class="form-label">职位 <input type="text" id="staffFormTitle" class="form-input" placeholder="如：主管、领班、员工"></label>
      <label class="form-label">工作岗位 <input type="text" id="staffFormPosition" class="form-input" placeholder="如：服务员"></label>
      <label class="form-label">组别 <input type="text" id="staffFormGroup" class="form-input" placeholder="如：A组"></label>
      <label class="form-label">公休日 <input type="text" id="staffFormRest" class="form-input" placeholder="如：一,三,五（星期几公休）"></label>
      <label class="form-label">入职日期 <input type="date" id="staffFormHireDate" class="form-input"></label>
    </div>
    <div class="modal-actions">
      <button class="btn-action btn-back" id="modalCancel">取消</button>
      <button class="btn-action btn-confirm" id="modalConfirm">添加</button>
    </div>
  </div>`;
  document.body.appendChild(overlay);
  overlay.querySelector('#modalCancel').onclick = () => overlay.remove();
  overlay.addEventListener('click', e => { if (e.target === overlay) overlay.remove(); });
  overlay.querySelector('#modalConfirm').onclick = () => {
    const name = document.getElementById('staffFormName').value.trim();
    if (!name) { showToast('请输入姓名', 'error'); return; }
    const newStaff = {
      name,
      gender: document.getElementById('staffFormGender').value,
      employmentType: document.getElementById('staffFormEmploymentType').value.trim(),
      title: document.getElementById('staffFormTitle').value.trim(),
      position: document.getElementById('staffFormPosition').value.trim(),
      group: document.getElementById('staffFormGroup').value.trim(),
      restDays: parseRestDays(document.getElementById('staffFormRest').value.trim()),
      hireDate: document.getElementById('staffFormHireDate').value.trim(),
    };
    state.staff.push(newStaff);
    updateStaffBar();
    renderStaffManagement();
    saveState();
    overlay.remove();
    showToast(`已添加人员：${name}`, 'success');
  };
}

function showEditStaffModal(idx) {
  const s = state.staff[idx];
  if (!s) return;
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `<div class="modal-box modal-form">
    <div class="modal-title">编辑人员</div>
    <div class="modal-form-body">
      <label class="form-label">姓名 <input type="text" id="staffFormName" class="form-input" value="${s.name}"></label>
      <label class="form-label">性别
        <select id="staffFormGender" class="form-input">
          <option value="男" ${s.gender==='男'?'selected':''}>男</option>
          <option value="女" ${s.gender==='女'?'selected':''}>女</option>
        </select>
      </label>
      <label class="form-label">用工性质 <input type="text" id="staffFormEmploymentType" class="form-input" value="${s.employmentType||''}"></label>
      <label class="form-label">职位 <input type="text" id="staffFormTitle" class="form-input" value="${s.title||''}"></label>
      <label class="form-label">工作岗位 <input type="text" id="staffFormPosition" class="form-input" value="${s.position||''}"></label>
      <label class="form-label">组别 <input type="text" id="staffFormGroup" class="form-input" value="${s.group||''}"></label>
      <label class="form-label">公休日 <input type="text" id="staffFormRest" class="form-input" value="${(Array.isArray(s.restDays) ? s.restDays : []).map(d => ['日','一','二','三','四','五','六'][d]).join(',')}" placeholder="如：一,三,五（星期几公休）"></label>
      <label class="form-label">入职日期 <input type="date" id="staffFormHireDate" class="form-input" value="${s.hireDate||''}"></label>
    </div>
    <div class="modal-actions">
      <button class="btn-action btn-back" id="modalCancel">取消</button>
      <button class="btn-action btn-confirm" id="modalConfirm">保存</button>
    </div>
  </div>`;
  document.body.appendChild(overlay);
  overlay.querySelector('#modalCancel').onclick = () => overlay.remove();
  overlay.addEventListener('click', e => { if (e.target === overlay) overlay.remove(); });
  overlay.querySelector('#modalConfirm').onclick = () => {
    const name = document.getElementById('staffFormName').value.trim();
    if (!name) { showToast('请输入姓名', 'error'); return; }
    state.staff[idx] = {
      name,
      gender: document.getElementById('staffFormGender').value,
      employmentType: document.getElementById('staffFormEmploymentType').value.trim(),
      title: document.getElementById('staffFormTitle').value.trim(),
      position: document.getElementById('staffFormPosition').value.trim(),
      group: document.getElementById('staffFormGroup').value.trim(),
      restDays: parseRestDays(document.getElementById('staffFormRest').value.trim()),
      hireDate: document.getElementById('staffFormHireDate').value.trim(),
    };
    updateStaffBar();
    renderStaffManagement();
    saveState();
    overlay.remove();
    showToast(`已更新人员：${name}`, 'success');
  };
}

function deleteStaff(idx) {
  const s = state.staff[idx];
  if (!s) return;
  showModal('删除人员', `确定要删除「${s.name}」吗？此操作不可撤回。`, '确认删除', () => {
    state.staff.splice(idx, 1);
    updateStaffBar();
    renderStaffManagement();
    saveState();
    showToast(`已删除人员：${s.name}`, 'info');
  });
}

function exportStaffList() {
  if (!state.staff.length) { showToast('暂无人员数据可导出', 'error'); return; }
  const rows = [['姓名', '性别', '用工性质', '职位', '工作岗位', '组别', '公休日(星期)', '入职日期']];
  const _wdn = ['日','一','二','三','四','五','六'];
  for (const s of state.staff) {
    rows.push([s.name, s.gender, s.employmentType || '', s.title || '', s.position || '', s.group || '', (Array.isArray(s.restDays) ? s.restDays : []).map(d => _wdn[d]).join(','), s.hireDate || '']);
  }
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [{wch:10},{wch:6},{wch:10},{wch:10},{wch:12},{wch:10},{wch:18},{wch:14}];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, '人员信息');
  XLSX.writeFile(wb, '人员名单.xlsx');
  showToast('人员名单已导出', 'success');
}

// ===== SHARE IMAGE GENERATION =====
function generateShareImage() {
  const t = state.activeTab;
  const s = state.schedules[t];
  if (!s) { showToast('当前没有排班数据，请先生成排班', 'error'); return; }

  const tabNames = { drink: '饮料机清洗', night: '晚间值班', taste: '试吃排班' };
  const ct = state.customTabs.find(c => c.id === t);
  const label = `${state.currentYear}年${state.currentMonth+1}月 ${tabNames[t] || (ct ? ct.name : '排班表')}`;

  const container = document.createElement('div');
  container.style.cssText = 'position:fixed;top:-9999px;left:-9999px;width:800px;padding:32px;background:#0F1117;color:#E8E9ED;font-family:"Noto Sans SC",sans-serif;font-size:14px;z-index:-1;';

  container.innerHTML = `
    <div style="text-align:center;margin-bottom:24px;">
      <div style="font-size:22px;font-weight:700;color:#E8C872;margin-bottom:6px;">${label}</div>
      <div style="font-size:12px;color:#5F6478;">智能排班助手 Auto Scheduling System</div>
    </div>
  `;

  let tableHtml = '';
  if (t === 'night') {
    tableHtml = '<table style="width:100%;border-collapse:collapse;"><thead><tr><th>日期</th><th>星期</th><th>男生值班</th><th>女生值班</th></tr></thead><tbody>';
    for (const i of s) {
      const dow = getDayOfWeek(state.currentYear,state.currentMonth,i.day);
      const dn = weekNames[dow]; const we = dow===0||dow===6;
      const mc = i.male && i.male.length ? i.male.map(m=>m.name).join(', ') : '公休';
      const fc = i.female && i.female.length ? i.female.map(f=>f.name).join(', ') : '公休';
      tableHtml += `<tr><td>${state.currentMonth+1}/${i.day}</td><td style="${we?'color:#E87272':''}">${dn}</td><td style="color:${i.male&&i.male.length?'#72A8E8':'#E87272'}">${mc}</td><td style="color:${i.female&&i.female.length?'#E872B8':'#E87272'}">${fc}</td></tr>`;
    }
    tableHtml += '</tbody></table>';
  } else {
    const count = (state.rules[t] && state.rules[t].dailyCount) || 1;
    let headers = '<th>日期</th><th>星期</th>';
    for (let n = 0; n < count; n++) headers += `<th>${getColumnName(t, n)}</th>`;
    tableHtml = `<table style="width:100%;border-collapse:collapse;"><thead><tr>${headers}</tr></thead><tbody>`;
    for (const i of s) {
      const dow = getDayOfWeek(state.currentYear,state.currentMonth,i.day);
      const dn = weekNames[dow]; const we = dow===0||dow===6;
      let cells = '';
      for (let n = 0; n < count; n++) {
        const a = i.assignments && i.assignments[n];
        if (a) cells += `<td style="color:#E8E9ED">${a.name}</td>`;
        else cells += `<td style="color:#E87272">公休</td>`;
      }
      tableHtml += `<tr><td>${state.currentMonth+1}/${i.day}</td><td style="${we?'color:#E87272':''}">${dn}</td>${cells}</tr>`;
    }
    tableHtml += '</tbody></table>';
  }

  const styledTable = tableHtml
    .replace(/<th>/g, '<th style="background:#1E2230;color:#9499A8;font-weight:500;padding:10px 12px;text-align:center;border-bottom:1px solid #2A2E3D;font-size:13px;">')
    .replace(/<td>/g, '<td style="padding:8px 12px;text-align:center;border-bottom:1px solid rgba(42,46,61,0.5);font-size:13px;">')
    .replace(/<td style="/g, '<td style="padding:8px 12px;text-align:center;border-bottom:1px solid rgba(42,46,61,0.5);font-size:13px;');

  container.innerHTML += `<div style="border:1px solid #2A2E3D;border-radius:10px;overflow:hidden;background:#181B24;">${styledTable}</div>`;
  container.innerHTML += `<div style="text-align:center;margin-top:16px;font-size:11px;color:#5F6478;">生成时间：${new Date().toLocaleString('zh-CN')}</div>`;

  document.body.appendChild(container);
  showToast('正在生成图片...', 'info');

  html2canvas(container, {
    backgroundColor: '#0F1117',
    scale: 2,
    useCORS: true,
    logging: false,
  }).then(canvas => {
    document.body.removeChild(container);
    const overlay = document.createElement('div');
    overlay.className = 'img-gen-overlay';
    const imgUrl = canvas.toDataURL('image/png');
    overlay.innerHTML = `<div class="img-gen-box">
      <div style="font-weight:700;font-size:1.05rem;color:var(--text-primary);margin-bottom:12px;">${label} — 分享图片</div>
      <img src="${imgUrl}" alt="排班表图片">
      <div class="img-gen-actions">
        <button class="btn-action btn-back" onclick="this.closest('.img-gen-overlay').remove()">关闭</button>
        <button class="btn-action btn-export" onclick="downloadShareImage(this)">下载图片</button>
      </div>
    </div>`;
    overlay.addEventListener('click', e => { if (e.target === overlay) overlay.remove(); });
    document.body.appendChild(overlay);
    overlay.querySelector('.btn-export').dataset.imgUrl = imgUrl;
    overlay.querySelector('.btn-export').dataset.filename = `${label}.png`;
    showToast('图片生成完成', 'success');
  }).catch(err => {
    document.body.removeChild(container);
    showToast('图片生成失败: ' + err.message, 'error');
  });
}

function downloadShareImage(btn) {
  const url = btn.dataset.imgUrl;
  const filename = btn.dataset.filename || '排班表.png';
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  showToast('图片已下载', 'success');
}

function generateHistoryShareImage(id) {
  const record = state.confirmed.find(r => r.id === id);
  if (!record) { showToast('未找到记录', 'error'); return; }
  const sub = state.historySubTab;
  const schedule = record.schedules[sub];
  if (!schedule) { showToast('该类型无排班数据', 'error'); return; }

  const tabNames = { drink: '饮料机清洗', night: '晚间值班', taste: '试吃排班' };
  const ct = state.customTabs.find(c => c.id === sub);
  const mn = ['1月','2月','3月','4月','5月','6月','7月','8月','9月','10月','11月','12月'];
  const label = `${record.year}年${mn[record.month]} ${tabNames[sub] || (ct ? ct.name : '排班表')} V${record.version}`;

  const container = document.createElement('div');
  container.style.cssText = 'position:fixed;top:-9999px;left:-9999px;width:800px;padding:32px;background:#0F1117;color:#E8E9ED;font-family:"Noto Sans SC",sans-serif;font-size:14px;z-index:-1;';

  container.innerHTML = `
    <div style="text-align:center;margin-bottom:24px;">
      <div style="font-size:22px;font-weight:700;color:#E8C872;margin-bottom:6px;">${label}</div>
      <div style="font-size:12px;color:#5F6478;">智能排班助手 Auto Scheduling System</div>
    </div>
  `;

  let tableHtml = '';
  if (sub === 'night') {
    tableHtml = '<table style="width:100%;border-collapse:collapse;"><thead><tr><th>日期</th><th>星期</th><th>男生值班</th><th>女生值班</th></tr></thead><tbody>';
    for (const i of schedule) {
      const dow = getDayOfWeek(record.year, record.month, i.day);
      const dn = weekNames[dow]; const we = dow===0||dow===6;
      const mc = (Array.isArray(i.male) && i.male.length) ? i.male.map(m=>m.name).join(', ') : (i.male?.name||'公休');
      const fc = (Array.isArray(i.female) && i.female.length) ? i.female.map(f=>f.name).join(', ') : (i.female?.name||'公休');
      tableHtml += `<tr><td>${record.month+1}/${i.day}</td><td style="${we?'color:#E87272':''}">${dn}</td><td style="color:${mc!=='公休'?'#72A8E8':'#E87272'}">${mc}</td><td style="color:${fc!=='公休'?'#E872B8':'#E87272'}">${fc}</td></tr>`;
    }
    tableHtml += '</tbody></table>';
  } else {
    const isMulti = schedule[0] && schedule[0].assignments;
    const count = isMulti ? (state.rules[sub]?.dailyCount || schedule[0].assignments.length || 1) : 1;
    let headers = '<th>日期</th><th>星期</th>';
    for (let n = 0; n < count; n++) headers += `<th>${getColumnName(sub, n)}</th>`;
    tableHtml = `<table style="width:100%;border-collapse:collapse;"><thead><tr>${headers}</tr></thead><tbody>`;
    for (const i of schedule) {
      const dow = getDayOfWeek(record.year, record.month, i.day);
      const dn = weekNames[dow]; const we = dow===0||dow===6;
      let cells = '';
      if (isMulti) {
        for (let n = 0; n < count; n++) {
          const a = i.assignments && i.assignments[n];
          if (a) cells += `<td style="color:#E8E9ED">${a.name}</td>`;
          else cells += `<td style="color:#E87272">公休</td>`;
        }
      } else {
        cells = i.name ? `<td style="color:#E8E9ED">${i.name}</td>` : `<td style="color:#E87272">公休</td>`;
      }
      tableHtml += `<tr><td>${record.month+1}/${i.day}</td><td style="${we?'color:#E87272':''}">${dn}</td>${cells}</tr>`;
    }
    tableHtml += '</tbody></table>';
  }

  const styledTable = tableHtml
    .replace(/<th>/g, '<th style="background:#1E2230;color:#9499A8;font-weight:500;padding:10px 12px;text-align:center;border-bottom:1px solid #2A2E3D;font-size:13px;">')
    .replace(/<td>/g, '<td style="padding:8px 12px;text-align:center;border-bottom:1px solid rgba(42,46,61,0.5);font-size:13px;">')
    .replace(/<td style="/g, '<td style="padding:8px 12px;text-align:center;border-bottom:1px solid rgba(42,46,61,0.5);font-size:13px;');

  container.innerHTML += `<div style="border:1px solid #2A2E3D;border-radius:10px;overflow:hidden;background:#181B24;">${styledTable}</div>`;
  container.innerHTML += `<div style="text-align:center;margin-top:16px;font-size:11px;color:#5F6478;">生成时间：${new Date().toLocaleString('zh-CN')}</div>`;

  document.body.appendChild(container);
  showToast('正在生成图片...', 'info');

  html2canvas(container, {
    backgroundColor: '#0F1117',
    scale: 2,
    useCORS: true,
    logging: false,
  }).then(canvas => {
    document.body.removeChild(container);
    const overlay = document.createElement('div');
    overlay.className = 'img-gen-overlay';
    const imgUrl = canvas.toDataURL('image/png');
    overlay.innerHTML = `<div class="img-gen-box">
      <div style="font-weight:700;font-size:1.05rem;color:var(--text-primary);margin-bottom:12px;">${label} — 分享图片</div>
      <img src="${imgUrl}" alt="排班表图片">
      <div class="img-gen-actions">
        <button class="btn-action btn-back" onclick="this.closest('.img-gen-overlay').remove()">关闭</button>
        <button class="btn-action btn-export" onclick="downloadShareImage(this)">下载图片</button>
      </div>
    </div>`;
    overlay.addEventListener('click', e => { if (e.target === overlay) overlay.remove(); });
    document.body.appendChild(overlay);
    overlay.querySelector('.btn-export').dataset.imgUrl = imgUrl;
    overlay.querySelector('.btn-export').dataset.filename = `${label}.png`;
    showToast('图片生成完成', 'success');
  }).catch(err => {
    document.body.removeChild(container);
    showToast('图片生成失败: ' + err.message, 'error');
  });
}

// ===== DASHBOARD =====
function renderDashboard() {
  const container = document.getElementById('dashboard-content');
  if (!container) return;

  if (!state.staff.length) {
    container.innerHTML = '<div class="empty-grid"><svg width="48" height="48" viewBox="0 0 48 48" fill="none" style="display:block;margin:0 auto 16px;opacity:.3"><rect x="6" y="10" width="36" height="30" rx="4" stroke="currentColor" stroke-width="2"/><path d="M6 18h36" stroke="currentColor" stroke-width="2"/></svg>暂无人员数据，请先导入人员</div>';
    return;
  }

  const total = state.staff.length;
  const males = state.staff.filter(s => s.gender === '男').length;
  const females = state.staff.filter(s => s.gender === '女').length;
  const groups = [...new Set(state.staff.map(s => s.group).filter(Boolean))];
  const positions = [...new Set(state.staff.map(s => s.position).filter(Boolean))];
  const empTypes = [...new Set(state.staff.map(s => s.employmentType).filter(Boolean))];
  const titles = [...new Set(state.staff.map(s => s.title).filter(Boolean))];

  const barColors = ['#E8C872','#72A8E8','#E872B8','#6ECB8B','#A78BFA','#E87272','#72C8E8','#C8E872'];

  let html = '';

  // === Overview Stats Cards ===
  html += '<div class="dash-section"><div class="dash-section-title"><span class="title-icon">&#128202;</span>总览</div>';
  html += '<div class="dashboard-stats-grid">';
  html += `<div class="dash-stat-card"><div class="stat-label">总人数</div><div class="stat-number">${total}</div></div>`;
  html += `<div class="dash-stat-card"><div class="stat-label">男</div><div class="stat-number" style="color:var(--info)">${males}</div><div class="stat-sub">${total ? (males/total*100).toFixed(1) : 0}%</div></div>`;
  html += `<div class="dash-stat-card"><div class="stat-label">女</div><div class="stat-number" style="color:#E872B8">${females}</div><div class="stat-sub">${total ? (females/total*100).toFixed(1) : 0}%</div></div>`;
  html += `<div class="dash-stat-card"><div class="stat-label">组别数</div><div class="stat-number" style="color:var(--purple)">${groups.length}</div><div class="stat-sub">${groups.join(' / ') || '无'}</div></div>`;
  html += `<div class="dash-stat-card"><div class="stat-label">岗位数</div><div class="stat-number" style="color:var(--success)">${positions.length}</div><div class="stat-sub">${positions.join(' / ') || '无'}</div></div>`;
  if (empTypes.length) html += `<div class="dash-stat-card"><div class="stat-label">用工性质</div><div class="stat-number">${empTypes.length}</div><div class="stat-sub">${empTypes.join(' / ')}</div></div>`;
  if (titles.length) html += `<div class="dash-stat-card"><div class="stat-label">职位类型</div><div class="stat-number">${titles.length}</div><div class="stat-sub">${titles.join(' / ')}</div></div>`;
  html += '</div></div>';

  // === Category Statistics ===
  const categories = [
    { key: 'gender', label: '性别分布' },
    { key: 'group', label: '组别分布' },
    { key: 'position', label: '岗位分布' },
    { key: 'employmentType', label: '用工性质分布' },
    { key: 'title', label: '职位分布' },
  ];

  // Add extra fields
  const knownKeys = new Set(['name','gender','group','position','employmentType','title','restDays','hireDate','_idx']);
  if (state.staff.length > 0) {
    for (const s of state.staff) {
      for (const k of Object.keys(s)) {
        if (!knownKeys.has(k) && !categories.some(c => c.key === k)) {
          categories.push({ key: k, label: k + '分布' });
        }
      }
    }
  }

  html += '<div class="dash-section"><div class="dash-section-title"><span class="title-icon">&#128203;</span>分类统计</div>';
  html += '<div class="dash-category-grid">';

  for (const cat of categories) {
    const counts = {};
    const membersByVal = {};
    state.staff.forEach(s => {
      const val = s[cat.key] || '未设置';
      counts[val] = (counts[val] || 0) + 1;
      if (!membersByVal[val]) membersByVal[val] = [];
      membersByVal[val].push(s);
    });
    const entries = Object.entries(counts).sort((a,b) => b[1] - a[1]);
    if (entries.length < 2 && !entries.some(e => e[0] !== '未设置')) continue;

    const catId = 'dash-cat-' + cat.key;
    html += `<div class="dash-category-card"><div class="cat-title">${cat.label}</div>`;
    entries.forEach(([val, count], i) => {
      const pct = (count / total * 100).toFixed(1);
      const color = barColors[i % barColors.length];
      const detailId = `${catId}-${i}`;
      const members = membersByVal[val] || [];
      html += `<div style="margin-bottom:8px;">`;
      html += `<div class="cat-expand-header" onclick="toggleCatDetail('${detailId}')" style="display:flex;justify-content:space-between;font-size:0.8rem;margin-bottom:3px;cursor:pointer;">`;
      html += `<span style="color:var(--text-secondary)">${val} <span class="cat-expand-arrow" id="arrow-${detailId}" style="font-size:0.65rem;margin-left:4px;color:var(--text-muted);transition:transform 0.2s;">&#9654;</span></span>`;
      html += `<span class="cat-count">${count}人 (${pct}%)</span></div>`;
      html += `<div class="cat-bar"><div class="cat-bar-fill" style="width:${pct}%;background:${color}"></div></div>`;
      html += `<div class="cat-detail-panel" id="${detailId}" style="display:none;margin-top:6px;padding:8px 10px;background:var(--bg-surface);border:1px solid var(--border);border-radius:var(--radius-sm);animation:panelIn 0.2s ease;">`;
      html += `<div class="cat-names" style="margin:0;">`;
      members.forEach(m => {
        const genderBadge = m.gender === '男' ? '<span class="gender-badge male" style="margin-left:4px;font-size:0.65rem;">男</span>' :
                            m.gender === '女' ? '<span class="gender-badge female" style="margin-left:4px;font-size:0.65rem;">女</span>' : '';
        html += `<span class="cat-name-tag" style="padding:3px 10px;">${m.name}${genderBadge}</span>`;
      });
      html += '</div></div>';
      html += `</div>`;
    });
    html += '</div>';
  }
  html += '</div></div>';

  // === Custom Analytics Area (Two-Level Grouping) ===
  const attrOptions = categories.map(c => `<option value="${c.key}">${c.label.replace('分布','')}</option>`).join('');
  html += '<div class="dash-section"><div class="dash-section-title"><span class="title-icon">&#128270;</span>自定义分析</div>';
  html += '<div class="dash-custom-area">';
  html += '<div class="dash-custom-header">';
  html += '<label>一级分组：</label>';
  html += `<select class="dash-custom-select" id="dashCustomAttr" onchange="renderCustomAnalytics()">${attrOptions}</select>`;
  html += '<label style="margin-left:16px;">二级分组：</label>';
  html += `<select class="dash-custom-select" id="dashCustomAttr2" onchange="renderCustomAnalytics()"><option value="">无</option>${attrOptions}</select>`;
  html += '</div>';
  html += '<div class="dash-custom-result" id="dashCustomResult"></div>';
  html += '</div></div>';

  container.innerHTML = html;

  // Render initial custom analytics
  renderCustomAnalytics();
}

function toggleCatDetail(id) {
  const panel = document.getElementById(id);
  const arrow = document.getElementById('arrow-' + id);
  if (!panel) return;
  const isOpen = panel.style.display !== 'none';
  panel.style.display = isOpen ? 'none' : 'block';
  if (arrow) arrow.style.transform = isOpen ? '' : 'rotate(90deg)';
}

function renderCustomAnalytics() {
  const select = document.getElementById('dashCustomAttr');
  const select2 = document.getElementById('dashCustomAttr2');
  const result = document.getElementById('dashCustomResult');
  if (!select || !result) return;

  const field = select.value;
  const field2 = select2 ? select2.value : '';
  const total = state.staff.length;
  if (!total) { result.innerHTML = ''; return; }

  // Group staff by the primary attribute
  const grouped = {};
  state.staff.forEach(s => {
    const val = s[field] || '未设置';
    if (!grouped[val]) grouped[val] = [];
    grouped[val].push(s);
  });

  const barColors = ['#E8C872','#72A8E8','#E872B8','#6ECB8B','#A78BFA','#E87272','#72C8E8','#C8E872'];
  const entries = Object.entries(grouped).sort((a,b) => b[1].length - a[1].length);

  let html = '<div class="dash-category-grid">';
  entries.forEach(([val, members], i) => {
    const count = members.length;
    const pct = (count / total * 100).toFixed(1);
    const color = barColors[i % barColors.length];
    html += `<div class="dash-category-card">`;
    html += `<div class="cat-title">${val} <span class="cat-count">${count}人 (${pct}%)</span></div>`;
    html += `<div class="cat-bar"><div class="cat-bar-fill" style="width:${pct}%;background:${color}"></div></div>`;

    // Two-level grouping: if field2 is set and different from field
    if (field2 && field2 !== field) {
      const subGrouped = {};
      members.forEach(m => {
        const sv = m[field2] || '未设置';
        if (!subGrouped[sv]) subGrouped[sv] = [];
        subGrouped[sv].push(m);
      });
      const subEntries = Object.entries(subGrouped).sort((a,b) => b[1].length - a[1].length);
      html += '<div style="margin-top:10px;">';
      subEntries.forEach(([sv, subMembers], si) => {
        const subColor = barColors[(i + si + 1) % barColors.length];
        const subPct = (subMembers.length / count * 100).toFixed(1);
        const subDetailId = `custom-sub-${i}-${si}`;
        html += `<div style="margin-bottom:8px;padding-left:8px;border-left:2px solid ${subColor};">`;
        html += `<div class="cat-expand-header" onclick="toggleCatDetail('${subDetailId}')" style="display:flex;justify-content:space-between;font-size:0.78rem;margin-bottom:3px;cursor:pointer;">`;
        html += `<span style="color:var(--text-secondary)">${sv} <span class="cat-expand-arrow" id="arrow-${subDetailId}" style="font-size:0.6rem;margin-left:3px;color:var(--text-muted);transition:transform 0.2s;">&#9654;</span></span>`;
        html += `<span style="font-family:var(--font-display);font-weight:600;color:${subColor};font-size:0.82rem;">${subMembers.length}人 (${subPct}%)</span></div>`;
        html += `<div class="cat-bar" style="height:4px;"><div class="cat-bar-fill" style="width:${subPct}%;background:${subColor};height:100%;"></div></div>`;
        html += `<div class="cat-detail-panel" id="${subDetailId}" style="display:none;margin-top:5px;padding:6px 8px;background:var(--bg-surface);border:1px solid var(--border);border-radius:var(--radius-sm);">`;
        html += `<div class="cat-names" style="margin:0;">`;
        subMembers.forEach(m => {
          const genderBadge = m.gender === '男' ? '<span class="gender-badge male" style="margin-left:4px;font-size:0.6rem;">男</span>' :
                              m.gender === '女' ? '<span class="gender-badge female" style="margin-left:4px;font-size:0.6rem;">女</span>' : '';
          html += `<span class="cat-name-tag" style="padding:2px 8px;">${m.name}${genderBadge}</span>`;
        });
        html += '</div></div></div>';
      });
      html += '</div>';
    } else {
      // Single level: show member names directly with expand
      const detailId = `custom-${i}`;
      html += `<div style="margin-top:6px;">`;
      html += `<div class="cat-expand-header" onclick="toggleCatDetail('${detailId}')" style="font-size:0.75rem;color:var(--text-muted);cursor:pointer;">`;
      html += `查看人员详情 <span class="cat-expand-arrow" id="arrow-${detailId}" style="font-size:0.6rem;margin-left:3px;transition:transform 0.2s;">&#9654;</span></div>`;
      html += `<div class="cat-detail-panel" id="${detailId}" style="display:none;margin-top:5px;padding:6px 8px;background:var(--bg-surface);border:1px solid var(--border);border-radius:var(--radius-sm);">`;
      html += `<div class="cat-names" style="margin:0;">`;
      members.forEach(m => {
        const genderBadge = m.gender === '男' ? '<span class="gender-badge male" style="margin-left:4px;font-size:0.6rem;">男</span>' :
                            m.gender === '女' ? '<span class="gender-badge female" style="margin-left:4px;font-size:0.6rem;">女</span>' : '';
        html += `<span class="cat-name-tag" style="padding:2px 8px;">${m.name}${genderBadge}</span>`;
      });
      html += '</div></div></div>';
    }

    html += '</div>';
  });
  html += '</div>';

  result.innerHTML = html;
}

// ===== HISTORY NIGHT SUB-TAB =====
function switchHistoryNightSubTab(tab) {
  state.historyNightSubTab = tab;
  renderHistoryDetail();
}

// ===== CUSTOM TABS (Feature 3) =====
function showAddTabModal() {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `<div class="modal-box modal-form">
    <div class="modal-title">新增排班类型</div>
    <div class="modal-form-body">
      <label class="form-label">排班名称 <input type="text" id="customTabName" class="form-input" placeholder="如：中午值班、大厅排班"></label>
      <label class="form-label">图标（可选） <input type="text" id="customTabIcon" class="form-input" placeholder="输入一个Emoji，如：☀️" maxlength="4" value="📋"></label>
    </div>
    <div class="modal-actions">
      <button class="btn-action btn-back" id="modalCancel">取消</button>
      <button class="btn-action btn-confirm" id="modalConfirm">创建</button>
    </div>
  </div>`;
  document.body.appendChild(overlay);
  overlay.querySelector('#modalCancel').onclick = () => overlay.remove();
  overlay.addEventListener('click', e => { if (e.target === overlay) overlay.remove(); });
  overlay.querySelector('#modalConfirm').onclick = () => {
    const name = document.getElementById('customTabName').value.trim();
    if (!name) { showToast('请输入排班名称', 'error'); return; }
    const icon = document.getElementById('customTabIcon').value.trim() || '📋';
    const id = 'custom_' + Date.now().toString(36);
    state.customTabs.push({ id, name, icon });
    state.rules[id] = {
      filterPositions: [], excludePositions: [], filterGenders: [],
      filterGroups: [], excludeGroups: [], dailyCount: 1,
      pattern: 'sequential', repeatRule: 'no-repeat',
      startGroup: '', startStaff: '', groupOrder: [], skipFirstCycleStaff: [], columnNames: [],
      shiftTypeCount: 1, shiftTypeNames: [], shiftTypes: [],
      colorMode: 'group',
      randomExcludeNextCycle: []
    };
    state.schedules[id] = null;
    state.lastMonthUsed[id] = [];
    rebuildCustomTabsUI();
    saveState();
    overlay.remove();
    showToast(`已创建排班类型：${name}`, 'success');
    switchTab(id);
  };
}

function rebuildCustomTabsUI() {
  document.querySelectorAll('.tab[data-tab^="custom_"]').forEach(el => el.remove());
  document.querySelectorAll('.panel[id^="panel-custom_"]').forEach(el => el.remove());

  const tabBar = document.querySelector('.tab-bar');
  const addBtn = document.getElementById('btnAddTab');
  const content = document.querySelector('.content');

  for (const ct of state.customTabs) {
    const btn = document.createElement('button');
    btn.className = 'tab';
    btn.dataset.tab = ct.id;
    btn.onclick = () => switchTab(ct.id);
    btn.innerHTML = `<span class="tab-icon">${ct.icon}</span>${ct.name}`;
    tabBar.insertBefore(btn, addBtn);

    const panel = document.createElement('div');
    panel.className = 'panel';
    panel.id = `panel-${ct.id}`;
    panel.innerHTML = `
      <div class="panel-info">
        <span class="info-badge">排班规则</span>
        <span class="rule-summary" id="rule-summary-${ct.id}">点击下方「排班规则设置」配置筛选条件和排班方式</span>
        <button class="btn-toggle-rules" onclick="toggleRulePanel('${ct.id}')">排班规则设置</button>
        <button class="btn-sm" onclick="addSubTab('${ct.id}')" style="margin-left:8px;">+ 子排班</button>
        <button class="btn-sm btn-del" onclick="deleteCustomTab('${ct.id}')" style="margin-left:8px;">删除此排班</button>
      </div>
      <div class="rule-panel" id="rule-panel-${ct.id}" style="display:none;"></div>
      <div class="sub-tab-bar" id="sub-tab-bar-${ct.id}" style="display:none;"></div>
      <div class="schedule-grid" id="grid-${ct.id}"></div>
    `;
    content.appendChild(panel);
  }
  // Re-init tab drag and sub-tab bars
  initTabDragDrop();
  renderTabArrows();
  initSubTabBars();
}

function deleteCustomTab(id) {
  const ct = state.customTabs.find(t => t.id === id);
  if (!ct) return;
  showModal('删除排班类型', `确定要删除「${ct.name}」排班吗？相关数据将被清除。`, '确认删除', () => {
    state.customTabs = state.customTabs.filter(t => t.id !== id);
    delete state.rules[id];
    delete state.schedules[id];
    delete state.lastMonthUsed[id];
    rebuildCustomTabsUI();
    saveState();
    switchTab('drink');
    showToast(`已删除排班类型：${ct.name}`, 'info');
  });
}

function renderCustomGrids() {
  for (const ct of state.customTabs) {
    renderCustomGrid(ct.id);
  }
}

function renderCustomGrid(tabId) {
  const gridEl = document.getElementById(`grid-${tabId}`);
  if (!gridEl) return;
  const s = state.schedules[tabId];
  if (!s) {
    gridEl.innerHTML = `<div class="empty-grid"><svg width="48" height="48" viewBox="0 0 48 48" fill="none" style="display:block;margin:0 auto 16px;opacity:.3"><rect x="6" y="10" width="36" height="30" rx="4" stroke="currentColor" stroke-width="2"/><path d="M6 18h36M16 10V6M32 10V6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>配置排班规则后，点击「生成排班」来生成排班表</div>`;
    return;
  }

  // Check if multi-type format
  if (s[0] && s[0].typeAssignments) {
    gridEl.innerHTML = renderMultiTypeGrid(tabId, s);
    enableDragDrop('grid-' + tabId);
    return;
  }

  const rules = state.rules[tabId];
  const dailyCount = rules ? rules.dailyCount : 1;
  let headers = '<th>日期</th><th>星期</th>';
  for (let i = 0; i < dailyCount; i++) headers += `<th>${getColumnName(tabId, i)}</th>`;
  headers += '<th>组别</th>';

  const currentMaxCycle = getMaxCycleFromSchedule(s);
  let h = '';
  if (state.showCycles) {
    const info = getTotalCycleInfo(tabId, s);
    if (info.totalCycles > 1) {
      h += `<div class="cycle-legend"><span class="cycle-legend-dot"></span>紫色高亮标记表示新一轮循环开始（含跨月，共 ${info.totalCycles} 轮）</div>`;
    }
  }
  h += `<table class="schedule-table"><thead><tr>${headers}</tr></thead><tbody>`;
  for (const i of s) {
    const dow = getDayOfWeek(state.currentYear, state.currentMonth, i.day);
    const dn = weekNames[dow]; const we = dow===0||dow===6;
    let cells = '';
    if (i.rest || !i.assignments || !i.assignments.length) {
      for (let n = 0; n < dailyCount; n++) cells += '<td><span class="rest-badge">公休</span></td>';
      cells += '<td>—</td>';
    } else {
      for (let n = 0; n < dailyCount; n++) {
        const a = i.assignments[n];
        if (a) {
          const hl = state.showCycles && shouldHighlightCycle(a.cycle || 0, 0);
          cells += `<td>${staffNameHtml(a, tabId, 'draggable="true" data-tab="'+tabId+'" data-day="'+i.day+'" data-slot="'+n+'"', hl)}</td>`;
        }
        else cells += '<td>—</td>';
      }
      cells += `<td>${i.assignments.map(a=>a?.group||'').filter(Boolean).join(', ')}</td>`;
    }
    h += `<tr><td><span class="day-num">${i.day}</span></td><td><span class="day-week" style="${we?'color:var(--danger)':''}">${dn}</span></td>${cells}</tr>`;
  }
  // Future months data
  h += renderFutureMonthRows(tabId, dailyCount, true, currentMaxCycle);
  h += '</tbody></table>';
  h += renderContinueButton(tabId);
  h += renderScheduleStats(s, tabId);
  gridEl.innerHTML = h;
  enableDragDrop('grid-' + tabId);
}

// ===== CONTINUE NEXT MONTH (Feature 4) =====
function continueNextMonth() {
  const t = state.activeTab;
  if (!state.schedules[t]) { showToast('请先生成当月排班', 'error'); return; }

  if (!state.futureMonthSchedules) state.futureMonthSchedules = {};
  if (!state.futureMonthSchedules[t]) state.futureMonthSchedules[t] = [];

  const existing = state.futureMonthSchedules[t];
  if (existing.length >= 4) {
    showToast('最多支持续排4个月', 'error');
    return;
  }

  // Determine which month to generate next
  let baseMonth, baseYear;
  if (existing.length > 0) {
    const last = existing[existing.length - 1];
    baseMonth = last.month;
    baseYear = last.year;
  } else {
    baseMonth = state.currentMonth;
    baseYear = state.currentYear;
  }
  let nextMonth = baseMonth + 1;
  let nextYear = baseYear;
  if (nextMonth > 11) { nextMonth = 0; nextYear++; }

  // Temporarily set to next month for generation
  const origYear = state.currentYear;
  const origMonth = state.currentMonth;
  state.currentYear = nextYear;
  state.currentMonth = nextMonth;

  let nextSchedule;
  if (t === 'night' && (state.rules.night.shiftTypeCount || 1) <= 1) {
    nextSchedule = generateNightScheduleNew(true);
  } else {
    nextSchedule = generateScheduleForTab(t, true);
  }

  // Restore
  state.currentYear = origYear;
  state.currentMonth = origMonth;

  existing.push({ year: nextYear, month: nextMonth, schedule: nextSchedule });
  state.showNextMonth = true;

  renderAllGrids();
  saveState();

  const mn = ['1月','2月','3月','4月','5月','6月','7月','8月','9月','10月','11月','12月'];
  const remainCount = 4 - existing.length;
  showToast(`已生成${nextYear}年${mn[nextMonth]}排班（还可续排${remainCount}个月）`, 'success');
}

// ===== DRAG & DROP FOR SCHEDULE ADJUSTMENT =====
let _dragData = null;

function handleDragStart(e) {
  const el = e.target.closest('.staff-name[draggable]');
  if (!el) return;
  _dragData = {
    tab: el.dataset.tab,
    day: parseInt(el.dataset.day),
    slot: parseInt(el.dataset.slot),
    gender: el.dataset.gender || null,
  };
  el.style.opacity = '0.4';
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', '');
}

function handleDragEnd(e) {
  const el = e.target.closest('.staff-name[draggable]');
  if (el) el.style.opacity = '1';
  document.querySelectorAll('.drag-over').forEach(td => td.classList.remove('drag-over'));
  _dragData = null;
}

function handleDragOver(e) {
  if (!_dragData) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
}

function handleDragEnter(e) {
  if (!_dragData) return;
  e.preventDefault();
  const td = e.target.closest('td');
  if (td) td.classList.add('drag-over');
}

function handleDragLeave(e) {
  const td = e.target.closest('td');
  if (td) td.classList.remove('drag-over');
}

function handleDrop(e) {
  e.preventDefault();
  const td = e.target.closest('td');
  if (td) td.classList.remove('drag-over');
  if (!_dragData) return;

  const targetEl = e.target.closest('.staff-name[draggable]');
  if (!targetEl) { _dragData = null; return; }

  const targetTab = targetEl.dataset.tab;
  const targetDay = parseInt(targetEl.dataset.day);
  const targetSlot = parseInt(targetEl.dataset.slot);
  const targetGender = targetEl.dataset.gender || null;

  if (_dragData.tab !== targetTab) { _dragData = null; return; }
  if (_dragData.day === targetDay && _dragData.slot === targetSlot && _dragData.gender === targetGender) { _dragData = null; return; }

  swapAssignments(_dragData.tab, _dragData.day, _dragData.slot, targetDay, targetSlot, _dragData.gender || targetGender);
  _dragData = null;
}

function swapAssignments(tab, day1, slot1, day2, slot2, gender) {
  const schedule = state.schedules[tab];
  if (!schedule) return;

  pushHistory();

  if (tab === 'night') {
    const g = gender;
    if (!g) return;
    const item1 = schedule.find(s => s.day === day1);
    const item2 = schedule.find(s => s.day === day2);
    if (!item1 || !item2 || !item1[g] || !item2[g]) return;
    const temp = item1[g][slot1];
    item1[g][slot1] = item2[g][slot2];
    item2[g][slot2] = temp;
  } else {
    const item1 = schedule.find(s => s.day === day1);
    const item2 = schedule.find(s => s.day === day2);
    if (!item1 || !item2 || !item1.assignments || !item2.assignments) return;
    const temp = item1.assignments[slot1];
    item1.assignments[slot1] = item2.assignments[slot2];
    item2.assignments[slot2] = temp;
    item1.rest = !item1.assignments.some(a => a);
    item2.rest = !item2.assignments.some(a => a);
  }

  renderAllGrids();
  saveState();
  showToast('排班位置已调整', 'success');
}

function enableDragDrop(gridId) {
  const grid = document.getElementById(gridId);
  if (!grid) return;
  grid.addEventListener('dragstart', handleDragStart);
  grid.addEventListener('dragend', handleDragEnd);
  grid.addEventListener('dragover', handleDragOver);
  grid.addEventListener('dragenter', handleDragEnter);
  grid.addEventListener('dragleave', handleDragLeave);
  grid.addEventListener('drop', handleDrop);
}

// ===== FIX 4: TAB DRAG-TO-REORDER =====
let _tabDragData = null;

function initTabDragDrop() {
  const tabBar = document.querySelector('.tab-bar');
  if (!tabBar) return;
  const tabs = tabBar.querySelectorAll('.tab:not(.tab-add)');
  tabs.forEach(tab => {
    tab.setAttribute('draggable', 'true');
    tab.addEventListener('dragstart', handleTabDragStart);
    tab.addEventListener('dragover', handleTabDragOver);
    tab.addEventListener('dragenter', handleTabDragEnter);
    tab.addEventListener('dragleave', handleTabDragLeave);
    tab.addEventListener('drop', handleTabDrop);
    tab.addEventListener('dragend', handleTabDragEnd);
  });
  // Initialize tabOrder if empty
  if (!state.tabOrder || !state.tabOrder.length) {
    state.tabOrder = Array.from(tabs).map(t => t.dataset.tab);
  }
}

function handleTabDragStart(e) {
  _tabDragData = e.currentTarget.dataset.tab;
  e.currentTarget.classList.add('dragging');
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', '');
}

function handleTabDragOver(e) {
  if (!_tabDragData) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
}

function handleTabDragEnter(e) {
  if (!_tabDragData) return;
  e.preventDefault();
  const tab = e.currentTarget;
  if (tab.dataset.tab !== _tabDragData) {
    tab.classList.add('tab-drag-over');
  }
}

function handleTabDragLeave(e) {
  e.currentTarget.classList.remove('tab-drag-over');
}

function handleTabDrop(e) {
  e.preventDefault();
  e.currentTarget.classList.remove('tab-drag-over');
  if (!_tabDragData) return;
  const targetTab = e.currentTarget.dataset.tab;
  if (targetTab === _tabDragData) return;

  // Reorder in state.tabOrder
  const fromIdx = state.tabOrder.indexOf(_tabDragData);
  const toIdx = state.tabOrder.indexOf(targetTab);
  if (fromIdx === -1 || toIdx === -1) return;

  state.tabOrder.splice(fromIdx, 1);
  state.tabOrder.splice(toIdx, 0, _tabDragData);

  reorderTabs();
  saveState();
}

function handleTabDragEnd(e) {
  e.currentTarget.classList.remove('dragging');
  document.querySelectorAll('.tab-drag-over').forEach(t => t.classList.remove('tab-drag-over'));
  _tabDragData = null;
}

function reorderTabs() {
  const tabBar = document.querySelector('.tab-bar');
  if (!tabBar || !state.tabOrder.length) return;
  const addBtn = document.getElementById('btnAddTab');
  const tabEls = {};
  tabBar.querySelectorAll('.tab:not(.tab-add)').forEach(el => {
    tabEls[el.dataset.tab] = el;
  });
  // Reinsert tabs in order
  for (const tabId of state.tabOrder) {
    if (tabEls[tabId]) {
      tabBar.insertBefore(tabEls[tabId], addBtn);
    }
  }
}

// Move tab left or right by arrow click
function moveTab(tabId, direction) {
  if (!state.tabOrder || !state.tabOrder.length) {
    const tabBar = document.querySelector('.tab-bar');
    if (tabBar) {
      state.tabOrder = Array.from(tabBar.querySelectorAll('.tab:not(.tab-add)')).map(t => t.dataset.tab);
    }
  }
  const idx = state.tabOrder.indexOf(tabId);
  if (idx === -1) return;
  const newIdx = idx + direction;
  if (newIdx < 0 || newIdx >= state.tabOrder.length) return;
  // Swap
  [state.tabOrder[idx], state.tabOrder[newIdx]] = [state.tabOrder[newIdx], state.tabOrder[idx]];
  reorderTabs();
  saveState();
  // Re-render arrows to update disabled states
  renderTabArrows();
}
window.moveTab = moveTab;

function renderTabArrows() {
  const tabBar = document.querySelector('.tab-bar');
  if (!tabBar) return;
  // Ensure tabOrder is initialized
  if (!state.tabOrder || !state.tabOrder.length) {
    state.tabOrder = Array.from(tabBar.querySelectorAll('.tab:not(.tab-add)')).map(t => t.dataset.tab);
  }
  // Remove existing controls (both old arrows and new controls)
  tabBar.querySelectorAll('.tab-arrow-group').forEach(el => el.remove());
  tabBar.querySelectorAll('.tab-controls').forEach(el => el.remove());

  const tabs = tabBar.querySelectorAll('.tab:not(.tab-add)');
  tabs.forEach(tab => {
    const tabId = tab.dataset.tab;

    const idx = state.tabOrder.indexOf(tabId);
    const isFirst = idx === 0;
    const isLast = idx === state.tabOrder.length - 1;

    // Determine if this tab can be deleted (schedule tabs only, not staff/dashboard/history)
    const canDelete = (tabId === 'drink' || tabId === 'night' || tabId === 'taste' || tabId.startsWith('custom_'));

    // Create controls group using <span> elements (not <button>) to avoid nested-button issues
    const controls = document.createElement('span');
    controls.className = 'tab-controls';

    const leftArr = document.createElement('span');
    leftArr.className = 'tab-ctrl-btn' + (isFirst ? ' disabled' : '');
    leftArr.title = '左移';
    leftArr.innerHTML = '&#9664;';
    if (!isFirst) {
      leftArr.addEventListener('click', function(e) { e.stopPropagation(); e.preventDefault(); moveTab(tabId, -1); });
    }

    const rightArr = document.createElement('span');
    rightArr.className = 'tab-ctrl-btn' + (isLast ? ' disabled' : '');
    rightArr.title = '右移';
    rightArr.innerHTML = '&#9654;';
    if (!isLast) {
      rightArr.addEventListener('click', function(e) { e.stopPropagation(); e.preventDefault(); moveTab(tabId, 1); });
    }

    controls.appendChild(leftArr);
    controls.appendChild(rightArr);

    if (canDelete) {
      const closeBtn = document.createElement('span');
      closeBtn.className = 'tab-ctrl-btn tab-close-btn';
      closeBtn.title = '删除排班';
      closeBtn.innerHTML = '&times;';
      closeBtn.addEventListener('click', function(e) { e.stopPropagation(); e.preventDefault(); deleteTabDirect(tabId); });
      controls.appendChild(closeBtn);
    }

    tab.appendChild(controls);
  });
}
window.renderTabArrows = renderTabArrows;

// Direct delete from tab close button
function deleteTabDirect(tabId) {
  const label = getTabLabel(tabId);
  const isDefault = ['drink', 'night', 'taste'].includes(tabId);
  const isCustom = tabId.startsWith('custom_');
  if (!isDefault && !isCustom) return;

  showModal('删除排班类型', `确定要删除「${label}」排班类型吗？所有排班数据和规则将被清除。`, '确认删除', () => {
    if (isCustom) {
      state.customTabs = state.customTabs.filter(c => c.id !== tabId);
      delete state.rules[tabId];
      delete state.schedules[tabId];
      delete state.lastMonthUsed[tabId];
      delete state.lastQueuePos[tabId];
      if (state.futureMonthSchedules) delete state.futureMonthSchedules[tabId];
      if (state.nextMonthSchedules) delete state.nextMonthSchedules[tabId];
      rebuildCustomTabsUI();
    } else {
      state.hiddenTabs = state.hiddenTabs || [];
      if (!state.hiddenTabs.includes(tabId)) state.hiddenTabs.push(tabId);
      state.schedules[tabId] = null;
      if (state.futureMonthSchedules) delete state.futureMonthSchedules[tabId];
      if (state.nextMonthSchedules) delete state.nextMonthSchedules[tabId];
      const tabBtn = document.querySelector(`.tab[data-tab="${tabId}"]`);
      if (tabBtn) tabBtn.style.display = 'none';
      const panel = document.getElementById(`panel-${tabId}`);
      if (panel) panel.classList.remove('active');
    }
    // Remove from tabOrder
    if (state.tabOrder) {
      state.tabOrder = state.tabOrder.filter(t => t !== tabId);
    }
    saveState();
    const firstVisible = getFirstVisibleTab();
    if (firstVisible) switchTab(firstVisible);
    renderTabArrows();
    showToast(`已删除排班类型：${label}`, 'info');
  });
}
window.deleteTabDirect = deleteTabDirect;

function initSubTabBars() {
  const scheduleTabs = ['drink', 'taste'];
  for (const ct of state.customTabs) scheduleTabs.push(ct.id);
  for (const tab of scheduleTabs) {
    renderSubTabBar(tab);
  }
}

function renderSubTabBar(parentTab) {
  const panel = document.getElementById(`panel-${parentTab}`);
  if (!panel) return;
  const data = state.subTabData[parentTab];
  if (!data || !data.subTabs || !data.subTabs.length) {
    // Remove sub-tab bar if exists
    const existing = panel.querySelector('.sub-tab-bar');
    if (existing) existing.style.display = 'none';
    return;
  }

  let bar = panel.querySelector('.sub-tab-bar');
  if (!bar) {
    bar = document.createElement('div');
    bar.className = 'sub-tab-bar';
    bar.id = `sub-tab-bar-${parentTab}`;
    // Insert after rule-panel
    const rulePanel = panel.querySelector('.rule-panel');
    if (rulePanel) rulePanel.after(bar);
    else panel.appendChild(bar);
  }
  bar.style.display = 'flex';

  const active = data.activeSubTab || 'main';
  let html = `<button class="night-sub-tab ${active==='main'?'active':''}" onclick="switchSubTab('${parentTab}','main')">主排班</button>`;
  for (const sub of data.subTabs) {
    html += `<button class="night-sub-tab ${active===sub.id?'active':''}" onclick="switchSubTab('${parentTab}','${sub.id}')">${sub.name}</button>`;
    html += `<button class="btn-sm btn-del" onclick="deleteSubTab('${parentTab}','${sub.id}')" style="margin-left:-4px;margin-right:8px;padding:2px 6px;font-size:0.65rem;" title="删除子排班">x</button>`;
  }
  html += `<button class="btn-sm" onclick="addSubTab('${parentTab}')" style="margin-left:8px;">+ 添加子排班</button>`;
  bar.innerHTML = html;
}

function addSubTab(parentTab) {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `<div class="modal-box modal-form">
    <div class="modal-title">添加子排班</div>
    <div class="modal-form-body">
      <label class="form-label">子排班名称 <input type="text" id="subTabNameInput" class="form-input" placeholder="如：午宴试吃"></label>
    </div>
    <div class="modal-actions">
      <button class="btn-action btn-back" id="modalCancel">取消</button>
      <button class="btn-action btn-confirm" id="modalConfirm">创建</button>
    </div>
  </div>`;
  document.body.appendChild(overlay);
  overlay.querySelector('#modalCancel').onclick = () => overlay.remove();
  overlay.addEventListener('click', e => { if (e.target === overlay) overlay.remove(); });
  overlay.querySelector('#modalConfirm').onclick = () => {
    const name = document.getElementById('subTabNameInput').value.trim();
    if (!name) { showToast('请输入子排班名称', 'error'); return; }
    const subId = 'sub_' + Date.now().toString(36);

    if (!state.subTabData[parentTab]) {
      state.subTabData[parentTab] = { subTabs: [], activeSubTab: 'main' };
    }
    state.subTabData[parentTab].subTabs.push({ id: subId, name: name });
    state.subTabData[parentTab].activeSubTab = subId;

    // Create rules for this sub-tab
    const parentRules = state.rules[parentTab] || {};
    state.rules[parentTab + '.' + subId] = {
      filterPositions: [], excludePositions: [], filterGenders: [],
      filterGroups: [], excludeGroups: [], dailyCount: 1,
      pattern: 'sequential', repeatRule: 'no-repeat',
      startGroup: '', startStaff: '', groupOrder: [], skipFirstCycleStaff: [], columnNames: []
    };
    state.schedules[parentTab + '.' + subId] = null;

    renderSubTabBar(parentTab);
    renderSubTabGrid(parentTab, subId);
    saveState();
    overlay.remove();
    showToast(`已创建子排班：${name}`, 'success');
  };
}

function deleteSubTab(parentTab, subId) {
  const data = state.subTabData[parentTab];
  if (!data) return;
  const sub = data.subTabs.find(s => s.id === subId);
  if (!sub) return;
  showModal('删除子排班', `确定要删除「${sub.name}」子排班吗？`, '确认删除', () => {
    data.subTabs = data.subTabs.filter(s => s.id !== subId);
    if (data.activeSubTab === subId) data.activeSubTab = 'main';
    delete state.rules[parentTab + '.' + subId];
    delete state.schedules[parentTab + '.' + subId];
    if (!data.subTabs.length) delete state.subTabData[parentTab];
    renderSubTabBar(parentTab);
    switchSubTab(parentTab, 'main');
    saveState();
    showToast('子排班已删除', 'info');
  });
}

function switchSubTab(parentTab, subId) {
  if (!state.subTabData[parentTab]) {
    state.subTabData[parentTab] = { subTabs: [], activeSubTab: 'main' };
  }
  state.subTabData[parentTab].activeSubTab = subId;
  renderSubTabBar(parentTab);

  // Show/hide grids
  const panel = document.getElementById(`panel-${parentTab}`);
  if (!panel) return;
  const mainGrid = panel.querySelector(`#grid-${parentTab}`);
  const subGrids = panel.querySelectorAll(`[id^="grid-${parentTab}-sub_"]`);

  if (subId === 'main') {
    if (mainGrid) mainGrid.style.display = '';
    subGrids.forEach(g => g.style.display = 'none');
  } else {
    if (mainGrid) mainGrid.style.display = 'none';
    subGrids.forEach(g => g.style.display = 'none');
    let subGrid = document.getElementById(`grid-${parentTab}-${subId}`);
    if (!subGrid) {
      subGrid = document.createElement('div');
      subGrid.className = 'schedule-grid';
      subGrid.id = `grid-${parentTab}-${subId}`;
      panel.appendChild(subGrid);
    }
    subGrid.style.display = '';
    renderSubTabGrid(parentTab, subId);
  }
}

function renderSubTabGrid(parentTab, subId) {
  const gridEl = document.getElementById(`grid-${parentTab}-${subId}`);
  if (!gridEl) return;
  const schedKey = parentTab + '.' + subId;
  const s = state.schedules[schedKey];
  if (!s) {
    gridEl.innerHTML = `<div class="empty-grid"><svg width="48" height="48" viewBox="0 0 48 48" fill="none" style="display:block;margin:0 auto 16px;opacity:.3"><rect x="6" y="10" width="36" height="30" rx="4" stroke="currentColor" stroke-width="2"/><path d="M6 18h36M16 10V6M32 10V6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>点击「生成排班」来生成此子排班表</div>`;
    return;
  }

  const rules = state.rules[schedKey];
  const dailyCount = rules ? rules.dailyCount : 1;
  let headers = '<th>日期</th><th>星期</th>';
  for (let i = 0; i < dailyCount; i++) headers += `<th>${getColumnName(schedKey, i)}</th>`;
  headers += '<th>组别</th>';

  let h = `<table class="schedule-table"><thead><tr>${headers}</tr></thead><tbody>`;
  for (const i of s) {
    const dow = getDayOfWeek(state.currentYear, state.currentMonth, i.day);
    const dn = weekNames[dow]; const we = dow===0||dow===6;
    let cells = '';
    if (i.rest || !i.assignments || !i.assignments.length) {
      for (let n = 0; n < dailyCount; n++) cells += '<td><span class="rest-badge">公休</span></td>';
      cells += '<td>—</td>';
    } else {
      for (let n = 0; n < dailyCount; n++) {
        const a = i.assignments[n];
        if (a) cells += `<td>${staffNameHtml(a, parentTab)}</td>`;
        else cells += '<td>—</td>';
      }
      cells += `<td>${i.assignments.map(a=>a?.group||'').filter(Boolean).join(', ')}</td>`;
    }
    h += `<tr><td><span class="day-num">${i.day}</span></td><td><span class="day-week" style="${we?'color:var(--danger)':''}">${dn}</span></td>${cells}</tr>`;
  }
  h += '</tbody></table>';
  gridEl.innerHTML = h;
}

function generateSubTabSchedule(parentTab, subId) {
  const schedKey = parentTab + '.' + subId;
  const rules = state.rules[schedKey];
  if (!rules) return null;
  const eligible = getEligibleByRules(schedKey);
  if (!eligible.length) return null;

  const days = getDaysInMonth(state.currentYear, state.currentMonth);
  const dailyCount = rules.dailyCount;

  if (rules.pattern === 'sequential') {
    return generateSequentialSchedule(eligible, schedKey, days, dailyCount, rules, false);
  }
  // Random pattern
  const queue = shuffle(eligible);
  const schedule = [];
  let pending = [...queue];
  let cycleNum = 0;

  for (let d = 1; d <= days; d++) {
    const dayAssignments = [];

    for (let n = 0; n < dailyCount; n++) {
      if (!pending.length) {
        pending = shuffle([...eligible]);
        cycleNum++;
      }
      let assigned = null;
      for (let t = 0; t < pending.length; t++) {
        const candidate = pending[t];
        if (!isRestDay(candidate, d) && !dayAssignments.some(a => a.name === candidate.name)) {
          assigned = pending.splice(t, 1)[0];
          break;
        }
      }
      if (!assigned) {
        const fallback = eligible.filter(s => !isRestDay(s, d) && !dayAssignments.some(a => a.name === s.name));
        if (fallback.length) assigned = fallback[Math.floor(Math.random() * fallback.length)];
      }
      if (assigned) {
        dayAssignments.push({ name: assigned.name, group: assigned.group, gender: assigned.gender, cycle: cycleNum });
      }
    }
    schedule.push({ day: d, assignments: dayAssignments, rest: dayAssignments.length === 0 });
  }
  return schedule;
}
