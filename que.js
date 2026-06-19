/*!
* Que v1.0
* Universal click handler via data-attributes 
 * 
 * @author Serge Galich <gaserge@mail.ru>
 * @copyright 2026
 * @license MIT
 * @website http://qujs.ru/que/
 * 
 * @requires Qu
 */
(function(global) {
    'use strict';
    const LIB_NAME = 'Que';
    const ATTR = 'data-que-';
    const SEL = ATTR.slice(0, -1);
    const LEN = ATTR.length;

    if (global.Qu && global.Qu[LIB_NAME]) {
        global.Qu.debug(`⚠️ [${LIB_NAME}] Already registered`);
        return;
    }

    let Qu = null;

    const Module = {
        name: LIB_NAME,
        _initOnce: false,
        _debug: false, // по умолчанию true
        _actions: {},

        _config: {},

        _parse: function(el) {
            const cfg = {};
            for (let attr of el.attributes) {
                if (!attr.name.startsWith(ATTR)) continue;
                let key = attr.name.slice(LEN).replace(/-/g, '_');
                let val = attr.value;
                if (val === 'true') val = true;
                else if (val === 'false') val = false;
                else if (/^[0-9]+$/.test(val)) val = Number(val);
                else if (val.startsWith('{') || val.startsWith('[')) {
                    try { val = JSON.parse(val); } catch(e) {}
                }
                cfg[key] = val;
            }
            return cfg;
        },

        _getTarget: function(el, cfg) {
            const t = cfg.target;
            const action = cfg.action;
            const container = cfg.container 
                ? document.querySelector(cfg.container) 
                : el.closest(`[${SEL}-container]`) || el.parentElement;
        
            // Если target явно задан как 'self' или отсутствует, но действие НЕ switch – возвращаем сам элемент
            if (t === 'self') {
                return el;
            }
        
            // Для действия switch без явного target – определяем индекс по группе
            if (action === 'switch' && t === undefined) {
                if (!container) return null;
                const group = cfg.group;
                if (!group) return null;
                const btns = Array.from(document.querySelectorAll(`[${SEL}-group="${group}"]`));
                const index = btns.indexOf(el);
                if (index === -1) return null;
                return container.children[index] || null;
            }
        
            // Если target не указан для других действий – возвращаем сам элемент
            if (t === undefined) {
                return el;
            }
        
            if (!container) return null;
        
            // Явное ограничение одним элементом
            if (cfg.multiple === false) {
                if (typeof t === 'number') return container.children[t] || null;
                if (typeof t === 'string') return container.querySelector(t);
                return null;
            }
        
            // Числовой target – элемент по индексу
            if (typeof t === 'number') {
                return container.children[t] || null;
            }
        
            // Строковый target – селектор
            if (typeof t === 'string') {
                // Селектор с запятой – коллекция
                if (t.includes(',')) {
                    return container.querySelectorAll(t);
                }
                // Простой класс или тег – все элементы
                if (/^\.\w[\w-]*$/.test(t) || /^[a-z]+$/i.test(t)) {
                    return container.querySelectorAll(t);
                }
                // Иначе – один элемент
                return container.querySelector(t);
            }
        
            return null;
        },

        _applyToTarget: function(target, fn) {
            if (!target) return;
            if (target.nodeType === 1) {
                fn(target);
            } else if (target.length) {
                Array.from(target).forEach(el => fn(el));
            }
        },

        _builtin: {
            toggle: function(ctx) {
                const target = ctx.target;
                const cfg = ctx.cfg;
                const classes = [].concat(cfg.class || []);
                const attr = cfg.attr;
                const value = cfg.value;

                Module._applyToTarget(target, (el) => {
                    classes.forEach(c => el.classList.toggle(c));
                    if (attr) {
                        if (el.hasAttribute(attr)) el.removeAttribute(attr);
                        else el.setAttribute(attr, value || '');
                    }
                });
            },
            set: function(ctx) {
                const target = ctx.target;
                const cfg = ctx.cfg;
                const classes = [].concat(cfg.class || []);
                const attr = cfg.attr;
                const value = cfg.value;

                Module._applyToTarget(target, (el) => {
                    classes.forEach(c => el.classList.add(c));
                    if (attr) el.setAttribute(attr, value || '');
                });
            },
            remove: function(ctx) {
                const target = ctx.target;
                const cfg = ctx.cfg;
                const classes = [].concat(cfg.class || []);
                const attr = cfg.attr;

                Module._applyToTarget(target, (el) => {
                    classes.forEach(c => el.classList.remove(c));
                    if (attr) el.removeAttribute(attr);
                });
            },
            switch: function(ctx) {
                const {el, cfg} = ctx;
                const group = cfg.group;
                const active = cfg.active_class || 'is-active';
                const btns = Array.from(document.querySelectorAll(`[${SEL}-group="${group}"]`));
                btns.forEach(btn => {
                    const c = Module._parse(btn);
                    const t = Module._getTarget(btn, c);
                    if (btn === el) {
                        Module._applyToTarget(t, (targetEl) => {
                            targetEl.classList.add(active);
                            if (c.attr) targetEl.setAttribute(c.attr, c.value || '');
                        });
                        btn.classList.add(active);
                    } else {
                        Module._applyToTarget(t, (targetEl) => {
                            targetEl.classList.remove(active);
                            if (c.attr) targetEl.removeAttribute(c.attr);
                        });
                        btn.classList.remove(active);
                    }
                });
            },
            trigger: function(ctx) {
                const {el, cfg} = ctx;
                const ev = cfg.event;
                if (!ev) return;
                const detail = cfg.detail || {};
                Qu.trigger(el, ev, {detail});
            },
            eval: function(ctx) {
                const code = ctx.cfg.code;
                if (!code) return;
                try {
                    const fn = new Function('ctx', 'Qu', 'event', 'el', 'target', code);
                    fn(ctx, Qu, ctx.event, ctx.el, ctx.target);
                } catch (e) {
                    console.error('[' + LIB_NAME + '] eval error:', e);
                }
            }
        },

        _handler: function(e) {
            const el = e.target.closest(`[${SEL}]`);
            if (!el) return;

            const cfg = Module._parse(el);
            if (cfg.prevent_default) e.preventDefault();
            if (cfg.stop_propagation) e.stopPropagation();

            const target = Module._getTarget(el, cfg);
            const ctx = {el, event: e, cfg, target};

            const act = cfg.action;
            if (Module._builtin[act]) {
                Module._builtin[act](ctx);
            } else if (Module._actions[act]) {
                Module._actions[act](ctx);
            } else if (act === 'custom' && cfg.custom && Module._actions[cfg.custom]) {
                Module._actions[cfg.custom](ctx);
            }

            if (cfg.callback) {
                try {
                    const fn = new Function('ctx', 'Qu', 'event', 'el', 'target', cfg.callback);
                    fn(ctx, Qu, ctx.event, ctx.el, ctx.target);
                } catch (e) {
                    console.error('[' + LIB_NAME + '] callback error:', e);
                }
            }
        },

        config: function(options) {
            Object.assign(this._config, options);
            return this;
        },

        registerAction: function(name, fn) {
            if (typeof fn === 'function') {
                this._actions[name] = fn;
            }
        },

        init: function(quInstance, params = {}) {
            if (this._initOnce) return;
            this._initOnce = true;

            Qu = quInstance || Qu;
            this.config(params);

            Qu.on('click', `[${SEL}]`, this._handler);
        },

        loaded: function(quInstance) {
            Qu = quInstance;
            if (!this._initOnce) {
                this.init(quInstance);
            }
            Qu.debug(`📗 [${LIB_NAME}] loaded`);
        }
    };

    if (global.Qu) {
        global.Qu.lib(LIB_NAME, Module);
    } else {
        global._QuLibs = global._QuLibs || [];
        global._QuLibs.push({ name: LIB_NAME, instance: Module });
    }

})(typeof window !== 'undefined' ? window : global);