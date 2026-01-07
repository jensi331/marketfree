// Configuración de Supabase
const URL_DB = 'https://iktuqqsmdezgvqfwtcys.supabase.co';
const KEY_DB = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlrdHVxcXNtZGV6Z3ZxZnd0Y3lzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njc3MzgyNjgsImV4cCI6MjA4MzMxNDI2OH0.5mhYPm_PG9-oqwDVGVHy-62kfYJV5BuWYvQstcJk_Nk';
const client = supabase.createClient(URL_DB, KEY_DB);

class HubManager {
    constructor() {
        this.user = null;
        this.currentFilter = 'all';
        this.lastMessageTime = 0; // Control de anti-spam
        this.init();
    }

    async init() {
        const { data: { session } } = await client.auth.getSession();
        if (session) {
            await this.loadProfile(session.user.id);
        } else {
            this.fetchItems();
        }
        this.listenChat();
    }

    showAchievement(title, desc) {
        const container = document.getElementById('achievement-container');
        const id = Date.now();
        const html = `
            <div class="achievement-notification" id="ach-${id}">
                <div class="achievement-icon">🏆</div>
                <div class="achievement-text">
                    <div class="achievement-title">${title}</div>
                    <div class="achievement-name">${desc}</div>
                </div>
            </div>
        `;
        container.insertAdjacentHTML('beforeend', html);
        setTimeout(() => {
            const el = document.getElementById(`ach-${id}`);
            if(el) {
                el.style.opacity = '0';
                el.style.transition = '0.5s';
                setTimeout(() => el.remove(), 500);
            }
        }, 5000);
    }

    async loadProfile(id) {
        const { data } = await client.from('profiles').select('*').eq('id', id).single();
        if (data) {
            if (data.role === 'banned') return this.logout();
            this.user = data;
            document.getElementById('authScreen').classList.add('hidden');
            document.getElementById('userData').classList.remove('hidden');
            document.getElementById('userNameDisplay').innerText = data.username;
            document.getElementById('userCoins').innerText = data.coins;
            const tag = document.getElementById('roleTag');
            tag.innerText = data.role.toUpperCase(); 
            tag.className = `tag tag-${data.role}`;
            if (['owner', 'admin', 'colaborador'].includes(data.role)) {
                const nav = document.querySelector('.nav-bar');
                if (!document.getElementById('navPublish')) {
                    const btn = document.createElement('div');
                    btn.id = 'navPublish';
                    btn.className = 'nav-item';
                    btn.style.color = '#4caf50';
                    btn.style.borderColor = '#4caf50';
                    btn.innerText = '➕ PUBLICAR';
                    btn.onclick = () => this.filter('publish', btn);
                    nav.insertBefore(btn, nav.lastElementChild);
                }
            }
            if (['owner', 'admin'].includes(data.role)) {
                document.getElementById('adminBtn').classList.remove('hidden');
            }
            this.fetchItems();
            this.showAchievement("CONEXIÓN", `Bienvenido, ${data.username}`);
        }
    }

    async login() {
        const u = document.getElementById('logUser').value.trim();
        const p = document.getElementById('logPass').value;
        const { error } = await client.auth.signInWithPassword({ 
            email: `${u.toLowerCase()}@amt.com`, 
            password: p 
        });
        if (error) alert("Error de acceso."); 
        else location.reload();
    }

    async register() {
        const u = document.getElementById('regUser').value.trim();
        const p = document.getElementById('regPass').value;
        if(!u || p.length < 6) return alert("Datos inválidos.");
        const { error } = await client.auth.signUp({ 
            email: `${u.toLowerCase()}@amt.com`, 
            password: p 
        });
        if (error) alert(error.message); 
        else { alert("¡Cuenta creada!"); location.reload(); }
    }

    async fetchItems() {
        let q = client.from('items').select('*').order('created_at', { ascending: false });
        if(this.currentFilter !== 'all') q = q.eq('type', this.currentFilter);
        const { data } = await q;
        const g = document.getElementById('grid'); 
        g.innerHTML = '';
        const isAdmin = this.user && ['owner', 'admin'].includes(this.user.role);
        data?.forEach(i => {
            const deleteBtn = isAdmin ? `<button class="btn btn-red btn-small" onclick="amt.deleteItem(${i.id})">BORRAR</button>` : '';
            g.innerHTML += `
                <div class="card">
                    <img src="${i.image_url}" class="card-img" onerror="this.src='https://via.placeholder.com/300x160?text=SIN+IMAGEN'">
                    <div class="card-content">
                        <div style="display:flex; justify-content:space-between; align-items:flex-start;">
                            <h4 class="pixel-font" style="font-size:9px; margin-bottom:10px;">${i.title}</h4>
                            <span style="font-size:7px; color:var(--gold)">v${i.version || '1.0'}</span>
                        </div>
                        <div style="display:flex; justify-content:space-between; align-items:center;">
                            <span style="color:var(--mc-green); font-weight:bold; font-size:12px;">⛃ ${i.price}</span>
                            <div style="display:flex;">
                                ${deleteBtn}
                                <button class="btn" onclick="amt.buy(${i.id}, ${i.price}, '${i.link}', '${i.title}')">BAJAR</button>
                            </div>
                        </div>
                    </div>
                </div>`;
        });
    }

