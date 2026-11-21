/**
 * Expense Tracker Frontend Logic
 */

// State
let currentDate = new Date();
let expenses = []; // Will hold the data fetched from API

document.addEventListener('DOMContentLoaded', () => {
    init();
});

function init() {
    console.log("Expense Tracker Initializing...");

    // Check if API_URL is set
    if (typeof API_URL !== 'undefined' && API_URL.includes("https://script.google.com")) {
        loadData();
    } else {
        console.warn("API_URL not set yet. Waiting for configuration.");
        // Hide loading immediately if no API configured
        document.getElementById('loadingOverlay').classList.add('hidden');
        renderList();
    }

    setupEventListeners();
}

function setupEventListeners() {
    // Navigation
    document.querySelectorAll('.nav-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            switchTab(e.target.dataset.tab);
        });
    });

    // Month Selector
    document.getElementById('prevMonth').addEventListener('click', () => {
        currentDate.setMonth(currentDate.getMonth() - 1);
        renderList();
        if (typeof renderCalendar === 'function') renderCalendar();
        if (typeof clearCalendarDetails === 'function') clearCalendarDetails();
    });

    document.getElementById('nextMonth').addEventListener('click', () => {
        currentDate.setMonth(currentDate.getMonth() + 1);
        renderList();
        if (typeof renderCalendar === 'function') renderCalendar();
        if (typeof clearCalendarDetails === 'function') clearCalendarDetails();
    });

    // Modals (removed)

    // Delegate: year chip clicks in vendor list (single listener)
    document.getElementById('vendorList').addEventListener('click', (e) => {
        const btn = e.target.closest('.year-chip[data-vendor][data-year]');
        if (!btn) return;
        const card = btn.closest('.vendor-card');
        const detailsDiv = card ? card.querySelector('.vendor-details') : null;
        if (detailsDiv) toggleVendorDetails(e, btn.dataset.vendor, btn.dataset.year, detailsDiv);
    });
}

function switchTab(tabId) {
    // Update Nav
    document.querySelectorAll('.nav-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.tab === tabId);
    });

    // Update View
    document.querySelectorAll('.view').forEach(view => {
        view.classList.toggle('active', view.id === tabId);
        view.classList.toggle('hidden', view.id !== tabId);
    });

    // Toggle month selector
    const monthSelector = document.getElementById('sharedMonthSelector');
    if (monthSelector) {
        if (tabId === 'calendar' || tabId === 'list' || tabId === 'stats') {
            monthSelector.classList.remove('hidden');
        } else {
            monthSelector.classList.add('hidden');
        }
    }

    // Update aria-selected for tabs
    document.querySelectorAll('.nav-btn[role="tab"]').forEach(btn => {
        btn.setAttribute('aria-selected', btn.dataset.tab === tabId ? 'true' : 'false');
    });
}

async function loadData() {
    const overlay = document.getElementById('loadingOverlay');
    overlay.classList.remove('hidden');
    console.log("Fetching data...");

    try {
        expenses = await api.getExpenses();
        console.log("Loaded expenses:", expenses);

        if (expenses.length > 0) {
            // Sort by date desc
            expenses.sort((a, b) => new Date(b.date) - new Date(a.date));
            // Jump to the month of the most recent expense
            currentDate = new Date(expenses[0].date);
        } else {
            alert("불러온 데이터가 없습니다.");
        }

        renderCalendar();
        renderList();
        renderVendors();
        renderStats();
    } catch (e) {
        console.error(e);
        alert("데이터를 불러오는데 실패했습니다: " + e.message);
    } finally {
        overlay.classList.add('hidden');
    }
}

