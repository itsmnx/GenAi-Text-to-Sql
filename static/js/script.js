// static/js/script.js - Complete Auth Management
document.addEventListener('DOMContentLoaded', function() {
    // ============================================
    // AUTH STATE
    // ============================================
    let isAuthenticated = false;
    let currentUser = null;
    let accessToken = localStorage.getItem('access_token');

    // ============================================
    // DOM Elements
    // ============================================
    const sidebar = document.getElementById('sidebar');
    const sidebarToggle = document.getElementById('sidebarToggle');
    const hamburgerBtn = document.getElementById('hamburgerBtn');
    const themeToggle = document.getElementById('themeToggle');
    const themeIcon = document.getElementById('themeIcon');
    const themeText = document.getElementById('themeText');
    const chatMessages = document.getElementById('chatMessages');
    const queryInput = document.getElementById('queryInput');
    const sendBtn = document.getElementById('sendBtn');
    const clearBtn = document.getElementById('clearBtn');
    const authSection = document.getElementById('authSection');
    const sidebarProfile = document.getElementById('sidebarProfile');
    const welcomeMessage = document.getElementById('welcomeMessage');
    const guestBadge = document.getElementById('guestBadge');
    const guestNote = document.getElementById('guestNote');

    // ============================================
    // AUTH FUNCTIONS
    // ============================================

    function checkAuth() {
        const token = localStorage.getItem('access_token');
        const username = localStorage.getItem('username');
        
        if (token && username) {
            // Verify token with /api/me
            fetch('/api/me', {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            })
            .then(response => response.json())
            .then(data => {
                if (data.success) {
                    isAuthenticated = true;
                    currentUser = data.user;
                    updateUIForAuthenticatedUser();
                } else {
                    // Token invalid
                    logoutUser();
                }
            })
            .catch(() => {
                logoutUser();
            });
        } else {
            isAuthenticated = false;
            currentUser = null;
            updateUIForGuest();
        }
    }

    function logoutUser() {
        localStorage.removeItem('access_token');
        localStorage.removeItem('username');
        localStorage.removeItem('user_email');
        isAuthenticated = false;
        currentUser = null;
        updateUIForGuest();
        // Optionally redirect to login
        // window.location.href = '/login';
    }

    function updateUIForAuthenticatedUser() {
        const username = currentUser?.username || 'User';
        const email = currentUser?.email || '';
        
        // Update header
        if (authSection) {
            authSection.innerHTML = `
                <div class="profile-dropdown">
                    <button class="profile-btn" id="profileBtn">
                        <img src="https://ui-avatars.com/api/?name=${username}&background=6C63FF&color=fff&size=32" alt="Profile">
                        <span class="profile-name">${username}</span>
                        <i class="fas fa-chevron-down"></i>
                    </button>
                    <div class="dropdown-menu" id="dropdownMenu">
                        <a href="#" onclick="openProfileModal()"><i class="fas fa-user"></i> Profile</a>
                        <a href="#"><i class="fas fa-cog"></i> Settings</a>
                        <a href="#"><i class="fas fa-key"></i> API Keys</a>
                        <hr>
                        <a href="#" onclick="logoutUser()" class="logout-btn">
                            <i class="fas fa-sign-out-alt"></i> Logout
                        </a>
                    </div>
                </div>
            `;
            
            // Add profile dropdown event
            const profileBtn = document.getElementById('profileBtn');
            const dropdownMenu = document.getElementById('dropdownMenu');
            if (profileBtn && dropdownMenu) {
                profileBtn.addEventListener('click', function(e) {
                    e.stopPropagation();
                    dropdownMenu.classList.toggle('show');
                });
                document.addEventListener('click', function() {
                    dropdownMenu.classList.remove('show');
                });
            }
        }
        
        // Update sidebar
        if (sidebarProfile) {
            sidebarProfile.innerHTML = `
                <div class="user-profile-sidebar">
                    <div class="profile-card">
                        <img src="https://ui-avatars.com/api/?name=${username}&background=6C63FF&color=fff&size=40" alt="Profile">
                        <div class="profile-info">
                            <strong>${username}</strong>
                            <small>${email || 'user@example.com'}</small>
                        </div>
                        <button class="profile-edit-btn" onclick="openProfileModal()" title="Edit Profile">
                            <i class="fas fa-edit"></i>
                        </button>
                    </div>
                </div>
            `;
        }
        
        // Update welcome message
        if (welcomeMessage) {
            welcomeMessage.innerHTML = `
                <p>👋 Welcome back, <strong>${username}</strong>! I'm your AI assistant for query optimization.</p>
                ${welcomeIntro()}
            `;
        }
        
        // Hide guest elements
        if (guestBadge) guestBadge.style.display = 'none';
        if (guestNote) guestNote.style.display = 'none';
        renderWelcomeExplorer();
    }

    function updateUIForGuest() {
        // Update header with login/signup buttons
        if (authSection) {
            authSection.innerHTML = `
                <div class="auth-buttons">
                    <a href="/login" class="btn-outline">Login</a>
                    <a href="/register" class="btn-primary">Sign Up Free</a>
                </div>
            `;
        }
        
        // Update sidebar with guest banner
        if (sidebarProfile) {
            sidebarProfile.innerHTML = `
                <div class="guest-banner">
                    <i class="fas fa-user-astronaut"></i>
                    <span>Guest Mode</span>
                    <small>Sign up to save queries</small>
                    <div style="margin-top: 8px; display: flex; gap: 6px; flex-wrap: wrap;">
                        <a href="/login" class="guest-btn guest-btn-outline">Login</a>
                        <a href="/register" class="guest-btn guest-btn-primary">Sign Up</a>
                    </div>
                </div>
            `;
        }
        
        // Update welcome message
        if (welcomeMessage) {
            welcomeMessage.innerHTML = `
                <p>👋 Welcome to GenialQuery! I'm your AI assistant for query optimization.</p>
                ${welcomeIntro()}
                <div class="guest-note">
                    <i class="fas fa-info-circle"></i>
                    <span>You're using GenialQuery as a guest. <a href="/register">Sign up</a> to save your queries and access history!</span>
                </div>
            `;
        }
        
        // Show guest badge
        if (guestBadge) guestBadge.style.display = 'inline';
        if (guestNote) guestNote.style.display = 'block';
        renderWelcomeExplorer();
    }

    // ============================================
    // PROFILE MODAL FUNCTIONS
    // ============================================

    window.openProfileModal = function() {
        const modal = document.getElementById('profileModal');
        if (currentUser) {
            document.getElementById('modalUsername').value = currentUser.username || '';
            document.getElementById('modalEmail').value = currentUser.email || '';
        }
        modal.classList.add('active');
        document.body.style.overflow = 'hidden';
    };

    window.closeProfileModal = function() {
        const modal = document.getElementById('profileModal');
        modal.classList.remove('active');
        document.body.style.overflow = '';
    };

    // Profile form submission
    const profileForm = document.getElementById('profileForm');
    if (profileForm) {
        profileForm.addEventListener('submit', function(e) {
            e.preventDefault();
            alert('Profile updated successfully!');
            closeProfileModal();
        });
    }

    // Close modal on overlay click
    document.addEventListener('click', function(e) {
        const modal = document.getElementById('profileModal');
        if (modal && e.target === modal) {
            closeProfileModal();
        }
    });

    // Close modal on Escape key
    document.addEventListener('keydown', function(e) {
        if (e.key === 'Escape') {
            closeProfileModal();
        }
    });

    // ============================================
    // SIDEBAR TOGGLE
    // ============================================

    // Desktop: collapse/expand to icons (remembered). Mobile: slide the sidebar in/out.
    // The header ☰ is always visible, so the sidebar can always be reopened.
    function setCollapsed(collapsed) {
        sidebar.classList.toggle('collapsed', collapsed);
        try { localStorage.setItem('sidebarCollapsed', collapsed ? '1' : '0'); } catch (e) {}
        if (sidebarToggle) {
            const icon = sidebarToggle.querySelector('i');
            if (icon) icon.className = collapsed ? 'fas fa-chevron-right' : 'fas fa-chevron-left';
            sidebarToggle.title = collapsed ? 'Expand sidebar' : 'Collapse sidebar';
        }
        if (hamburgerBtn) hamburgerBtn.title = collapsed ? 'Expand sidebar' : 'Collapse sidebar';
    }

    // Tooltips for the icon-only (collapsed) sidebar
    document.querySelectorAll('.sidebar-nav a').forEach(a => {
        const label = a.querySelector('span');
        if (label && !a.dataset.tooltip) a.dataset.tooltip = label.textContent.trim();
    });

    if (sidebar && window.innerWidth > 768) {
        let saved = '0';
        try { saved = localStorage.getItem('sidebarCollapsed') || '0'; } catch (e) {}
        setCollapsed(saved === '1');
    }

    if (hamburgerBtn) {
        hamburgerBtn.addEventListener('click', function(e) {
            e.stopPropagation();
            if (window.innerWidth > 768) {
                setCollapsed(!sidebar.classList.contains('collapsed'));
                return;
            }
            sidebar.classList.toggle('open');
            const icon = this.querySelector('i');
            if (icon) icon.className = sidebar.classList.contains('open') ? 'fas fa-times' : 'fas fa-bars';
        });
    }

    if (sidebarToggle) {
        sidebarToggle.addEventListener('click', function(e) {
            e.stopPropagation();
            setCollapsed(!sidebar.classList.contains('collapsed'));
        });
    }

    // Clicking the logo of a collapsed sidebar also expands it
    const sidebarLogo = document.querySelector('.sidebar .logo');
    if (sidebarLogo) {
        sidebarLogo.addEventListener('click', function() {
            if (window.innerWidth > 768 && sidebar.classList.contains('collapsed')) setCollapsed(false);
        });
    }

    document.addEventListener('click', function(e) {
        if (window.innerWidth <= 768) {
            const isClickOnSidebar = sidebar.contains(e.target);
            const isClickOnHamburger = hamburgerBtn && hamburgerBtn.contains(e.target);
            
            if (!isClickOnSidebar && !isClickOnHamburger) {
                sidebar.classList.remove('open');
                if (hamburgerBtn) {
                    const icon = hamburgerBtn.querySelector('i');
                    if (icon) icon.className = 'fas fa-bars';
                }
            }
        }
    });

    window.addEventListener('resize', function() {
        if (window.innerWidth > 768) {
            sidebar.classList.remove('open');
            if (hamburgerBtn) {
                const icon = hamburgerBtn.querySelector('i');
                if (icon) icon.className = 'fas fa-bars';
            }
        }
    });

    // ============================================
    // THEME MANAGEMENT
    // ============================================
    
    let isDarkMode = localStorage.getItem('theme') === 'dark';

    function setTheme(dark) {
        isDarkMode = dark;
        document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
        if (themeIcon) themeIcon.className = dark ? 'fas fa-sun' : 'fas fa-moon';
        if (themeText) themeText.textContent = dark ? 'Light Mode' : 'Dark Mode';
        localStorage.setItem('theme', dark ? 'dark' : 'light');
    }

    setTheme(isDarkMode);

    if (themeToggle) {
        themeToggle.addEventListener('click', function(e) {
            e.stopPropagation();
            setTheme(!isDarkMode);
        });
    }

    // ============================================
    // DATABASE WALKTHROUGH: show the real tables first, then let the user
    // click an example question -> SQL + explanation -> results are run automatically
    // ============================================

    var autoRunNext = false;      // var: may be used before this line runs
    var dbPreviewCache = null;

    async function fetchDbPreview() {
        if (dbPreviewCache) return dbPreviewCache;
        const res = await fetch('/api/schema/preview?rows=20');
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.error || `HTTP ${res.status}`);
        dbPreviewCache = data;
        return data;
    }

    function explorerHTML(data) {
        if (!data.tables.length) {
            return `<div class="db-note">No tables found in the database yet.</div>`;
        }
        return data.tables.map((t, ti) => {
            const cols = t.columns.map(c =>
                `<span class="db-col">${escapeHtml(c.name)} <em>${escapeHtml((c.type || '').toLowerCase())}${c.pk ? ' · key' : ''}</em></span>`).join('');
            const head = t.columns.map(c => `<th>${escapeHtml(c.name)}</th>`).join('');
            const body = t.rows.map(r => `<tr>${r.map(v => `<td>${v === null ? '<em>NULL</em>' : escapeHtml(String(v))}</td>`).join('')}</tr>`).join('');
            const more = t.row_count > t.rows.length ? `<div class="db-note">Showing ${t.rows.length} of ${t.row_count} rows</div>` : '';
            const chips = (data.examples[t.table] || []).map(q =>
                `<button type="button" class="example-chip" data-question="${escapeHtml(q)}">${escapeHtml(q)}</button>`).join('');
            return `
                <details class="db-table-card" ${ti < 3 ? 'open' : ''}>
                    <summary><i class="fas fa-table"></i> <strong>${escapeHtml(t.table)}</strong>
                        <span class="db-note">${t.row_count} rows · ${t.columns.length} columns</span></summary>
                    <div class="db-cols">${cols}</div>
                    <div class="db-table-wrap"><table class="db-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>
                    ${more}
                    ${chips ? `<div class="db-try"><span>👉 Try asking:</span>${chips}</div>` : ''}
                </details>`;
        }).join('');
    }

    async function renderExplorer(container) {
        if (!container) return;
        container.innerHTML = `<div class="db-note"><i class="fas fa-spinner fa-spin"></i> Loading your database...</div>`;
        try {
            container.innerHTML = explorerHTML(await fetchDbPreview());
            container.querySelectorAll('.example-chip').forEach(chip =>
                chip.addEventListener('click', () => runExample(chip.dataset.question)));
        } catch (err) {
            container.innerHTML = `<div class="db-note">Could not load the database: ${escapeHtml(err.message)}</div>`;
        }
    }

    function renderWelcomeExplorer() {
        document.querySelectorAll('#chatMessages [data-db-explorer]').forEach(renderExplorer);
    }

    function welcomeIntro() { return `
        <p>Below is the data in your database. Ask a question about it in plain English, or click an example.
        I'll write the SQL, explain it, and <strong>run it</strong> so you can check the answer against the table.</p>
        <div class="db-steps"><span>1️⃣ Look at the tables</span><span>2️⃣ Ask or click a question</span><span>3️⃣ Read the SQL + explanation</span><span>4️⃣ Compare the result with the data</span></div>
        <div class="db-explorer" data-db-explorer></div>`; }

    // Ask an example question and show its result automatically
    function runExample(question) {
        const dash = document.querySelector('[data-page="dashboard"]');
        if (typeof setActiveNav === 'function') setActiveNav(dash);
        if (typeof showPanel === 'function') showPanel('dashboard');
        queryInput.value = question;
        autoRunNext = true;
        sendMessage();
    }

    // Show the model actually in use in the footer
    fetch('/api/groq/status').then(r => r.json()).then(d => {
        const el = document.getElementById('modelName');
        if (el && d.model) el.textContent = `${d.model}${d.available ? '' : ' (not configured)'}`;
    }).catch(() => {});

    // ============================================
    // AGENT & PAGE NAVIGATION
    // Tabs open their own panel; the chat is only hidden, never written to,
    // so switching tabs and coming back leaves the conversation untouched.
    // ============================================

    const chatContainer = document.querySelector('.chat-container');
    const pagePanel = document.getElementById('pagePanel');
    const PAGE_TITLES = {
        dashboard: 'Dashboard', history: 'History', saved: 'Saved Queries', optimize: 'Optimize',
        query: 'Query Agent', explanation: 'Explanation Agent', impact: 'Impact Agent',
        optimizer: 'Optimizer Agent', schema: 'Schema Agent', security: 'Security Agent'
    };

    function authHeaders() {
        const h = { 'Content-Type': 'application/json' };
        const t = localStorage.getItem('access_token');
        if (t) h['Authorization'] = `Bearer ${t}`;
        return h;
    }

    function savedKey() {
        const u = (currentUser && currentUser.username) || localStorage.getItem('username') || 'guest';
        return `savedQueries:${u}`;
    }
    function getSaved() {
        try { return JSON.parse(localStorage.getItem(savedKey())) || []; } catch (e) { return []; }
    }
    function setSaved(list) {
        try { localStorage.setItem(savedKey(), JSON.stringify(list)); } catch (e) {}
    }

    function setActiveNav(el) {
        document.querySelectorAll('[data-page], [data-agent]').forEach(a => {
            const li = a.closest('li'); if (li) li.classList.remove('active');
        });
        const li = el && el.closest('li'); if (li) li.classList.add('active');
    }

    function closeSidebarOnMobile() {
        if (window.innerWidth <= 768 && sidebar) {
            sidebar.classList.remove('open');
            if (hamburgerBtn) {
                const icon = hamburgerBtn.querySelector('i');
                if (icon) icon.className = 'fas fa-bars';
            }
        }
    }

    function sqlCard(question, sql, meta, actions) {
        return `
            <div class="panel-card">
                ${question ? `<div class="panel-question">💬 ${escapeHtml(question)}</div>` : ''}
                <pre class="sql-code"><code>${formatSQL(sql || '')}</code></pre>
                <div class="panel-card-footer">
                    <span class="panel-meta">${escapeHtml(meta || '')}</span>
                    <span class="panel-actions">${actions || ''}</span>
                </div>
            </div>`;
    }

    function showPanel(name, html) {
        document.getElementById('pageTitle').textContent = PAGE_TITLES[name] || 'Dashboard';
        if (name === 'dashboard') {
            if (pagePanel) { pagePanel.style.display = 'none'; pagePanel.innerHTML = ''; }
            if (chatContainer) chatContainer.style.display = '';
            if (queryInput) queryInput.focus();
            return;
        }
        if (chatContainer) chatContainer.style.display = 'none';
        if (pagePanel) {
            pagePanel.style.display = '';
            pagePanel.innerHTML = `<div class="panel-inner">${html}</div>`;
            pagePanel.scrollTop = 0;
        }
    }

    // Go back to the chat and ask a question again
    function askAgain(question) {
        const dash = document.querySelector('[data-page="dashboard"]');
        setActiveNav(dash);
        showPanel('dashboard');
        if (queryInput) { queryInput.value = question; queryInput.focus(); }
    }

    async function renderHistory() {
        if (!localStorage.getItem('access_token')) {
            showPanel('history', `<div class="panel-empty">📜 Log in to see your query history.
                <br><a href="/login" style="color: var(--accent);">Log in</a> or <a href="/register" style="color: var(--accent);">create an account</a>.</div>`);
            return;
        }
        showPanel('history', `<div class="panel-empty"><i class="fas fa-spinner fa-spin"></i> Loading history...</div>`);
        try {
            const res = await fetch('/api/history?limit=100', { headers: authHeaders() });
            const data = await res.json();
            if (!res.ok || data.success === false) throw new Error(data.error || data.msg || `HTTP ${res.status}`);
            if (pagePanel.style.display === 'none') return;          // user already left the tab
            const items = data.history || [];
            if (!items.length) {
                showPanel('history', `<div class="panel-empty">📜 No queries yet. Ask something on the Dashboard and it will appear here.</div>`);
                return;
            }
            const cards = items.map((h, i) => sqlCard(h.natural_query, h.generated_sql,
                h.created_at ? new Date(h.created_at.replace(' ', 'T') + 'Z').toLocaleString() : '',
                `<button class="copy-btn" data-act="copy" data-i="${i}"><i class="fas fa-copy"></i> Copy</button>
                 <button class="copy-btn" data-act="save" data-i="${i}"><i class="fas fa-star"></i> Save</button>
                 <button class="run-btn" data-act="ask" data-i="${i}"><i class="fas fa-redo"></i> Ask again</button>`)).join('');
            showPanel('history', `<div class="panel-header"><h2>Query History</h2><span>${items.length} queries</span></div>${cards}`);
            pagePanel.querySelectorAll('[data-act]').forEach(b => b.addEventListener('click', () => {
                const h = items[+b.dataset.i];
                if (b.dataset.act === 'copy') { navigator.clipboard && navigator.clipboard.writeText(h.generated_sql); b.innerHTML = '<i class="fas fa-check"></i> Copied'; }
                if (b.dataset.act === 'save') { saveQuery(h.natural_query, h.generated_sql); b.innerHTML = '<i class="fas fa-check"></i> Saved'; }
                if (b.dataset.act === 'ask') askAgain(h.natural_query);
            }));
        } catch (err) {
            showPanel('history', `<div class="panel-empty">❌ Could not load history: ${escapeHtml(err.message)}</div>`);
        }
    }

    function saveQuery(question, sql) {
        const list = getSaved().filter(s => s.sql !== sql);
        list.unshift({ question: question || '', sql, savedAt: new Date().toISOString() });
        setSaved(list.slice(0, 200));
    }
    window.saveQueryFromChat = function(btn) {
        const content = btn.closest('.message-content');
        const sql = content.querySelector('.sql-code code').textContent;
        saveQuery(btn.dataset.question || '', sql);
        btn.innerHTML = '<i class="fas fa-check"></i> Saved';
        btn.disabled = true;
    };

    function renderSaved() {
        const items = getSaved();
        if (!items.length) {
            showPanel('saved', `<div class="panel-empty">⭐ No saved queries yet. Click <strong>Save</strong> under any generated SQL to keep it here.</div>`);
            return;
        }
        const cards = items.map((s, i) => sqlCard(s.question, s.sql, 'Saved ' + new Date(s.savedAt).toLocaleString(),
            `<button class="copy-btn" data-act="copy" data-i="${i}"><i class="fas fa-copy"></i> Copy</button>
             <button class="run-btn" data-act="ask" data-i="${i}"><i class="fas fa-redo"></i> Ask again</button>
             <button class="copy-btn" data-act="del" data-i="${i}"><i class="fas fa-trash-alt"></i> Remove</button>`)).join('');
        showPanel('saved', `<div class="panel-header"><h2>Saved Queries</h2><span>${items.length} saved</span></div>${cards}`);
        pagePanel.querySelectorAll('[data-act]').forEach(b => b.addEventListener('click', () => {
            const s = items[+b.dataset.i];
            if (b.dataset.act === 'copy') { navigator.clipboard && navigator.clipboard.writeText(s.sql); b.innerHTML = '<i class="fas fa-check"></i> Copied'; }
            if (b.dataset.act === 'ask') askAgain(s.question || s.sql);
            if (b.dataset.act === 'del') { setSaved(getSaved().filter(x => x.sql !== s.sql)); renderSaved(); }
        }));
    }

    function renderOptimize() {
        showPanel('optimize', `
            <div class="panel-header"><h2>Optimize a Query</h2></div>
            <div class="panel-card">
                <textarea id="optimizeInput" class="panel-textarea" rows="6" placeholder="Paste a SELECT query, e.g. SELECT * FROM Employee"></textarea>
                <div class="panel-card-footer"><span></span>
                    <span class="panel-actions"><button class="run-btn" id="optimizeBtn"><i class="fas fa-rocket"></i> Optimize</button></span>
                </div>
            </div>
            <div id="optimizeResult"></div>`);
        document.getElementById('optimizeBtn').addEventListener('click', async () => {
            const sql = document.getElementById('optimizeInput').value.trim();
            const out = document.getElementById('optimizeResult');
            if (!sql) return;
            out.innerHTML = `<div class="panel-empty"><i class="fas fa-spinner fa-spin"></i> Optimizing...</div>`;
            try {
                const res = await fetch('/api/optimize', { method: 'POST', headers: authHeaders(), body: JSON.stringify({ sql }) });
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
                const tips = (data.suggestions || []).map(t => `<li>${escapeHtml(t)}</li>`).join('');
                out.innerHTML = sqlCard('Optimized query', data.optimized, '', '') +
                    (tips ? `<div class="panel-card"><strong>💡 Suggestions</strong><ul>${tips}</ul></div>` : '');
            } catch (err) {
                out.innerHTML = `<div class="panel-empty">❌ ${escapeHtml(err.message)}</div>`;
            }
        });
    }

    document.querySelectorAll('[data-page]').forEach(item => {
        item.addEventListener('click', function(e) {
            e.preventDefault();
            setActiveNav(this);
            const page = this.dataset.page;
            if (page === 'history') renderHistory();
            else if (page === 'saved') renderSaved();
            else if (page === 'optimize') renderOptimize();
            else showPanel('dashboard');
            closeSidebarOnMobile();
        });
    });

    document.querySelectorAll('[data-agent]').forEach(item => {
        item.addEventListener('click', function(e) {
            e.preventDefault();
            setActiveNav(this);
            const agent = this.dataset.agent;
            if (agent === 'schema') {
                showPanel('schema', `<div class="panel-card agent-info">${getAgentInfo('schema')}</div>
                    <div class="panel-header"><h2>Your Database</h2><span>click a question to run it</span></div>
                    <div class="db-explorer" id="schemaExplorer"></div>`);
                renderExplorer(document.getElementById('schemaExplorer'));
                closeSidebarOnMobile();
                return;
            }
            showPanel(agent, `<div class="panel-card agent-info">${getAgentInfo(agent)}</div>
                <div class="panel-empty" style="padding-top:8px;">Go back to <a href="#" id="backToChat" style="color: var(--accent);">Dashboard</a> to ask a question.</div>`);
            const back = document.getElementById('backToChat');
            if (back) back.addEventListener('click', ev => { ev.preventDefault(); askAgain(''); });
            closeSidebarOnMobile();
        });
    });

    // ============================================
    // CHAT FUNCTIONALITY
    // ============================================

    if (queryInput) {
        queryInput.addEventListener('input', function() {
            this.style.height = 'auto';
            this.style.height = Math.min(this.scrollHeight, 120) + 'px';
        });

        queryInput.addEventListener('keydown', function(e) {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                sendMessage();
            }
        });
    }

    if (sendBtn) {
        sendBtn.addEventListener('click', sendMessage);
    }

    if (clearBtn) {
        clearBtn.addEventListener('click', function() {
            if (confirm('Clear all messages?')) {
                const welcomeNode = welcomeMessage ? welcomeMessage.closest('.message') : null;
                chatMessages.innerHTML = '';
                // Re-add the welcome message (with the database tables) instead of losing it
                if (welcomeNode) chatMessages.appendChild(welcomeNode);
                renderWelcomeExplorer();
            }
        });
    }

    // ============================================
    // HELPER FUNCTIONS
    // ============================================

    function getAgentInfo(agentName) {
        const agentInfo = {
            'query': `
                <h3>🔍 Query Agent</h3>
                <p>The Query Agent converts natural language into SQL queries.</p>
                <p><strong>What it does:</strong></p>
                <ul>
                    <li>Understands your data needs from text</li>
                    <li>Generates optimized SQL queries</li>
                    <li>Supports SELECT, INSERT, UPDATE, DELETE</li>
                    <li>Handles JOINs and aggregations</li>
                </ul>
                <p>Try asking: <em>"Show me all customers"</em></p>
            `,
            'explanation': `
                <h3>💡 Explanation Agent</h3>
                <p>The Explanation Agent helps you understand what a query does.</p>
                <p><strong>What it does:</strong></p>
                <ul>
                    <li>Explains query purpose in plain English</li>
                    <li>Breaks down complex SQL into understandable parts</li>
                    <li>Identifies query type (SELECT, JOIN, AGGREGATE)</li>
                </ul>
                <p>Every query you run automatically gets an explanation!</p>
            `,
            'impact': `
                <h3>📊 Impact Agent</h3>
                <p>The Impact Agent analyzes query performance.</p>
                <p><strong>What it does:</strong></p>
                <ul>
                    <li>Estimates execution time</li>
                    <li>Identifies performance bottlenecks</li>
                    <li>Suggests optimizations</li>
                    <li>Rates query impact (Low/Medium/High)</li>
                </ul>
                <p>Try asking: <em>"Analyze the performance of my last query"</em></p>
            `,
            'optimizer': `
                <h3>🚀 Optimizer Agent</h3>
                <p>The Optimizer Agent improves your SQL queries.</p>
                <p><strong>What it does:</strong></p>
                <ul>
                    <li>Converts SELECT * to specific columns</li>
                    <li>Adds LIMIT for performance</li>
                    <li>Optimizes JOIN conditions</li>
                    <li>Suggests indexes</li>
                </ul>
                <p>All queries are automatically optimized!</p>
            `,
            'schema': `
                <h3>📐 Schema Agent</h3>
                <p>The Schema Agent knows your database structure.</p>
                <p><strong>Current Tables:</strong></p>
                <ul>
                    <li>📊 train (context, question, answer)</li>
                    <li>📊 test (context, question, answer)</li>
                    <li>📊 validation (context, question, answer)</li>
                    <li>📊 train_split (context, question, answer)</li>
                    <li>📊 query_history (natural_query, sql_query)</li>
                </ul>
                <p>Ask about any table to get its structure!</p>
            `,
            'security': `
                <h3>🛡️ Security Agent</h3>
                <p>The Security Agent protects against malicious queries.</p>
                <p><strong>What it does:</strong></p>
                <ul>
                    <li>Detects SQL injection attempts</li>
                    <li>Blocks destructive operations (DROP, DELETE, TRUNCATE)</li>
                    <li>Validates user input</li>
                    <li>Sanitizes queries</li>
                </ul>
                <p>Your queries are always checked for safety! 🔒</p>
            `
        };
        return agentInfo[agentName] || `<h3>🤖 Agent</h3><p>This agent helps with your queries.</p>`;
    }

    function addMessage(type, content) {
        const messageDiv = document.createElement('div');
        messageDiv.className = `message ${type === 'user' ? 'user-message' : 'ai-message'}`;

        const avatar = type === 'user' ? '👤' : '🤖';
        const sender = type === 'user' ? 'You' : 'GenialQuery AI';
        const time = new Date().toLocaleTimeString();

        messageDiv.innerHTML = `
            <div class="message-avatar">
                ${avatar}
            </div>
            <div class="message-content">
                <div class="message-header">
                    <span class="message-sender">${sender}</span>
                    <span class="message-time">${time}</span>
                </div>
                <div class="message-text">
                    ${content}
                </div>
            </div>
        `;

        chatMessages.appendChild(messageDiv);
        scrollToBottom();
    }

    function addSQLMessage(sql, explanation, method, question) {
        const messageDiv = document.createElement('div');
        messageDiv.className = 'message ai-message';

        const formattedSQL = formatSQL(sql);

        messageDiv.innerHTML = `
            <div class="message-avatar">
                🤖
            </div>
            <div class="message-content">
                <div class="message-header">
                    <span class="message-sender">GenialQuery AI</span>
                    <span class="message-time">${new Date().toLocaleTimeString()}</span>
                </div>
                <div class="message-text">
                    <p><strong>${String(method || '').startsWith('concept') ? '🧪 Example on your data' : '📝 Generated SQL'}</strong> <small style="opacity:.7">(verified against the database${String(method || '').endsWith('repaired') ? ', auto-corrected' : ''})</small></p>
                    <pre class="sql-code"><code>${formattedSQL}</code></pre>
                    ${explanation ? `<p><strong>💡 Explanation:</strong><br>${escapeHtml(explanation)}</p>` : ''}
                    <div style="margin-top: 8px; display: flex; gap: 8px; flex-wrap: wrap;">
                        <button class="copy-btn" onclick="copyToClipboard()">
                            <i class="fas fa-copy"></i> Copy SQL
                        </button>
                        <button class="copy-btn" data-question="${escapeHtml(question || '')}" onclick="saveQueryFromChat(this)">
                            <i class="fas fa-star"></i> Save
                        </button>
                        <button class="run-btn" onclick="simulateRun(event)">
                            <i class="fas fa-play"></i> Run Query
                        </button>
                    </div>
                </div>
            </div>
        `;

        chatMessages.appendChild(messageDiv);
        scrollToBottom();
    }

    // Plain-text answer -> safe HTML: paragraphs + `inline code`
    function formatAnswer(text) {
        return escapeHtml(text).split(/\n{2,}|\n/).filter(p => p.trim())
            .map(p => `<p>${p.replace(/`([^`]+)`/g, '<code>$1</code>')}</p>`).join('');
    }

    function formatSQL(sql) {
        const keywords = ['SELECT', 'FROM', 'WHERE', 'LEFT JOIN', 'INNER JOIN', 'JOIN', 'ON', 'LIMIT', 'OFFSET', 'ORDER BY', 'GROUP BY', 'PARTITION BY', 'HAVING', 'WITH', 'RECURSIVE', 'UNION', 'ALL', 'CASE', 'WHEN', 'THEN', 'ELSE', 'END', 'IN', 'LIKE', 'BETWEEN', 'IS', 'NULL', 'EXISTS', 'OVER', 'DESC', 'ASC', 'INSERT', 'UPDATE', 'DELETE', 'CREATE', 'DROP', 'ALTER', 'TABLE', 'INTO', 'VALUES', 'SET', 'AND', 'OR', 'NOT', 'AS', 'SUM', 'COUNT', 'AVG', 'MAX', 'MIN', 'DISTINCT', 'DENSE_RANK', 'RANK', 'ROW_NUMBER'];
        let formatted = escapeHtml(sql);
        keywords.forEach(keyword => {
            const regex = new RegExp(`\\b${keyword}\\b`, 'gi');
            formatted = formatted.replace(regex, `<span class="sql-keyword">${keyword}</span>`);
        });
        return formatted;
    }

    async function sendMessage() {
        const text = queryInput.value.trim();
        if (!text) { autoRunNext = false; return; }

        addMessage('user', escapeHtml(text));   // escape: user text must never run as HTML
        queryInput.value = '';
        queryInput.style.height = 'auto';
        sendBtn.disabled = true;

        const typingId = addTypingIndicator();

        try {
            const token = localStorage.getItem('access_token');
            const headers = {
                'Content-Type': 'application/json'
            };
            if (token) {
                headers['Authorization'] = `Bearer ${token}`;
            }

            const response = await fetch('/api/query', {
                method: 'POST',
                headers: headers,
                body: JSON.stringify({ 
                    query: text,
                    guest: !isAuthenticated
                })
            });

            removeTypingIndicator(typingId);

            let data = {};
            try { data = await response.json(); } catch (e) { data = {}; }

            if (!response.ok || data.success === false) {
                // 422 = request can't be answered from this database (no guessing)
                const title = data.error || `Request failed (HTTP ${response.status})`;
                const detail = data.message && data.message !== title ? `<br>${escapeHtml(data.message)}` : '';
                const tables = data.available_tables && !(data.message || '').includes(data.available_tables)
                    ? `<br><small>Available tables: ${escapeHtml(data.available_tables)}</small>` : '';
                addMessage('ai', `❌ <strong>${escapeHtml(title)}</strong>${detail}${tables}`);
                return;
            }

            // (removed: it echoed the user's own question back as an AI message)
            // SQL concept questions: show the explanation first, then a runnable example
            if (data.answer) {
                addMessage('ai', `<p><strong>📘 Explanation</strong></p>${formatAnswer(data.answer)}`);
                if (data.sql) autoRunNext = true;
            }
            if (data.sql) {
                addSQLMessage(data.sql, data.explanation, data.method, text);
                if (autoRunNext) {
                    const btns = chatMessages.querySelectorAll('.run-btn');
                    if (btns.length) btns[btns.length - 1].click();
                }
            } else if (!data.answer) {
                addMessage('ai', 'No SQL was generated.');
            }

            if (!isAuthenticated && chatMessages.children.length > 4) {
                showGuestPrompt();
            }

        } catch (error) {
            removeTypingIndicator(typingId);
            console.error('Error:', error);
            addMessage('ai', `❌ Sorry, I encountered an error: ${error.message}`);
        } finally {
            autoRunNext = false;
            sendBtn.disabled = false;
            queryInput.focus();
        }
    }

    function addTypingIndicator() {
        const id = 'typing-' + Date.now();
        const div = document.createElement('div');
        div.id = id;
        div.className = 'message ai-message';
        div.innerHTML = `
            <div class="message-avatar">
                🤖
            </div>
            <div class="message-content">
                <div class="message-text">
                    <div class="typing-indicator">
                        <span></span><span></span><span></span>
                    </div>
                </div>
            </div>
        `;
        chatMessages.appendChild(div);
        scrollToBottom();
        return id;
    }

    function removeTypingIndicator(id) {
        const el = document.getElementById(id);
        if (el) el.remove();
    }

    function scrollToBottom() {
        chatMessages.scrollTop = chatMessages.scrollHeight;
    }

    function escapeHtml(text) {
        if (!text) return '';
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    function showGuestPrompt() {
        if (document.querySelector('.guest-signup-prompt')) return;

        const promptDiv = document.createElement('div');
        promptDiv.className = 'message ai-message guest-signup-prompt';
        promptDiv.innerHTML = `
            <div class="message-avatar">
                💡
            </div>
            <div class="message-content" style="background: linear-gradient(135deg, #6C63FF, #5a52d5); color: white;">
                <div class="message-text" style="text-align: center; padding: 8px 0;">
                    <p style="font-size: 16px; font-weight: 600;">🌟 Enjoying GenialQuery?</p>
                    <p style="font-size: 14px; opacity: 0.9;">Create a free account to save your queries and access history!</p>
                    <div style="margin-top: 12px; display: flex; gap: 8px; justify-content: center; flex-wrap: wrap;">
                        <a href="/register" style="background: white; color: #6C63FF; padding: 8px 24px; border-radius: 8px; text-decoration: none; font-weight: 600; transition: all 0.3s ease;">Sign Up Free</a>
                        <button onclick="this.parentElement.parentElement.parentElement.parentElement.remove()" style="background: rgba(255,255,255,0.2); color: white; padding: 8px 16px; border-radius: 8px; border: 1px solid rgba(255,255,255,0.3); cursor: pointer; transition: all 0.3s ease;">Dismiss</button>
                    </div>
                </div>
            </div>
        `;
        chatMessages.appendChild(promptDiv);
        scrollToBottom();
    }

    // ============================================
    // GLOBAL FUNCTIONS (accessible from HTML)
    // ============================================

    window.copyToClipboard = function(text) {
        if (!text) {
            const btn = event.target.closest('.copy-btn');
            const sqlCode = btn ? btn.closest('.message-content').querySelector('.sql-code code') : null;
            if (sqlCode) {
                text = sqlCode.textContent;
            }
        }
        
        if (!text) {
            alert('No SQL to copy!');
            return;
        }
        
        text = text.replace(/```sql/g, '').replace(/```/g, '').trim();
        
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(() => {
                showCopySuccess(event.target.closest('.copy-btn'));
            }).catch(err => {
                console.error('Failed to copy:', err);
                fallbackCopy(text);
            });
        } else {
            fallbackCopy(text);
        }
    };

    function showCopySuccess(btn) {
        if (!btn) return;
        const original = btn.innerHTML;
        btn.innerHTML = '<i class="fas fa-check"></i> Copied!';
        btn.style.background = '#10b981';
        btn.style.color = 'white';
        setTimeout(() => {
            btn.innerHTML = original;
            btn.style.background = '';
            btn.style.color = '';
        }, 2000);
    }

    function fallbackCopy(text) {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        textarea.style.left = '-9999px';
        document.body.appendChild(textarea);
        textarea.select();
        
        try {
            document.execCommand('copy');
            showCopySuccess(document.querySelector('.copy-btn:hover') || document.querySelector('.copy-btn'));
        } catch (err) {
            console.error('Failed to copy:', err);
            alert('Could not copy to clipboard. Please copy the text manually.');
        }
        
        document.body.removeChild(textarea);
    }

    window.simulateRun = async function(evt) {
        // Runs the SQL read-only on the real database (was: random fake results)
        const e = evt || window.event;
        const btn = e.target.closest('.run-btn');
        const original = btn.innerHTML;
        const messageContent = btn.closest('.message-content');
        const sqlCode = messageContent.querySelector('.sql-code code');
        const sql = sqlCode ? sqlCode.textContent : '';
        const sqlContainer = messageContent.querySelector('.message-text');

        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Running query...';
        btn.disabled = true;

        const old = sqlContainer.querySelector('.query-results');
        if (old) old.remove();
        const resultDiv = document.createElement('div');
        resultDiv.className = 'query-results';

        try {
            const token = localStorage.getItem('access_token');
            const headers = { 'Content-Type': 'application/json' };
            if (token) headers['Authorization'] = `Bearer ${token}`;
            const response = await fetch('/api/execute', {
                method: 'POST', headers, body: JSON.stringify({ sql })
            });
            const data = await response.json();
            if (!response.ok || !data.success) {
                throw new Error(data.message || data.error || `HTTP ${response.status}`);
            }
            const head = data.columns.map(c => `<th style="padding: 6px 12px; text-align: left; border: 1px solid var(--border-color);">${escapeHtml(String(c))}</th>`).join('');
            const body = data.rows.length
                ? data.rows.map(r => `<tr>${r.map(v => `<td style="padding: 6px 12px; border: 1px solid var(--border-color);">${v === null ? '<em>NULL</em>' : escapeHtml(String(v))}</td>`).join('')}</tr>`).join('')
                : `<tr><td colspan="${data.columns.length || 1}" style="padding: 6px 12px;">No rows returned</td></tr>`;
            resultDiv.innerHTML = `
                <div style="margin-top: 12px; padding: 12px; background: var(--bg-primary); border-radius: 8px; border-left: 3px solid #10b981;">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                        <strong style="color: var(--text-primary);">📊 Query Results</strong>
                        <span style="font-size: 12px; color: var(--text-secondary);">${data.row_count} row(s)${data.truncated ? ' (first 200 shown)' : ''} · ${data.ms} ms</span>
                    </div>
                    <div style="overflow-x: auto;">
                        <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
                            <thead><tr style="background: var(--accent); color: white;">${head}</tr></thead>
                            <tbody>${body}</tbody>
                        </table>
                    </div>
                </div>`;
            btn.innerHTML = '<i class="fas fa-check"></i> Done!';
        } catch (err) {
            resultDiv.innerHTML = `<div style="margin-top: 12px; padding: 12px; border-radius: 8px; border-left: 3px solid #ef4444;">❌ ${escapeHtml(err.message)}</div>`;
            btn.innerHTML = original;
        }
        sqlContainer.appendChild(resultDiv);
        setTimeout(() => { btn.innerHTML = original; btn.disabled = false; }, 1500);
    };

    function generateSampleResults(sql) {
        if (!sql) {
            return { columns: ['message'], data: [{'message': 'No results to display'}], rowCount: 1 };
        }
        
        const sqlLower = sql.toLowerCase();
        let columns = ['id', 'name', 'email'];
        let data = [];
        
        if (sqlLower.includes('employee')) {
            columns = ['id', 'name', 'email', 'department', 'position', 'hire_date', 'salary'];
            data = [
                {'id': 1, 'name': 'John Doe', 'email': 'john.doe@company.com', 'department': 'Engineering', 'position': 'Senior Developer', 'hire_date': '2026-05-15', 'salary': 85000},
                {'id': 2, 'name': 'Jane Smith', 'email': 'jane.smith@company.com', 'department': 'Sales', 'position': 'Sales Manager', 'hire_date': '2026-05-20', 'salary': 78000},
                {'id': 3, 'name': 'Bob Johnson', 'email': 'bob.johnson@company.com', 'department': 'Marketing', 'position': 'Marketing Lead', 'hire_date': '2026-06-01', 'salary': 72000}
            ];
        } else if (sqlLower.includes('customer')) {
            columns = ['id', 'name', 'email', 'city', 'total_spent'];
            data = [
                {'id': 1, 'name': 'Acme Corp', 'email': 'info@acme.com', 'city': 'New York', 'total_spent': 25000},
                {'id': 2, 'name': 'TechStart Inc', 'email': 'contact@techstart.com', 'city': 'San Francisco', 'total_spent': 18000}
            ];
        } else if (sqlLower.includes('train') || sqlLower.includes('test') || sqlLower.includes('validation')) {
            columns = ['id', 'context', 'question', 'answer'];
            data = [
                {'id': 1, 'context': 'Machine learning is a subset of AI.', 'question': 'What is machine learning?', 'answer': 'A subset of AI'},
                {'id': 2, 'context': 'Python is a popular programming language.', 'question': 'Which language is popular?', 'answer': 'Python'},
                {'id': 3, 'context': 'Data science combines statistics and computing.', 'question': 'What does data science combine?', 'answer': 'Statistics and computing'}
            ];
        } else if (sqlLower.includes('count') || sqlLower.includes('sum') || sqlLower.includes('avg')) {
            columns = ['metric', 'value'];
            data = [
                {'metric': 'Total Records', 'value': 1247},
                {'metric': 'Average', 'value': 453.72},
                {'metric': 'Sum', 'value': 462387.50}
            ];
        } else {
            columns = ['id', 'name', 'created_at'];
            data = [
                {'id': 1, 'name': 'Record 1', 'created_at': '2026-06-20'},
                {'id': 2, 'name': 'Record 2', 'created_at': '2026-06-21'},
                {'id': 3, 'name': 'Record 3', 'created_at': '2026-06-22'}
            ];
        }
        
        data = data.slice(0, 5);
        return { columns: columns, data: data, rowCount: data.length };
    }

    // ============================================
    // INITIALIZE
    // ============================================

    // Check authentication on load
    checkAuth();

    // Expose logoutUser globally
    window.logoutUser = logoutUser;

    console.log('💡 GenialQuery loaded! Press Ctrl+Enter to send messages.');
});