    async upload() {
        const t = document.getElementById('upTitle').value;
        const l = document.getElementById('upLink').value;
        const v = document.getElementById('upVersion').value;
        const file = document.getElementById('upFile').files[0];
        if (!t || !l || !file) return alert("Completa todos los campos.");
        try {
            const fileName = `${Date.now()}_${file.name}`;
            const { error: uploadError } = await client.storage.from('addons').upload(fileName, file);
            if (uploadError) throw uploadError;
            const { data: { publicUrl } } = client.storage.from('addons').getPublicUrl(fileName);
            const { error: insertError } = await client.from('items').insert([{ 
                title: t, type: document.getElementById('upType').value, image_url: publicUrl, 
                price: parseInt(document.getElementById('upPrice').value) || 0, link: l, 
                version: v || '1.0', author_id: this.user.id 
            }]);
            if (insertError) throw insertError;
            this.showAchievement("NUEVO APORTE", t);
            setTimeout(() => location.reload(), 2000);
        } catch (e) { alert("Error: " + e.message); }
    }

    async deleteItem(id) {
        if (!confirm("¿Eliminar aporte?")) return;
        const { error } = await client.from('items').delete().eq('id', id);
        if (error) alert("Error."); else this.fetchItems();
    }

    async handleChat(e) {
        if(e.key === 'Enter' && this.user) {
            const input = e.target;
            const msg = input.value.trim();
            const now = Date.now();
            const isAdmin = ['owner', 'admin'].includes(this.user.role);

            // VERIFICACIÓN DE MUTE DINÁMICO
            if (this.user.mute_until) {
                const timeLeft = Math.ceil((new Date(this.user.mute_until) - new Date()) / 1000);
                if (timeLeft > 0) {
                    input.value = '';
                    input.placeholder = `Muteado: espera ${timeLeft}s...`;
                    setTimeout(() => input.placeholder = "Escribe algo...", 3000);
                    return;
                }
            }

            if (!msg) return;

            // COMANDOS
            if (msg.startsWith('/') && isAdmin) {
                const args = msg.split(' ');
                const cmd = args[0].toLowerCase();
                if (cmd === '/give') this.adminGive(parseInt(args[1]) || 0);
                if (cmd === '/setrole' && this.user.role === 'owner') {
                    const { data: target } = await client.from('profiles').select('id').eq('username', args[2]).single();
                    if(target) await client.from('profiles').update({ role: args[1] }).eq('id', target.id);
                }
                input.value = ''; return;
            }

            // ANTI-SPAM (3 SEGUNDOS)
            const waitTime = 10000;
            if (now - this.lastMessageTime < waitTime && !isAdmin) {
                const remaining = Math.ceil((waitTime - (now - this.lastMessageTime)) / 1000);
                input.value = '';
                input.placeholder = `Espera ${remaining}s...`;
                setTimeout(() => input.placeholder = "Escribe algo...", 2000);
                return;
            }

            this.lastMessageTime = now;
            await client.from('messages').insert([{ 
                text: msg, user_name: this.user.username, role: this.user.role, user_id: this.user.id 
            }]);
            input.value = '';
            input.placeholder = "Escribe algo...";
        }
    }

    async adminGive(val) {
        const newC = this.user.coins + val;
        await client.from('profiles').update({ coins: newC }).eq('id', this.user.id);
        this.user.coins = newC;
        document.getElementById('userCoins').innerText = newC;
        this.showAchievement("ECONOMÍA", `${val > 0 ? '+' : ''}${val} GC`);
    }

    async clearGlobalChat() {
        if (confirm("¿Limpiar chat?")) await client.from('messages').delete().neq('user_id', 'SYSTEM');
    }

