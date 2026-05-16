let doctors = [];
let currentSchedule = {}; // { day: { colIndex: doctorId } }
let currentYear = 2026;
let currentMonth = 4; // май (0-11)
let dragSourceType = null;
let dragData = null;

const dayColumns = [
    "Дневная (ответственный)", "Ночная (ответственный)",
    "Дневная (второй)", "Ночная (второй)",
    "Дневная (третий)", "Ночная (третий)",
    "Дневная (приёмное)", "Ночная (приёмное)"
];

// Оптимизация рендеринга таблицы
function renderScheduleOptimized() {
    const daysInMonth = getDaysInMonth(currentYear, currentMonth);
    const thead = document.getElementById('tableHeader');
    const tbody = document.getElementById('tableBody');
    
    // Используем DocumentFragment для批量 вставки
    const fragment = document.createDocumentFragment();
    
    // Header
    thead.innerHTML = '<tr><th style="width: 45px;">День</th>';
    dayColumns.forEach(col => thead.innerHTML += `<th style="min-width: 85px;">${col}</th>`);
    thead.innerHTML += '</tr>';
    
    for (let day = 1; day <= daysInMonth; day++) {
        const row = document.createElement('tr');
        const dayCell = document.createElement('td');
        dayCell.textContent = day;
        dayCell.style.fontWeight = 'bold';
        dayCell.style.backgroundColor = '#f1f5f9';
        dayCell.style.position = 'sticky';
        dayCell.style.left = '0';
        dayCell.style.zIndex = '2';
        row.appendChild(dayCell);
        
        for (let col = 0; col < 8; col++) {
            const cell = document.createElement('td');
            cell.className = 'schedule-cell';
            cell.setAttribute('data-day', day);
            cell.setAttribute('data-col', col);
            
            const doctorId = currentSchedule[day]?.[col];
            const doctor = doctors.find(d => d.id === doctorId);
            if (doctor) {
                const slot = document.createElement('div');
                slot.className = 'slot-card';
                slot.style.backgroundColor = doctor.color;
                slot.textContent = doctor.full_name;
                slot.draggable = true;
                slot.setAttribute('data-day', day);
                slot.setAttribute('data-col', col);
                slot.setAttribute('data-doctor-id', doctor.id);
                
                slot.addEventListener('dragstart', (e) => {
                    dragSourceType = 'slot';
                    dragData = { day, col, doctorId: doctor.id };
                    e.dataTransfer.setData('text/plain', `slot:${day}:${col}`);
                    slot.classList.add('dragging');
                });
                slot.addEventListener('dragend', (e) => {
                    slot.classList.remove('dragging');
                    dragSourceType = null;
                });
                
                slot.addEventListener('dblclick', async (e) => {
                    e.stopPropagation();
                    if (confirm(`Удалить ${doctor.full_name} из ячейки?`)) {
                        await deleteAssignment(day, col);
                    }
                });
                
                slot.addEventListener('mouseenter', (e) => {
                    highlightDoctorRows(doctor.id, doctor.color);
                });
                
                slot.addEventListener('mouseleave', (e) => {
                    clearHighlight();
                });
                
                cell.appendChild(slot);
            } else {
                const placeholder = document.createElement('div');
                placeholder.style.height = '100%';
                placeholder.style.minHeight = '36px';
                cell.appendChild(placeholder);
            }
            
            cell.addEventListener('dragover', (e) => e.preventDefault());
            cell.addEventListener('drop', async (e) => {
                e.preventDefault();
                const targetDay = parseInt(cell.dataset.day);
                const targetCol = parseInt(cell.dataset.col);
                
                if (dragSourceType === 'doctor') {
                    await saveAssignment(targetDay, targetCol, dragData.doctorId);
                } else if (dragSourceType === 'slot') {
                    const sourceDay = dragData.day;
                    const sourceCol = dragData.col;
                    const sourceDoctorId = dragData.doctorId;
                    const targetDoctorId = currentSchedule[targetDay]?.[targetCol] || null;
                    
                    if (targetDoctorId === sourceDoctorId) return;
                    
                    if (targetDoctorId) {
                        await saveAssignment(sourceDay, sourceCol, targetDoctorId);
                    } else {
                        await saveAssignment(sourceDay, sourceCol, null);
                    }
                    await saveAssignment(targetDay, targetCol, sourceDoctorId);
                }
                await loadSchedule();
            });
            
            row.appendChild(cell);
        }
        fragment.appendChild(row);
    }
    
    tbody.innerHTML = '';
    tbody.appendChild(fragment);
}

