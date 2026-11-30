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

    function init() {
        // Кнопка у поля ввода
        if (!document.getElementById('pfm_send_btn')) {
            const b = document.createElement('div');
            b.id = 'pfm_send_btn';
            b.className = 'fa-solid fa-comment-dots interactable';
            b.title = 'Первые сообщения персоны';
            b.tabIndex = 0;
            b.addEventListener('click', openModal);
            document.getElementById('leftSendForm')?.appendChild(b);
        }
        // Пункт в меню волшебной палочки
        if (!document.getElementById('pfm_wand_item')) {
            const w = document.createElement('div');
            w.id = 'pfm_wand_item';
            w.className = 'list-group-item flex-container flexGap5 interactable';
            w.tabIndex = 0;
            w.innerHTML = '<div class="fa-solid fa-comment-dots extensionsMenuExtensionButton"></div>Первые сообщения';
            w.addEventListener('click', () => {
                document.getElementById('extensionsMenu')?.style.setProperty('display', 'none');
                openModal();
            });
            document.getElementById('extensionsMenu')?.appendChild(w);
        }
        // Панель в настройках расширений
        if (!document.getElementById('pfm_settings')) {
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
            (document.getElementById('extensions_settings2') || document.getElementById('extensions_settings'))?.appendChild(s);
            s.querySelector('#pfm_open_settings').addEventListener('click', openModal);
        }
    }

    jQuery(() => init());
})();
