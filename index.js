/* Persona First Messages — сохранённые первые сообщения для каждой персоны */
(() => {
    const MODULE_NAME = 'persona_first_messages';

    const ctx = () => SillyTavern.getContext();
    const currentPersona = () => ctx().name1 || 'User';

    function getStore() {
        const { extensionSettings } = ctx();
        if (!extensionSettings[MODULE_NAME]) extensionSettings[MODULE_NAME] = {};
        if (!extensionSettings[MODULE_NAME].personas) extensionSettings[MODULE_NAME].personas = {};
        return extensionSettings[MODULE_NAME].personas;
    }
    function getList(persona) {
        const store = getStore();
        if (!store[persona]) store[persona] = [];
        return store[persona];
    }
    const save = () => ctx().saveSettingsDebounced();
    const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    let overlay = null;
    let state = { view: 'list', editId: null };

    function closeModal() {
        if (overlay) overlay.remove();
        overlay = null;
    }

    function openModal() {
        closeModal();
        state = { view: 'list', editId: null };
        overlay = document.createElement('div');
        overlay.id = 'pfm_overlay';
        overlay.addEventListener('click', onClick);
        document.body.appendChild(overlay);
        render();
    }

    function render() {
        if (!overlay) return;
        const persona = currentPersona();
        const list = getList(persona);
        let inner = '';

        if (state.view === 'edit') {
            const item = list.find((x) => x.id === state.editId);
            inner = `
                <div class="pfm_head"><b>${item ? 'Редактировать вариант' : 'Новый вариант'}</b>
                    <span class="pfm_persona">Персона: ${esc(persona)}</span></div>
                <div class="pfm_body">
                    <input id="pfm_title" class="text_pole" placeholder="Название (необязательно)" value="${esc(item?.title)}">
                    <textarea id="pfm_text" class="text_pole pfm_textarea" placeholder="Текст первого сообщения: характер персоны, отношения с ботом… Можно использовать {{user}} и {{char}}">${esc(item?.text)}</textarea>
                </div>
                <div class="pfm_foot">
                    <div class="menu_button" data-act="save">Сохранить</div>
                    <div class="menu_button" data-act="cancel">Отмена</div>
                </div>`;
        } else {
            const store = getStore();
            const others = Object.keys(store).filter((p) => p !== persona && store[p].length > 0);
            const items = list.length
                ? list.map((x) => `
                    <div class="pfm_item">
                        <div class="pfm_title">${esc(x.title)}</div>
                        <div class="pfm_preview">${esc(x.text)}</div>
                        <div class="pfm_btns">
                            <div class="menu_button" data-act="send" data-id="${x.id}">Отправить</div>
                            <div class="menu_button" data-act="insert" data-id="${x.id}">Вставить</div>
                            <div class="menu_button fa-solid fa-pen" data-act="edit" data-id="${x.id}" title="Изменить"></div>
                            <div class="menu_button fa-solid fa-trash" data-act="del" data-id="${x.id}" title="Удалить"></div>
                        </div>
                    </div>`).join('')
                : '<div class="pfm_empty">Для этой персоны ещё нет сохранённых вариантов.</div>';
            const copyBlock = others.length
                ? `<div class="pfm_copy">
                        <select id="pfm_copy_from" class="text_pole">
                            ${others.map((p) => `<option value="${esc(p)}">${esc(p)} (${store[p].length})</option>`).join('')}
                        </select>
                        <div class="menu_button" data-act="copy">Скопировать сюда</div>
                   </div>`
                : '';
            inner = `
                <div class="pfm_head"><b>Первые сообщения</b>
                    <span class="pfm_persona">Персона: ${esc(persona)}</span>
                    <span class="pfm_close fa-solid fa-xmark" data-act="close"></span></div>
                <div class="pfm_body">${items}${copyBlock}</div>
                <div class="pfm_foot">
                    <div class="menu_button" data-act="add"><i class="fa-solid fa-plus"></i>&nbsp;Добавить вариант</div>
                </div>`;
        }
        overlay.innerHTML = `<div class="pfm_modal">${inner}</div>`;
    }

    function useVariant(id, send) {
        const item = getList(currentPersona()).find((x) => x.id === id);
        if (!item) return;
        const c = ctx();
        if (send && c.characterId === undefined && !c.groupId) {
            toastr.warning('Сначала откройте чат с персонажем.');
            return;
        }
        const ta = document.getElementById('send_textarea');
        ta.value = item.text;
        ta.dispatchEvent(new Event('input', { bubbles: true }));
        closeModal();
        if (send) {
            setTimeout(() => document.getElementById('send_but')?.click(), 50);
        } else {
            ta.focus();
        }
    }

    function onClick(e) {
        if (e.target === overlay) return closeModal();
        const btn = e.target.closest('[data-act]');
        if (!btn) return;
        const act = btn.dataset.act;
        const id = btn.dataset.id;
        const persona = currentPersona();
        const list = getList(persona);

        switch (act) {
            case 'close': closeModal(); break;
            case 'send': useVariant(id, true); break;
            case 'insert': useVariant(id, false); break;
            case 'add': state = { view: 'edit', editId: null }; render(); break;
            case 'edit': state = { view: 'edit', editId: id }; render(); break;
            case 'cancel': state = { view: 'list', editId: null }; render(); break;
            case 'del':
                if (confirm('Удалить этот вариант?')) {
                    const i = list.findIndex((x) => x.id === id);
                    if (i >= 0) list.splice(i, 1);
                    save();
                    render();
                }
                break;
            case 'save': {
                const text = overlay.querySelector('#pfm_text').value.trim();
                let title = overlay.querySelector('#pfm_title').value.trim();
                if (!text) return toastr.warning('Текст не может быть пустым.');
                if (!title) title = text.replace(/\s+/g, ' ').slice(0, 40) + (text.length > 40 ? '…' : '');
                const item = list.find((x) => x.id === state.editId);
                if (item) { item.title = title; item.text = text; }
                else list.push({ id: uid(), title, text });
                save();
                state = { view: 'list', editId: null };
                render();
                break;
            }
            case 'copy': {
                const from = overlay.querySelector('#pfm_copy_from').value;
                (getStore()[from] || []).forEach((x) => list.push({ id: uid(), title: x.title, text: x.text }));
                save();
                render();
                toastr.success('Варианты скопированы.');
                break;
            }
        }
    }

    const CSS = `
#pfm_overlay{position:fixed!important;top:0!important;left:0!important;width:100vw!important;height:100vh!important;height:100dvh!important;
 z-index:99999!important;background:rgba(0,0,0,.65)!important;display:flex!important;align-items:center!important;justify-content:center!important;
 box-sizing:border-box!important;padding:12px!important;margin:0!important;transform:none!important}
#pfm_overlay .pfm_modal{width:100%;max-width:600px;max-height:100%;display:flex;flex-direction:column;box-sizing:border-box;
 background-color:#12151c;background-image:linear-gradient(var(--SmartThemeBlurTintColor,rgba(0,0,0,0)),var(--SmartThemeBlurTintColor,rgba(0,0,0,0)));
 color:var(--SmartThemeBodyColor,#ddd);border:1px solid var(--SmartThemeBorderColor,#555);border-radius:10px;overflow:hidden}
#pfm_overlay .pfm_head{display:flex;align-items:center;gap:10px;padding:10px 14px;border-bottom:1px solid var(--SmartThemeBorderColor,#555);flex-wrap:wrap;flex:0 0 auto}
#pfm_overlay .pfm_persona{opacity:.7;font-size:.9em}
#pfm_overlay .pfm_close{margin-left:auto;cursor:pointer;font-size:1.4em;padding:4px 10px}
#pfm_overlay .pfm_body{padding:10px 14px;overflow-y:auto;display:flex;flex-direction:column;gap:10px;flex:1 1 auto;min-height:0}
#pfm_overlay .pfm_foot{padding:10px 14px;border-top:1px solid var(--SmartThemeBorderColor,#555);display:flex;gap:8px;flex:0 0 auto}
#pfm_overlay .pfm_foot .menu_button,#pfm_overlay .pfm_btns .menu_button{white-space:nowrap;margin:0;width:auto}
#pfm_overlay .pfm_item{border:1px solid var(--SmartThemeBorderColor,#555);border-radius:8px;padding:8px 10px}
#pfm_overlay .pfm_title{font-weight:bold;margin-bottom:4px}
#pfm_overlay .pfm_preview{opacity:.75;font-size:.9em;white-space:pre-wrap;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
#pfm_overlay .pfm_btns{display:flex;gap:6px;margin-top:8px;flex-wrap:wrap}
#pfm_overlay .pfm_empty{opacity:.7;text-align:center;padding:16px 0}
#pfm_overlay .pfm_textarea{min-height:180px;height:40vh;height:40dvh;resize:vertical}
#pfm_overlay .pfm_copy{display:flex;gap:8px;align-items:center;margin-top:6px}
#pfm_overlay .pfm_copy select{flex:1}
`;

    function injectStyle() {
        if (document.getElementById('pfm_style')) return;
        const st = document.createElement('style');
        st.id = 'pfm_style';
        st.textContent = CSS;
        document.head.appendChild(st);
    }

    function init() {
        injectStyle();

        // Пункт в меню волшебной палочки
        const wandMenu = document.getElementById('extensionsMenu');
        if (wandMenu && !document.getElementById('pfm_wand_item')) {
            const w = document.createElement('div');
            w.id = 'pfm_wand_item';
            w.className = 'list-group-item flex-container flexGap5 interactable';
            w.tabIndex = 0;
            w.innerHTML = '<div class="fa-solid fa-comment-dots extensionsMenuExtensionButton"></div>Первые сообщения';
            w.addEventListener('click', () => {
                wandMenu.style.setProperty('display', 'none');
                openModal();
            });
            wandMenu.appendChild(w);
        }

        // Пункт в меню слева от поля ввода (≡ / карандаш)
        const optMenu = document.querySelector('#options .options-content');
        if (optMenu && !document.getElementById('pfm_options_item')) {
            const a = document.createElement('a');
            a.id = 'pfm_options_item';
            a.innerHTML = '<i class="fa-lg fa-solid fa-comment-dots"></i><span>Первые сообщения</span>';
            a.addEventListener('click', () => {
                document.getElementById('options')?.style.setProperty('display', 'none');
                openModal();
            });
            optMenu.appendChild(a);
        }

        // Панель в настройках расширений
        if (!document.getElementById('pfm_settings')) {
            const host = document.getElementById('extensions_settings2') || document.getElementById('extensions_settings');
            if (host) {
                const s = document.createElement('div');
                s.id = 'pfm_settings';
                s.innerHTML = `
                    <div class="inline-drawer">
                        <div class="inline-drawer-toggle inline-drawer-header">
                            <b>Первые сообщения персон</b>
                            <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>
                        </div>
                        <div class="inline-drawer-content">
                            <div class="menu_button" id="pfm_open_settings">Открыть список для текущей персоны</div>
                        </div>
                    </div>`;
                host.appendChild(s);
                s.querySelector('#pfm_open_settings').addEventListener('click', openModal);
            }
        }
    }

    jQuery(() => {
        init();
        // меню могут появляться чуть позже — пробуем ещё несколько раз
        let tries = 0;
        const t = setInterval(() => { init(); if (++tries > 15) clearInterval(t); }, 1000);
    });
})();