function renderList() {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();

    // Update Header Label
    document.getElementById('currentMonthLabel').textContent = `${year}. ${(month + 1).toString().padStart(2, '0')}`;

    const grid = document.getElementById('expenseListGrid');
    grid.innerHTML = '';

    // Filter relevant expenses for this month
    const monthlyExpenses = expenses.filter(e => {
        const eDate = new Date(e.date);
        return eDate.getFullYear() === year && eDate.getMonth() === month;
    });

    // Group by Date
    const grouped = {};
    monthlyExpenses.forEach(e => {
        const dateStr = e.date.substring(0, 10);
        if (!grouped[dateStr]) grouped[dateStr] = [];
        grouped[dateStr].push(e);
    });

    // Sort dates descending
    const sortedDates = Object.keys(grouped).sort((a, b) => new Date(b) - new Date(a));

    if (sortedDates.length === 0) {
        grid.innerHTML = `<div class="empty-state">이 달의 지출 내역이 없습니다.</div>`;
    } else {
        sortedDates.forEach(dateStr => {
            const dateObj = new Date(dateStr);
            const days = ['일', '월', '화', '수', '목', '금', '토'];
            const dayOfWeek = days[dateObj.getDay()];

            // Calculate daily total
            const dailyTotal = grouped[dateStr].reduce((sum, e) => sum + Number(e.amount), 0);

            const groupCard = document.createElement('div');
            groupCard.className = 'date-group-card';

            const dateHeader = document.createElement('div');
            dateHeader.className = 'list-date-header';
            dateHeader.innerHTML = `
                <span>${dateObj.getDate()}일 (${dayOfWeek})</span>
                <span class="daily-total">${formatCurrency(dailyTotal)}</span>
            `;
            groupCard.appendChild(dateHeader);

            const itemList = document.createElement('ul');
            itemList.className = 'expense-list';

            // Reuse .expense-item from CSS
            grouped[dateStr].forEach(exp => {
                const li = document.createElement('li');
                li.className = 'expense-item';
                li.innerHTML = `
                    <div class="item-info">
                        <span class="item-vendor">${escapeHtml(exp.vendor)}</span>
                        <span class="item-desc">${escapeHtml(exp.content)}</span>
                    </div>
                    <div class="item-right">
                        <span class="item-amount">${formatCurrency(exp.amount)}</span>
                    </div>
                `;
                itemList.appendChild(li);
            });
            groupCard.appendChild(itemList);
            grid.appendChild(groupCard);
        });
    }

    // Monthly Total & Previous Month Comparison
    const monthlyTotal = monthlyExpenses.reduce((sum, e) => sum + Number(e.amount), 0);
    document.getElementById('monthlyTotal').textContent = formatCurrency(monthlyTotal);

    const statsTotalEl = document.getElementById('statsMonthlyTotal');
    if (statsTotalEl) statsTotalEl.textContent = formatCurrency(monthlyTotal);

    const calendarTotalEl = document.getElementById('calendarMonthlyTotal');
    if (calendarTotalEl) calendarTotalEl.textContent = formatCurrency(monthlyTotal);

    const prevDate = new Date(year, month - 1, 1);
    const prevTotal = expenses
        .filter(e => {
            const eDate = new Date(e.date);
            return eDate.getFullYear() === prevDate.getFullYear() && eDate.getMonth() === prevDate.getMonth();
        })
        .reduce((sum, e) => sum + Number(e.amount), 0);

    updateDeltaBadge(document.getElementById('monthlyDelta'), monthlyTotal, prevTotal);
    updateDeltaBadge(document.getElementById('statsMonthlyDelta'), monthlyTotal, prevTotal);
    updateDeltaBadge(document.getElementById('calendarMonthlyDelta'), monthlyTotal, prevTotal);
}

function updateDeltaBadge(el, currentTotal, prevTotal) {
    if (!el) return;
    el.classList.remove('hidden', 'up', 'down', 'neutral');

    if (prevTotal === 0 && currentTotal === 0) {
        el.classList.add('hidden');
        return;
    }
    if (prevTotal === 0) {
        el.textContent = '전월 내역 없음';
        el.classList.add('neutral');
        return;
    }

    const diff = currentTotal - prevTotal;
    const pct = Math.abs((diff / prevTotal) * 100).toFixed(1);
    if (diff > 0) {
        el.textContent = `${pct}% ▲`;
        el.classList.add('up');
    } else if (diff < 0) {
        el.textContent = `${pct}% ▼`;
        el.classList.add('down');
    } else {
        el.textContent = '동일';
        el.classList.add('neutral');
    }
}




function clearCalendarDetails() {
    const detailsContainer = document.getElementById('calendarDetails');
    if (detailsContainer) {
        detailsContainer.innerHTML = `<div class="empty-state">날짜를 선택하면 거래 내역이 표시됩니다.</div>`;
    }
}

// Korean Public Holidays (Fixed Solar + Lunar/Substitute Holidays 2023-2028)
const KR_FIXED_HOLIDAYS = new Set([
    '01-01', // 신정
    '03-01', // 삼일절
    '05-05', // 어린이날
    '06-06', // 현충일
    '08-15', // 광복절
    '10-03', // 개천절
    '10-09', // 한글날
    '12-25', // 성탄절
]);