// Замените вызов renderSchedule на renderScheduleOptimized в loadSchedule
async function loadSchedule() {
    const res = await fetch(`/api/schedule?year=${currentYear}&month=${currentMonth+1}`);
    currentSchedule = await res.json();
    renderScheduleOptimized(); // Используем оптимизированную версию
    calculateWorkload();
}

function getDaysInMonth(year, month) {
    return new Date(year, month + 1, 0).getDate();
}

async function loadDoctors() {
    const res = await fetch('/api/doctors');
    doctors = await res.json();
    renderDoctorsList();
    renderSchedule();
}

function renderDoctorsList() {
    const container = document.getElementById('doctorsList');
    container.innerHTML = '';
    doctors.forEach(doc => {
        const card = document.createElement('div');
        card.className = 'doctor-card';
        card.style.backgroundColor = doc.color;
        card.draggable = true;
        card.setAttribute('data-doctor-id', doc.id);
        card.innerHTML = `
            <span>${doc.full_name} (${doc.role || 'врач'})</span>
            <button class="delete-doctor" data-id="${doc.id}">✖</button>
        `;
        card.addEventListener('dragstart', (e) => {
            dragSourceType = 'doctor';
            dragData = { doctorId: doc.id };
            e.dataTransfer.setData('text/plain', `doctor:${doc.id}`);
            card.classList.add('dragging');
        });
        card.addEventListener('dragend', (e) => {
            card.classList.remove('dragging');
            dragSourceType = null;
        });
        container.appendChild(card);
    });
    document.querySelectorAll('.delete-doctor').forEach(btn => {
        btn.addEventListener('click', async (e) => {
            e.stopPropagation();
            const id = parseInt(btn.dataset.id);
            await fetch(`/api/doctors/${id}`, { method: 'DELETE' });
            await loadDoctors();
            await loadSchedule();
        });
    });
}

async function loadSchedule() {
    const res = await fetch(`/api/schedule?year=${currentYear}&month=${currentMonth+1}`);
    currentSchedule = await res.json();
    renderSchedule();
    calculateWorkload();
}

async function saveAssignment(day, col, doctorId) {
    const res = await fetch('/api/schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            year: currentYear,
            month: currentMonth + 1,
            day, column_index: col,
            doctor_id: doctorId
        })
    });
    return res.ok;
}

async function deleteAssignment(day, col) {
    await saveAssignment(day, col, null);
    await loadSchedule();
}