    listenChat() {
        client.from('messages').select('*').order('created_at', {ascending: false}).limit(20)
        .then(({data}) => data?.reverse().forEach(m => this.renderMsg(m)));
        client.channel('chat').on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, p => {
            if (p.eventType === 'INSERT') this.renderMsg(p.new);
            if (p.eventType === 'DELETE') document.getElementById('messages').innerHTML = '';
        }).subscribe();
    }

    renderMsg(m) {
        const box = document.getElementById('messages');
        const isAdmin = this.user && ['owner', 'admin'].includes(this.user.role);
        const click = isAdmin && m.user_id !== 'SYSTEM' ? `onclick="amt.openModMenu('${m.user_id}', '${m.user_name}')" style="cursor:pointer;"` : "";
        box.innerHTML += `<div class="msg-line"><strong ${click} class="msg-${m.role}">[${m.role.toUpperCase()}] ${m.user_name}:</strong> <span style="color:#eee">${m.text}</span></div>`;
        box.scrollTop = box.scrollHeight;
    }

    openModMenu(id, name) {
        if(this.user.id === id) return;
        document.getElementById('modTargetId').value = id;
        document.getElementById('modTargetName').innerText = name;
        document.getElementById('modModal').classList.remove('hidden');
    }

    async applyMod(type, time) {
        const tid = document.getElementById('modTargetId').value;
        if(type === 'mute') {
            const d = new Date(Date.now() + time * 60000).toISOString();
            await client.from('profiles').update({ mute_until: d }).eq('id', tid);
        } else if (type === 'ban') {
            await client.from('profiles').update({ role: 'banned' }).eq('id', tid);
        }
        document.getElementById('modModal').classList.add('hidden');
    }

    async buy(id, price, link, title) {
        if (!this.user) return alert("Inicia sesión.");
        if (this.user.coins < price) return alert("GC insuficientes.");
        if (confirm(`¿Comprar ${title}?`)) {
            const { error } = await client.from('profiles').update({ coins: this.user.coins - price }).eq('id', this.user.id);
            if (!error) { 
                this.user.coins -= price; 
                document.getElementById('userCoins').innerText = this.user.coins; 
                this.showAchievement("LOGRO OBTENIDO", "Contenido Descargado");
                window.open(link, '_blank'); 
            }
        }
    }

    async showTop() {
        this.currentFilter = 'top';
        document.getElementById('gridWrapper').classList.add('hidden');
        document.getElementById('uploadSection').classList.add('hidden');
        document.getElementById('topSection').classList.remove('hidden');
        const { data: p } = await client.from('profiles').select('id, username').eq('role', 'colaborador');
        const { data: i } = await client.from('items').select('author_id');
        const counts = {}; 
        i?.forEach(x => counts[x.author_id] = (counts[x.author_id] || 0) + 1);
        const div = document.getElementById('topList'); 
        div.innerHTML = '<h3 class="pixel-font" style="font-size:10px; color:var(--gold); text-align:center;">RANKING</h3><br>';
        p?.map(u => ({...u, c: counts[u.id] || 0})).sort((a,b) => b.c - a.c).forEach((u, idx) => { 
              div.innerHTML += `<div style="padding:10px; border-bottom:1px solid #222;">#${idx+1} ${u.username} - ${u.c} aportes</div>`; 
        });
    }

    filter(t, el) { 
        this.currentFilter = t; 
        document.querySelectorAll('.nav-item').forEach(x => x.classList.remove('active')); 
        el.classList.add('active'); 
        document.getElementById('uploadSection').classList.add('hidden');
        document.getElementById('gridWrapper').classList.remove('hidden');
        document.getElementById('topSection').classList.add('hidden');
        if (t === 'publish') {
            document.getElementById('uploadSection').classList.remove('hidden');
            document.getElementById('gridWrapper').classList.add('hidden');
        } else if (t === 'top') {
            this.showTop();
        } else {
            this.fetchItems(); 
        }
    }
    
    toggleChat() { 
        document.getElementById('chatContainer').classList.remove('hidden');
        document.getElementById('chatWindow').classList.toggle('hidden');
        this._checkVis();
    }
    
    toggleAdminMenu() {
        document.getElementById('chatContainer').classList.remove('hidden');
        document.getElementById('adminMenu').classList.toggle('hidden');
        this._checkVis();
    }

    _checkVis() {
        const cw = document.getElementById('chatWindow').classList.contains('hidden');
        const am = document.getElementById('adminMenu').classList.contains('hidden');
        if (cw && am) document.getElementById('chatContainer').classList.add('hidden');
    }

    toggleAuth(v) { 
        document.getElementById('loginForm').classList.toggle('hidden', v==='reg'); 
        document.getElementById('regForm').classList.toggle('hidden', v==='log'); 
    }

    async logout() { 
        await client.auth.signOut(); 
        location.reload(); 
    }
}

const amt = new HubManager();