const KR_VARIABLE_HOLIDAYS = new Set([
    // 2023
    '2023-01-21', '2023-01-22', '2023-01-23', '2023-01-24',
    '2023-05-27', '2023-05-29',
    '2023-09-28', '2023-09-29', '2023-09-30', '2023-10-02',
    // 2024
    '2024-02-09', '2024-02-10', '2024-02-11', '2024-02-12',
    '2024-04-10', '2024-05-06', '2024-05-15',
    '2024-09-16', '2024-09-17', '2024-09-18', '2024-10-01',
    // 2025
    '2025-01-27', '2025-01-28', '2025-01-29', '2025-01-30',
    '2025-03-03', '2025-05-05', '2025-05-06',
    '2025-10-05', '2025-10-06', '2025-10-07', '2025-10-08',
    // 2026
    '2026-02-16', '2026-02-17', '2026-02-18',
    '2026-03-02', '2026-05-24', '2026-05-25', '2026-06-03',
    '2026-08-17', '2026-09-24', '2026-09-25', '2026-09-26', '2026-10-05',
    // 2027
    '2027-02-06', '2027-02-07', '2027-02-08', '2027-02-09',
    '2027-05-13', '2027-08-16',
    '2027-09-14', '2027-09-15', '2027-09-16', '2027-10-04', '2027-10-11', '2027-12-27',
    // 2028
    '2028-01-26', '2028-01-27', '2028-01-28',
    '2028-04-12', '2028-05-02',
    '2028-10-02', '2028-10-03', '2028-10-04', '2028-10-05',
]);

function isKoreanHoliday(dateStr) {
    return KR_FIXED_HOLIDAYS.has(dateStr.slice(5)) || KR_VARIABLE_HOLIDAYS.has(dateStr);
}