function renderSchedule() {
    const daysInMonth = getDaysInMonth(currentYear, currentMonth);
    const thead = document.getElementById('tableHeader');
    const tbody = document.getElementById('tableBody');
    
    // Header
    thead.innerHTML = '<tr><th>День</th><th>Первый в день</th><th>Первый в ночь</th><th>Второй в день</th><th>Второй в ночь</th><th>Третий в день</th><th>Третий в ночь</th><th>ПП день</th><th>ПП ночь</th></tr>';

//    dayColumns.forEach(col => thead.innerHTML += `<th>${col}</th>`);
//    thead.innerHTML += '</tr>';
    
    tbody.innerHTML = '';
    for (let day = 1; day <= daysInMonth; day++) {
        const row = document.createElement('tr');
        const dayCell = document.createElement('td');
        dayCell.textContent = day;
        dayCell.style.fontWeight = 'bold';
        dayCell.style.backgroundColor = '#f1f5f9';
        row.appendChild(dayCell);
        
        for (let col = 0; col < 8; col++) {
            const cell = document.createElement('td');
            cell.className = 'schedule-cell';
            cell.setAttribute('data-day', day);
            cell.setAttribute('data-col', col);
            
            const doctorId = currentSchedule[day]?.[col];
            const doctor = doctors.find(d => d.id === doctorId);
if (doctor) {
    const slot = document.createElement('div');
    slot.className = 'slot-card';
    slot.style.backgroundColor = doctor.color;
    slot.textContent = doctor.full_name;
    slot.draggable = true;
    slot.setAttribute('data-day', day);
    slot.setAttribute('data-col', col);
    slot.setAttribute('data-doctor-id', doctor.id);
    slot.setAttribute('data-doctor-name', doctor.full_name);
    
    // Drag and drop
    slot.addEventListener('dragstart', (e) => {
        dragSourceType = 'slot';
        dragData = { day, col, doctorId: doctor.id };
        e.dataTransfer.setData('text/plain', `slot:${day}:${col}`);
        slot.classList.add('dragging');
    });
    slot.addEventListener('dragend', (e) => {
        slot.classList.remove('dragging');
        dragSourceType = null;
    });
    
    // Двойной клик для удаления плашки
    slot.addEventListener('dblclick', async (e) => {
        e.stopPropagation();
        if (confirm(`Удалить ${doctor.full_name} из ячейки?`)) {
            await deleteAssignment(day, col);
        }
    });
    
    // НАВЕДЕНИЕ: подсветка всех строк с этим врачом
    slot.addEventListener('mouseenter', (e) => {
        const doctorId = doctor.id;
        highlightDoctorRows(doctorId, doctor.color);
    });
    
    slot.addEventListener('mouseleave', (e) => {
        clearHighlight();
    });
    
    cell.appendChild(slot);
}
else {
                // Пустая ячейка - показываем плейсхолдер для drop
                const placeholder = document.createElement('div');
                placeholder.style.height = '100%';
                placeholder.style.minHeight = '50px';
                cell.appendChild(placeholder);
            }
            
            // Drop target для ячейки
            cell.addEventListener('dragover', (e) => e.preventDefault());
            cell.addEventListener('drop', async (e) => {
                e.preventDefault();
                const targetDay = parseInt(cell.dataset.day);
                const targetCol = parseInt(cell.dataset.col);
                
                if (dragSourceType === 'doctor') {
                    // Перетаскивание из списка врачей
                    await saveAssignment(targetDay, targetCol, dragData.doctorId);
                } else if (dragSourceType === 'slot') {
                    const sourceDay = dragData.day;
                    const sourceCol = dragData.col;
                    const sourceDoctorId = dragData.doctorId;
                    
                    const targetDoctorId = currentSchedule[targetDay]?.[targetCol] || null;
                    
                    if (targetDoctorId === sourceDoctorId) return;
                    
                    // Меняем местами
                    if (targetDoctorId) {
                        await saveAssignment(sourceDay, sourceCol, targetDoctorId);
                    } else {
                        await saveAssignment(sourceDay, sourceCol, null);
                    }
                    await saveAssignment(targetDay, targetCol, sourceDoctorId);
                }
                await loadSchedule();
            });
            
            row.appendChild(cell);
        }
        tbody.appendChild(row);
    }
}

// Подсветка всех ячеек с указанным врачом
function highlightDoctorRows(doctorId, doctorColor) {
    // Находим все плашки с этим врачом
    const allSlots = document.querySelectorAll('.slot-card');
    
    allSlots.forEach(slot => {
        const slotDoctorId = parseInt(slot.getAttribute('data-doctor-id'));
        if (slotDoctorId === doctorId) {
            // Находим родительскую ячейку и подсвечиваем её
            const cell = slot.parentElement;
            if (cell && cell.classList) {
                cell.classList.add('highlight-row');
                // Добавляем цвет с прозрачностью 80%
                const rgbColor = hexToRgb(doctorColor);
                if (rgbColor) {
                    cell.style.backgroundColor = `rgba(${rgbColor.r}, ${rgbColor.g}, ${rgbColor.b}, 0.2)`;
                }
            }
        }
    });
}

// Очистка подсветки
function clearHighlight() {
    const highlightedCells = document.querySelectorAll('.schedule-cell.highlight-row');
    highlightedCells.forEach(cell => {
        cell.classList.remove('highlight-row');
        cell.style.backgroundColor = ''; // Возвращаем исходный цвет
    });
}

