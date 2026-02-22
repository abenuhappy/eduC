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
    });

    document.getElementById('nextMonth').addEventListener('click', () => {
        currentDate.setMonth(currentDate.getMonth() + 1);
        renderList();
    });

    // Modals
    document.querySelectorAll('.close-modal').forEach(btn => {
        btn.addEventListener('click', () => {
            btn.closest('.modal').classList.add('hidden');
        });
    });

    // FAB Removed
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
        grid.innerHTML = `<div style="text-align: center; color: #888; padding: 2rem;">이 달의 지출 내역이 없습니다.</div>`;
    } else {
        sortedDates.forEach(dateStr => {
            const dateObj = new Date(dateStr);
            const days = ['일', '월', '화', '수', '목', '금', '토'];
            const dayOfWeek = days[dateObj.getDay()];

            // Calculate daily total
            const dailyTotal = grouped[dateStr].reduce((sum, e) => sum + Number(e.amount), 0);

            const dateHeader = document.createElement('div');
            dateHeader.className = 'list-date-header';
            dateHeader.innerHTML = `
                <span>${dateObj.getDate()}일 (${dayOfWeek})</span>
                <span class="daily-total">${formatCurrency(dailyTotal)}</span>
            `;
            grid.appendChild(dateHeader);

            const itemList = document.createElement('ul');
            itemList.className = 'expense-list';

            // Reuse .expense-item from CSS
            grouped[dateStr].forEach(exp => {
                const li = document.createElement('li');
                li.className = 'expense-item';
                li.innerHTML = `
                    <div class="item-info">
                        <span class="item-vendor">${exp.vendor}</span>
                        <span class="item-desc">${exp.content}</span>
                    </div>
                    <div class="item-right">
                        <span class="item-amount">${formatCurrency(exp.amount)}</span>
                    </div>
                `;
                itemList.appendChild(li);
            });
            grid.appendChild(itemList);
        });
    }

    // Monthly Total
    const monthlyTotal = monthlyExpenses.reduce((sum, e) => sum + Number(e.amount), 0);
    document.getElementById('monthlyTotal').textContent = formatCurrency(monthlyTotal);

    // Update Stats tab summary as well
    const statsTotalEl = document.getElementById('statsMonthlyTotal');
    if (statsTotalEl) statsTotalEl.textContent = formatCurrency(monthlyTotal);
}




// Format numbers as currency
function formatCurrency(amount) {
    return new Intl.NumberFormat('ko-KR').format(amount) + '원';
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

    Object.keys(vendors).sort().forEach(vendorName => {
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
        Object.keys(byYear).sort((a, b) => b - a).forEach(year => { // Descending years
            swiperHTML += `
                <button class="year-chip" onclick="toggleVendorDetails(event, '${vendorName}', '${year}')">
                    ${year}년: ${formatCurrency(byYear[year].total)}
                </button>
            `;
        });

        // Compute lifetime total for this vendor
        const lifetimeTotal = vendorExpenses.reduce((sum, exp) => sum + Number(exp.amount), 0);

        card.innerHTML = `
            <div class="vendor-header">
                <span class="vendor-name">${vendorName}</span>
                <span class="vendor-total">${formatCurrency(lifetimeTotal)}</span>
            </div>
            <div class="year-swiper" id="years-${vendorName}">
                ${swiperHTML}
            </div>
            <div id="details-${vendorName}" class="vendor-details hidden">
                <!-- Details will be populated here -->
            </div>
        `;

        list.appendChild(card);
    });
}

window.toggleVendorDetails = (event, vendorName, year) => {
    event.stopPropagation();

    const detailsDiv = document.getElementById(`details-${vendorName}`);

    // If it's already open for the same year, close it
    if (!detailsDiv.classList.contains('hidden') && detailsDiv.dataset.currentYear === year) {
        detailsDiv.classList.add('hidden');
        detailsDiv.dataset.currentYear = '';
        return;
    }

    const relevantExpenses = expenses.filter(e =>
        e.vendor === vendorName && new Date(e.date).getFullYear().toString() === year
    ).sort((a, b) => new Date(b.date) - new Date(a.date)); // Descending date

    let detailsHTML = '';
    relevantExpenses.forEach(exp => {
        detailsHTML += `
            <div class="vendor-detail-item">
                <span class="vendor-detail-date">${exp.date.substring(0, 10)}</span>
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


// Helper for dynamic colors
function getColorForValue(value, max) {
    if (value === 0) return '#e0e0e0'; // Gray for zero

    // Calculate ratio (0 to 1)
    const ratio = max > 0 ? value / max : 0;

    // Interpolate between Green (low) and Red (high)
    // Low (0.0): #4CAF50 (Green) -> High (1.0): #FF5252 (Red)
    // We can use HSL for smoother transition.
    // Green is approx 120deg, Red is 0deg.
    // Let's vary Hue from 120 (Green) down to 0 (Red).

    const hue = ((1 - ratio) * 100 + 200).toString(10); // From 200 (Blue, low expense) to 300 (Purple, high expense)
    return `hsl(${hue}, 80%, 65%)`;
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
