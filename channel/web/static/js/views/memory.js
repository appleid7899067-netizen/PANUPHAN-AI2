/* Memory file list.
   Split out of console.js. These are classic scripts sharing one global
   scope; see channel/web/README.md before changing the load order. */

// =====================================================================
// Memory View
// =====================================================================
let memoryPage = 1;
let memoryCategory = 'memory';   // 'memory' | 'evolution'
const memoryPageSize = 10;

function switchMemoryTab(tab) {
    document.querySelectorAll('.memory-tab').forEach(el => el.classList.remove('active'));
    document.getElementById('memory-tab-' + tab).classList.add('active');
    // The "dreams" tab now surfaces self-evolution logs (merged with dream diaries).
    memoryCategory = tab === 'dreams' ? 'evolution' : 'memory';
    loadMemoryView(1);
    routeNoteTab('memory', tab);
}

// POST /api/memory {action: 'remember'|'search'|'save'} — MemoryService.dispatch.
function postMemoryAction(action, fields) {
    return fetch('/api/memory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, agent_id: viewingMemoryAgentId() || '', ...fields }),
    }).then(r => r.json());
}

function rememberMemoryNote() {
    const input = document.getElementById('memory-remember-input');
    const statusEl = document.getElementById('memory-remember-status');
    if (!input) return;
    const text = input.value.trim();
    if (!text) return;
    const pinned = document.getElementById('memory-remember-pinned')?.checked || false;
    if (statusEl) statusEl.textContent = '';
    postMemoryAction('remember', { text, pinned }).then(data => {
        if (data.status !== 'success') {
            if (statusEl) statusEl.textContent = data.message || '';
            return;
        }
        input.value = '';
        if (statusEl) statusEl.textContent =
            (typeof t === 'function' && t('memory_remember_done')) || 'Remembered';
        if (memoryCategory === 'memory') loadMemoryView(1);
    }).catch(() => {});
}

function searchMemory() {
    const input = document.getElementById('memory-search-input');
    const resultsEl = document.getElementById('memory-search-results');
    if (!input || !resultsEl) return;
    const query = input.value.trim();
    if (!query) { resultsEl.classList.add('hidden'); resultsEl.innerHTML = ''; return; }
    postMemoryAction('search', { query }).then(data => {
        resultsEl.innerHTML = '';
        const hits = data.status === 'success' ? (data.results || []) : [];
        if (!hits.length) {
            const empty = document.createElement('p');
            empty.className = 'py-3 text-sm text-slate-400 dark:text-slate-500';
            empty.textContent =
                (typeof t === 'function' && t('memory_search_empty')) || 'No matching memories';
            resultsEl.appendChild(empty);
        } else {
            hits.forEach(hit => {
                const row = document.createElement('div');
                row.className = 'py-2.5 cursor-pointer';
                row.onclick = () => openMemoryFile(hit.filename, hit.category || 'memory');
                const name = document.createElement('div');
                name.className = 'text-sm font-mono text-slate-700 dark:text-slate-200';
                name.textContent = hit.rel_path || hit.filename;
                const snippet = document.createElement('div');
                snippet.className = 'text-sm text-slate-500 dark:text-slate-400 truncate';
                snippet.textContent = hit.snippet || '';
                row.appendChild(name);
                row.appendChild(snippet);
                resultsEl.appendChild(row);
            });
        }
        resultsEl.classList.remove('hidden');
    }).catch(() => {});
}

function loadMemoryView(page) {
    page = page || 1;
    memoryPage = page;
    const agent = viewingMemoryAgentId();
    fetch(`/api/memory?page=${page}&page_size=${memoryPageSize}&category=${memoryCategory}&agent_id=${encodeURIComponent(agent || '')}`).then(r => r.json()).then(data => {
        if (data.status !== 'success') return;
        const emptyEl = document.getElementById('memory-empty');
        const listEl = document.getElementById('memory-list');
        const files = data.list || [];
        const total = data.total || 0;

        if (total === 0) {
            const emptyIcon = emptyEl.querySelector('i');
            const emptyTitle = emptyEl.querySelector('p');
            if (memoryCategory === 'evolution') {
                emptyIcon.className = 'fas fa-seedling text-emerald-400 text-xl';
                emptyTitle.textContent = currentLang === 'zh' ? '暂无进化记录' : 'No evolution records yet';
            } else {
                emptyIcon.className = 'fas fa-brain text-purple-400 text-xl';
                emptyTitle.textContent = currentLang === 'zh' ? '暂无记忆文件' : 'No memory files';
            }
            emptyEl.classList.remove('hidden');
            listEl.classList.add('hidden');
            return;
        }
        emptyEl.classList.add('hidden');
        listEl.classList.remove('hidden');

        const tbody = document.getElementById('memory-table-body');
        tbody.innerHTML = '';
        files.forEach(f => {
            const tr = document.createElement('tr');
            tr.className = 'border-b border-slate-100 dark:border-white/5 hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer transition-colors';
            // In the merged evolution tab, resolve each file by its own origin
            // (evolution logs vs dream diaries live in different dirs).
            const fileCategory = (f.type === 'dream' || f.type === 'evolution') ? f.type : memoryCategory;
            tr.onclick = () => openMemoryFile(f.filename, fileCategory);
            let typeLabel;
            if (f.type === 'global') {
                typeLabel = '<span class="px-2 py-0.5 rounded-full text-xs bg-primary-50 dark:bg-primary-900/30 text-primary-600 dark:text-primary-400">Global</span>';
            } else if (f.type === 'evolution') {
                typeLabel = '<span class="px-2 py-0.5 rounded-full text-xs bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400">Evolution</span>';
            } else if (f.type === 'dream') {
                typeLabel = '<span class="px-2 py-0.5 rounded-full text-xs bg-violet-50 dark:bg-violet-900/30 text-violet-600 dark:text-violet-400">Dream</span>';
            } else {
                typeLabel = '<span class="px-2 py-0.5 rounded-full text-xs bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400">Daily</span>';
            }
            const sizeStr = f.size < 1024 ? f.size + ' B' : (f.size / 1024).toFixed(1) + ' KB';
            tr.innerHTML = `
                <td class="px-4 py-3 text-sm font-mono text-slate-700 dark:text-slate-200">${escapeHtml(f.filename)}</td>
                <td class="px-4 py-3 text-sm">${typeLabel}</td>
                <td class="px-4 py-3 text-sm text-slate-500 dark:text-slate-400">${sizeStr}</td>
                <td class="px-4 py-3 text-sm text-slate-500 dark:text-slate-400">${escapeHtml(f.updated_at)}</td>`;
            tbody.appendChild(tr);
        });

        // Pagination
        const totalPages = Math.ceil(total / memoryPageSize);
        const pagEl = document.getElementById('memory-pagination');
        if (totalPages <= 1) { pagEl.innerHTML = ''; return; }
        let pagHtml = `<span>${page} / ${totalPages}</span><div class="flex gap-2">`;
        if (page > 1) pagHtml += `<button onclick="loadMemoryView(${page - 1})" class="px-3 py-1 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 text-xs">Prev</button>`;
        if (page < totalPages) pagHtml += `<button onclick="loadMemoryView(${page + 1})" class="px-3 py-1 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 text-xs">Next</button>`;
        pagHtml += '</div>';
        pagEl.innerHTML = pagHtml;
    }).catch(() => {});
}