// Конвертация HEX в RGB
function hexToRgb(hex) {
    // Убираем # если есть
    hex = hex.replace(/^#/, '');
    
    // Поддерживаем короткую запись #RGB
    if (hex.length === 3) {
        hex = hex.split('').map(c => c + c).join('');
    }
    
    const r = parseInt(hex.substring(0, 2), 16);
    const g = parseInt(hex.substring(2, 4), 16);
    const b = parseInt(hex.substring(4, 6), 16);
    
    if (isNaN(r) || isNaN(g) || isNaN(b)) {
        return null;
    }
    
    return { r, g, b };
}

function calculateWorkload() {
    const workload = {};
    doctors.forEach(doc => { workload[doc.id] = { name: doc.full_name, hours: 0 }; });
    
    for (let day in currentSchedule) {
        for (let col = 0; col < 8; col++) {
            const docId = currentSchedule[day][col];
            if (docId && workload[docId]) {
                const hours = (col % 2 === 0) ? 8 : 16; // чётные - дневные (8), нечётные - ночные (16)
                workload[docId].hours += hours;
            }
        }
    }
    
    const container = document.getElementById('workloadTable');
    let html = '<table class="workload-table"><tr><th>Врач</th><th>Часов</th></tr>';
    Object.values(workload).forEach(w => {
        html += `<tr><td>${w.name}</td><td>${w.hours}</td></tr>`;
    });
    html += '<tr>';
    container.innerHTML = html;
}

async function clearMonth() {
    if (confirm(`Очистить весь график за ${currentMonth+1}/${currentYear}?`)) {
        await fetch('/api/schedule/clear', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ year: currentYear, month: currentMonth + 1 })
        });
        await loadSchedule();
    }
}

function copyTableToClipboard() {
    const table = document.getElementById('scheduleTable');
    const range = document.createRange();
    range.selectNode(table);
    window.getSelection().removeAllRanges();
    window.getSelection().addRange(range);
    try {
        document.execCommand('copy');
        alert('Таблица скопирована в буфер обмена');
    } catch (err) {
        alert('Не удалось скопировать');
    }
    window.getSelection().removeAllRanges();
}