function renderCalendar() {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();

    const grid = document.getElementById('calendarGrid');
    if (!grid) return;
    grid.innerHTML = '';

    // Headers
    const days = ['일', '월', '화', '수', '목', '금', '토'];
    days.forEach((day, index) => {
        const header = document.createElement('div');
        header.className = `calendar-header-cell ${index === 0 ? 'sun' : index === 6 ? 'sat' : ''}`;
        header.textContent = day;
        grid.appendChild(header);
    });

    // First day of month
    const firstDay = new Date(year, month, 1).getDay();
    // Days in month
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    // Empty cells before start
    for (let i = 0; i < firstDay; i++) {
        const cell = document.createElement('div');
        cell.className = 'calendar-cell empty';
        grid.appendChild(cell);
    }

    // Filter relevant expenses for this month
    const monthlyExpenses = expenses.filter(e => {
        const eDate = new Date(e.date);
        return eDate.getFullYear() === year && eDate.getMonth() === month;
    });

    // Group by Date for quick lookup (unique vendors per date)
    const grouped = {};
    monthlyExpenses.forEach(e => {
        const dateStr = e.date.substring(0, 10);
        if (!grouped[dateStr]) grouped[dateStr] = new Set();
        grouped[dateStr].add(e.vendor);
    });

    const today = new Date();
    const todayStr = `${today.getFullYear()}-${(today.getMonth() + 1).toString().padStart(2, '0')}-${today.getDate().toString().padStart(2, '0')}`;

    // Days cells
    for (let day = 1; day <= daysInMonth; day++) {
        const cell = document.createElement('div');
        cell.className = 'calendar-cell';
        
        const dateStr = `${year}-${(month + 1).toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
        cell.dataset.date = dateStr;
        if (dateStr === todayStr) cell.classList.add('today');
        if (isKoreanHoliday(dateStr)) cell.classList.add('holiday');

        const dateEl = document.createElement('div');
        dateEl.className = 'calendar-date';
        dateEl.textContent = day;
        cell.appendChild(dateEl);

        // Add vendors if any (limit to 2 chips + "+N" badge for balanced row heights)
        if (grouped[dateStr]) {
            const vendorList = Array.from(grouped[dateStr]);
            const maxVisible = 2;
            vendorList.slice(0, maxVisible).forEach(vendor => {
                const vTag = document.createElement('div');
                vTag.className = 'calendar-vendor-text';
                vTag.textContent = vendor;
                cell.appendChild(vTag);
            });
            if (vendorList.length > maxVisible) {
                const moreTag = document.createElement('div');
                moreTag.className = 'calendar-vendor-more';
                moreTag.textContent = `+${vendorList.length - maxVisible}`;
                cell.appendChild(moreTag);
            }
        }

        cell.addEventListener('click', () => {
            // Remove active class from all cells
            document.querySelectorAll('.calendar-cell').forEach(c => c.classList.remove('active'));
            cell.classList.add('active');
            renderCalendarDetails(dateStr);
        });

        grid.appendChild(cell);
    }
}

function renderCalendarDetails(dateStr) {
    const detailsContainer = document.getElementById('calendarDetails');
    if (!detailsContainer) return;

    const dailyExpenses = expenses.filter(e => e.date.substring(0, 10) === dateStr);

    if (dailyExpenses.length === 0) {
        detailsContainer.innerHTML = `<div class="empty-state">선택한 날짜에 거래 내역이 없습니다.</div>`;
        return;
    }

    // Display them similarly to list view
    const dateObj = new Date(dateStr);
    const days = ['일', '월', '화', '수', '목', '금', '토'];
    const dayOfWeek = days[dateObj.getDay()];
    const dailyTotal = dailyExpenses.reduce((sum, e) => sum + Number(e.amount), 0);

    detailsContainer.innerHTML = `
        <div class="date-group-card">
            <div class="list-date-header">
                <span>${dateObj.getDate()}일 (${dayOfWeek})</span>
                <span class="daily-total">${formatCurrency(dailyTotal)}</span>
            </div>
            <ul class="expense-list">
                ${dailyExpenses.map(exp => `
                    <li class="expense-item">
                        <div class="item-info">
                            <span class="item-vendor">${escapeHtml(exp.vendor)}</span>
                            <span class="item-desc">${escapeHtml(exp.content)}</span>
                        </div>
                        <div class="item-right">
                            <span class="item-amount">${formatCurrency(exp.amount)}</span>
                        </div>
                    </li>
                `).join('')}
            </ul>
        </div>
    `;
}

// Format numbers as currency
function formatCurrency(amount) {
    return new Intl.NumberFormat('ko-KR').format(amount) + '원';
}

// Format date for display (YYYY.MM.DD)
function formatDateKor(dateStr) {
    if (!dateStr || dateStr.length < 10) return dateStr;
    return dateStr.replace(/-/g, '.');
}

function renderVendors() {
    const list = document.getElementById('vendorList');
    list.innerHTML = '';

    // Group by Vendor
    const vendors = {};
    expenses.forEach(e => {
        if (!vendors[e.vendor]) vendors[e.vendor] = [];
        vendors[e.vendor].push(e);
    });

    const vendorNames = Object.keys(vendors).sort();
    if (vendorNames.length === 0) {
        list.innerHTML = `<div class="vendor-list-empty">거래처 데이터가 없습니다.<br>Google 시트에서 데이터를 불러온 후 다시 시도해 주세요.</div>`;
        return;
    }

    vendorNames.forEach(vendorName => {
        const vendorExpenses = vendors[vendorName];

        // Group by Year
        const byYear = {};
        vendorExpenses.forEach(e => {
            const y = new Date(e.date).getFullYear();
            if (!byYear[y]) byYear[y] = { total: 0, list: [] };
            byYear[y].total += Number(e.amount);
            byYear[y].list.push(e);
        });

        // Create Card
        const card = document.createElement('div');
        card.className = 'vendor-card';

        // Create Swiper for Years
        let swiperHTML = '';
        Object.keys(byYear).sort((a, b) => b - a).forEach(year => {
            swiperHTML += `
                <button type="button" class="year-chip" data-vendor="${escapeAttr(vendorName)}" data-year="${escapeAttr(year)}">
                    ${year}년: ${formatCurrency(byYear[year].total)}
                </button>
            `;
        });

        // Compute lifetime total for this vendor
        const lifetimeTotal = vendorExpenses.reduce((sum, exp) => sum + Number(exp.amount), 0);

        card.innerHTML = `
            <div class="vendor-header">
                <span class="vendor-name">${escapeHtml(vendorName)}</span>
                <span class="vendor-total">${formatCurrency(lifetimeTotal)}</span>
            </div>
            <div class="year-swiper">
                ${swiperHTML}
            </div>
            <div class="vendor-details hidden" data-vendor="${escapeAttr(vendorName)}">
                <!-- Details will be populated here -->
            </div>
        `;

        list.appendChild(card);
    });
}

function escapeAttr(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML.replace(/"/g, '&quot;');
}

function escapeHtml(str) {
    if (str == null) return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

window.toggleVendorDetails = (event, vendorName, year, detailsDiv) => {
    if (event) event.stopPropagation();
    if (!detailsDiv) return;

    const card = detailsDiv.closest('.vendor-card');
    if (card) {
        card.querySelectorAll('.year-chip').forEach(chip => chip.classList.remove('active'));
    }

    // If it's already open for the same year, close it
    if (!detailsDiv.classList.contains('hidden') && detailsDiv.dataset.currentYear === year) {
        detailsDiv.classList.add('hidden');
        detailsDiv.dataset.currentYear = '';
        return;
    }

    if (event && event.target) {
        const activeBtn = event.target.closest('.year-chip');
        if (activeBtn) activeBtn.classList.add('active');
    }

    const relevantExpenses = expenses.filter(e =>
        e.vendor === vendorName && new Date(e.date).getFullYear().toString() === year
    ).sort((a, b) => new Date(b.date) - new Date(a.date)); // Descending date

    let detailsHTML = '';
    relevantExpenses.forEach(exp => {
        const dateLabel = formatDateKor(exp.date.substring(0, 10));
        detailsHTML += `
            <div class="vendor-detail-item">
                <span class="vendor-detail-date">${dateLabel}</span>
                <span class="vendor-detail-amount">${formatCurrency(exp.amount)}</span>
            </div>
        `;
    });

    detailsDiv.innerHTML = detailsHTML;
    detailsDiv.classList.remove('hidden');
    detailsDiv.dataset.currentYear = year;
}

let monthlyChart = null;
let vendorChart = null;


// Helper for dynamic colors (Modern Fintech Blue-Indigo Scale)
function getColorForValue(value, max) {
    if (value === 0) return '#E2E8F0';

    const ratio = max > 0 ? value / max : 0;
    // Soft sky blue (low) -> Deep royal blue/indigo (high)
    const hue = Math.round(212 + ratio * 22);
    const lightness = Math.round(74 - ratio * 24);
    return `hsl(${hue}, 82%, ${lightness}%)`;
}

function renderStats() {
    const ctxM = document.getElementById('monthlyChart').getContext('2d');
    const ctxV = document.getElementById('vendorChart').getContext('2d');

    // 1. Monthly Trend
    const monthlyData = {};
    expenses.forEach(e => {
        const key = e.date.substring(0, 7); // YYYY-MM
        if (!monthlyData[key]) monthlyData[key] = 0;
        monthlyData[key] += Number(e.amount);
    });

    // Generate last 12 months based on latest data or today
    let latestDate = new Date();
    if (expenses.length > 0) {
        // expenses sorted desc
        latestDate = new Date(expenses[0].date);
    }

    const last12Months = [];
    for (let i = 11; i >= 0; i--) {
        const d = new Date(latestDate.getFullYear(), latestDate.getMonth() - i, 1);
        const year = d.getFullYear();
        const month = (d.getMonth() + 1).toString().padStart(2, '0');
        last12Months.push(`${year}-${month}`);
    }

    const formattedMonths = last12Months.map(m => m.substring(2).replace('-', '.'));
    const chartData = last12Months.map(m => monthlyData[m] || 0);

    if (monthlyChart) monthlyChart.destroy();
    monthlyChart = new Chart(ctxM, {
        type: 'bar',
        data: {
            labels: formattedMonths,
            datasets: [{
                label: '월별 지출',
                data: chartData,
                backgroundColor: function (context) {
                    const chart = context.chart;
                    const { ctx, chartArea } = chart;
                    if (!chartArea) {
                        return null;
                    }
                    // Find max value in dataset to normalize
                    const values = chart.data.datasets[0].data;
                    const max = Math.max(...values);
                    return getColorForValue(context.raw, max);
                },
                borderRadius: 6,
                borderSkipped: false
            }]
        },
        options: {
            indexAxis: 'y', // X-axis: Amount, Y-axis: Month
            plugins: {
                legend: { display: false } // Hide label
            },
            scales: {
                x: {
                    beginAtZero: true,
                    grid: { color: '#f0f0f0' },
                    ticks: {
                        callback: function (value) {
                            if (value === 0) return '0';
                            return (value / 10000) + '만';
                        }
                    }
                },
                y: {
                    grid: { display: false },
                    ticks: { autoSkip: false } // Force show all months
                }
            },
            maintainAspectRatio: false // Allow resizing
        }
    });

    // 2. Vendor Average (Simple average per transaction or monthly average?) 
    // Req: "Monthly average per vendor"
    // Valid Months count per vendor? Or just Total / Total Months?
    // Let's do Total Amount / Number of unique months involved for that vendor.

    const vendorStats = {}; // { vendor: { total: 0, months: Set() } }
    expenses.forEach(e => {
        if (!vendorStats[e.vendor]) vendorStats[e.vendor] = { total: 0, months: new Set() };
        vendorStats[e.vendor].total += Number(e.amount);
        vendorStats[e.vendor].months.add(e.date.substring(0, 7));
    });

    const vendorLabelsRaw = Object.keys(vendorStats);
    let vendorDataArray = vendorLabelsRaw.map(v => {
        const count = vendorStats[v].months.size || 1;
        return {
            label: v,
            value: vendorStats[v].total / count
        };
    });

    // Sort by value descending
    vendorDataArray.sort((a, b) => b.value - a.value);

    const vendorLabels = vendorDataArray.map(d => d.label);
    const vendorAvgs = vendorDataArray.map(d => d.value);

    if (vendorChart) vendorChart.destroy();
    vendorChart = new Chart(ctxV, {
        type: 'bar', // or 'pie'
        data: {
            labels: vendorLabels,
            datasets: [{
                label: '월평균 지출',
                data: vendorAvgs,
                backgroundColor: function (context) {
                    const chart = context.chart;
                    const { ctx, chartArea } = chart;
                    if (!chartArea) {
                        return null;
                    }
                    const values = chart.data.datasets[0].data;
                    const max = Math.max(...values);
                    return getColorForValue(context.raw, max);
                },
                borderRadius: 6,
                borderSkipped: false
            }]
        },
        options: {
            indexAxis: 'y',
            plugins: {
                legend: { display: false } // Hide label
            },
            scales: {
                x: {
                    beginAtZero: true,
                    grid: { color: '#f0f0f0' },
                    ticks: {
                        callback: function (value) {
                            if (value === 0) return '0';
                            return (value / 10000) + '만';
                        }
                    }
                },
                y: {
                    grid: { display: false },
                    ticks: { autoSkip: false } // Force show all vendors
                }
            },
            maintainAspectRatio: false
        }
    });


    // 3. Category Average
    const categoryStats = {};
    expenses.forEach(e => {
        const cat = e.category || '기타';
        if (!categoryStats[cat]) categoryStats[cat] = { total: 0, months: new Set() };
        categoryStats[cat].total += Number(e.amount);
        categoryStats[cat].months.add(e.date.substring(0, 7));
    });

    const categoryLabelsRaw = Object.keys(categoryStats);
    let categoryDataArray = categoryLabelsRaw.map(c => {
        const count = categoryStats[c].months.size || 1;
        return {
            label: c,
            value: categoryStats[c].total / count
        };
    });

    // Sort by value descending
    categoryDataArray.sort((a, b) => b.value - a.value);

    const categoryLabels = categoryDataArray.map(d => d.label);
    const categoryAvgs = categoryDataArray.map(d => d.value);

    // Assuming categoryChart is global or on window like others
    if (window.categoryChart instanceof Chart) window.categoryChart.destroy();

    // Get context safely
    const ctxC = document.getElementById('categoryChart').getContext('2d');

    window.categoryChart = new Chart(ctxC, {
        type: 'bar',
        data: {
            labels: categoryLabels,
            datasets: [{
                label: '월평균 지출',
                data: categoryAvgs,
                backgroundColor: function (context) {
                    const chart = context.chart;
                    const { ctx, chartArea } = chart;
                    if (!chartArea) {
                        return null;
                    }
                    const values = chart.data.datasets[0].data;
                    const max = Math.max(...values);
                    return getColorForValue(context.raw, max);
                },
                borderRadius: 6,
                borderSkipped: false
            }]
        },
        options: {
            indexAxis: 'y',
            plugins: {
                legend: { display: false }
            },
            scales: {
                x: {
                    beginAtZero: true,
                    grid: { color: '#f0f0f0' },
                    ticks: {
                        callback: function (value) {
                            if (value === 0) return '0';
                            return (value / 10000) + '만';
                        }
                    }
                },
                y: {
                    grid: { display: false },
                    ticks: { autoSkip: false }
                }
            },
            maintainAspectRatio: false
        }
    });
}