function exportToWord() {
    const originalTitle = document.title;
    document.title = `График_дежурств_${currentMonth+1}_${currentYear}`;
    
    // Собираем только ночные смены (нечётные колонки: 1, 3, 5, 7)
    const daysInMonth = getDaysInMonth(currentYear, currentMonth);
    const nightColumns = [1, 3, 5, 7]; // индексы ночных смен
    const nightColumnNames = [
        "Ночная (ответственный)",
        "Ночная (второй)",
        "Ночная (третий)",
        "Ночная (приёмное)"
    ];
    
    // Формируем HTML таблицы без цветов
    let tableHtml = '<table border="1" cellpadding="8" cellspacing="0" style="border-collapse: collapse; width: 100%;">';
    tableHtml += '<thead><tr style="background-color: #f0f0f0;">';
    tableHtml += '<th style="border: 1px solid #000; padding: 8px;">День</th>';
    for (let i = 0; i < nightColumnNames.length; i++) {
        tableHtml += `<th style="border: 1px solid #000; padding: 8px;">${nightColumnNames[i]}</th>`;
    }
    tableHtml += '</tr></thead><tbody>';
    
    for (let day = 1; day <= daysInMonth; day++) {
        tableHtml += '<tr>';
        tableHtml += `<td style="border: 1px solid #000; padding: 8px; font-weight: bold;">${day}</td>`;
        
        for (let col of nightColumns) {
            const doctorId = currentSchedule[day]?.[col];
            const doctor = doctors.find(d => d.id === doctorId);
            const doctorName = doctor ? doctor.full_name : '';
            tableHtml += `<td style="border: 1px solid #000; padding: 8px;">${doctorName}</td>`;
        }
        tableHtml += '</tr>';
    }
    tableHtml += '</tbody></table>';
    
    // Формируем нагрузку только по ночным сменам
    const nightWorkload = {};
    doctors.forEach(doc => { nightWorkload[doc.id] = { name: doc.full_name, nightHours: 0 }; });
    
    for (let day in currentSchedule) {
        for (let col of nightColumns) {
            const docId = currentSchedule[day][col];
            if (docId && nightWorkload[docId]) {
                nightWorkload[docId].nightHours += 16; // ночная смена 16 часов
            }
        }
    }
    
    let workloadHtml = '<table border="1" cellpadding="8" cellspacing="0" style="border-collapse: collapse; width: 100%; margin-top: 20px;">';
    workloadHtml += '<thead><tr style="background-color: #f0f0f0;"><th style="border: 1px solid #000; padding: 8px;">Врач</th><th style="border: 1px solid #000; padding: 8px;">Ночные часы</th></tr></thead><tbody>';
    Object.values(nightWorkload).forEach(w => {
        if (w.nightHours > 0) {
            workloadHtml += `<tr><td style="border: 1px solid #000; padding: 8px;">${w.name}</td><td style="border: 1px solid #000; padding: 8px;">${w.nightHours}</td></tr>`;
        }
    });
    workloadHtml += '</tbody></table>';
    
    const htmlContent = `
        <html>
        <head>
            <meta charset="UTF-8">
            <title>График ночных дежурств ${currentMonth+1}/${currentYear}</title>
            <style>
                body { font-family: Arial, sans-serif; margin: 20px; }
                h2 { color: #333; }
                table { margin-bottom: 20px; }
            </style>
        </head>
        <body>
            <h2>График ночных дежурств за ${currentMonth+1}/${currentYear}</h2>
            ${tableHtml}
            <h3>Нагрузка по ночным сменам (16 часов каждая)</h3>
            ${workloadHtml}
            <p style="margin-top: 30px; font-size: 12px; color: #666;">
                Документ сгенерирован системой генерации графика дежурств<br>
                * В таблице указаны только ночные смены
            </p>
        </body>
        </html>
    `;
    
    const blob = new Blob([htmlContent], { type: 'application/msword' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `night_schedule_${currentMonth+1}_${currentYear}.doc`;
    link.click();
    URL.revokeObjectURL(link.href);
    document.title = originalTitle;
}

function exportToPdf() {
    window.print();
}

function initDateSelectors() {
    const yearSelect = document.getElementById('yearSelect');
    const monthSelect = document.getElementById('monthSelect');
    
    yearSelect.innerHTML = '';
    monthSelect.innerHTML = '';
    
    for (let y = 2024; y <= 2030; y++) {
        const opt = document.createElement('option');
        opt.value = y;
        opt.textContent = y;
        if (y === currentYear) opt.selected = true;
        yearSelect.appendChild(opt);
    }
    for (let m = 0; m < 12; m++) {
        const opt = document.createElement('option');
        opt.value = m;
        opt.textContent = new Date(2024, m, 1).toLocaleString('ru', { month: 'long' });
        if (m === currentMonth) opt.selected = true;
        monthSelect.appendChild(opt);
    }
    yearSelect.addEventListener('change', () => {
        currentYear = parseInt(yearSelect.value);
        loadSchedule();
    });
    monthSelect.addEventListener('change', () => {
        currentMonth = parseInt(monthSelect.value);
        loadSchedule();
    });
}

// Modal logic
const modal = document.getElementById('doctorModal');
const addBtn = document.getElementById('addDoctorBtn');
const closeBtn = document.querySelector('.close');

addBtn.onclick = () => modal.style.display = 'flex';
closeBtn.onclick = () => modal.style.display = 'none';
window.onclick = (e) => { if (e.target === modal) modal.style.display = 'none'; };

document.getElementById('doctorForm').onsubmit = async (e) => {
    e.preventDefault();
    const data = {
        last_name: document.getElementById('lastName').value,
        first_name: document.getElementById('firstName').value,
        patronymic: document.getElementById('patronymic').value || '',
        role: document.getElementById('role').value || 'врач',
        color: document.getElementById('color').value
    };
    await fetch('/api/doctors', { 
        method: 'POST', 
        headers: { 'Content-Type': 'application/json' }, 
        body: JSON.stringify(data) 
    });
    modal.style.display = 'none';
    document.getElementById('doctorForm').reset();
    document.getElementById('color').value = '#3b82f6';
    await loadDoctors();
    await loadSchedule();
};

// Кнопки управления
document.getElementById('refreshBtn').onclick = () => loadSchedule();
document.getElementById('clearMonthBtn').onclick = clearMonth;
document.getElementById('copyTableBtn').onclick = copyTableToClipboard;
document.getElementById('exportWordBtn').onclick = exportToWord;
document.getElementById('exportPdfBtn').onclick = exportToPdf;

// Инициализация
initDateSelectors();
loadDoctors();
loadSchedule();