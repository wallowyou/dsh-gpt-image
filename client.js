/**
 * Browser half: a 设置 → GPT Image page with the endpoint, model, default size
 * and the SK. Settings fields live in the Host's volatile config; the SK goes
 * to the credentials service so it never reaches the profile patch.
 */
window.__ModuleLoader__.load({
  id: '@wallowyou/dsh-gpt-image',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    const NS = 'gptImage';
    const ENTRY = 'gpt-image';
    const FIELDS = ['baseUrl', 'model', 'size'];
    /** Models offered in the selector; the field still accepts any other id typed by hand. */
    const PRESET_MODELS = ['gpt-image-2.6-flare', 'gpt-image-2.6-sunburst'];
    const CUSTOM = '__custom__';

    const DICT = {
      zh: {
        title: 'GPT Image',
        hint: '填入 OpenAI 兼容的生图端点与 SK。模型生成时调用该端点的 /v1/images/generations。',
        baseUrl: 'API 地址',
        baseUrlHint: '例如 https://api.openai.com，或中转站根地址；末尾的 /v1 会自动去掉。',
        model: '模型',
        modelHint: 'flare 更快，适合草稿和反复试提示词；sunburst 适合复杂构图与成品。也可以直接输入其他模型 ID。',
        customModel: '自定义…',
        modelRequired: '请填写模型名。',
        size: '默认尺寸',
        sizeHint: '例如 1024x1024、1536x1024、1024x1536。',
        apiKey: 'API Key',
        apiKeyHint: '只保存在本机凭据存储，不会写入配置文件。',
        keySet: '已保存',
        keyUnset: '未保存',
        keyUnknown: '状态未知',
        save: '保存',
        saving: '保存中…',
        saved: '已保存。',
        saveFailed: '保存失败，请重试。',
        unavailable: '配置尚未就绪，稍后再试。',
        readonly: '当前配置为只读。',
        endpoint: '请求地址',
      },
      en: {
        title: 'GPT Image',
        hint: 'Set an OpenAI-compatible image endpoint and SK. Generation posts to /v1/images/generations on that endpoint.',
        baseUrl: 'API URL',
        baseUrlHint: 'e.g. https://api.openai.com, or a relay root. A trailing /v1 is removed.',
        model: 'Model',
        modelHint: 'flare is faster for drafts and prompt iteration; sunburst suits complex layouts and final renders. Any other model id can be typed in.',
        customModel: 'Custom…',
        modelRequired: 'Enter a model id.',
        size: 'Default size',
        sizeHint: 'e.g. 1024x1024, 1536x1024, 1024x1536.',
        apiKey: 'API key',
        apiKeyHint: 'Stored in the local credentials store; never written to configuration.',
        keySet: 'Saved',
        keyUnset: 'Not saved',
        keyUnknown: 'Unknown',
        save: 'Save',
        saving: 'Saving…',
        saved: 'Saved.',
        saveFailed: 'Saving failed; try again.',
        unavailable: 'Configuration is not ready yet.',
        readonly: 'This configuration is read-only.',
        endpoint: 'Endpoint',
      },
    };

    // Controls mirror the host's own settings fields: same tokens, 32px height,
    // 14px/22px text, 0.5px l4 hairline, a custom 12px chevron on selects, and the
    // primary button fill for Save. Class rules (not inline styles) so :focus,
    // :hover and ::placeholder behave like the rest of the settings panel.
    const CSS = `
      .gpi-root { padding: 8px 0 24px; max-width: 620px; }
      .gpi-title { margin: 0 0 6px; font-size: 15px; line-height: 22px; font-weight: 600; color: var(--dsw-alias-label-primary, inherit); }
      .gpi-intro { margin: 0 0 16px; font-size: 13px; line-height: 20px; color: var(--dsw-alias-label-secondary, rgba(127,127,127,0.95)); }
      .gpi-card { border: 0.5px solid var(--dsw-alias-settings-card-stroke, rgba(127,127,127,0.25)); background: var(--dsw-alias-settings-card-fill, transparent); border-radius: var(--dsw-radius-lg, 12px); padding: 16px 18px; }
      .gpi-field { margin-bottom: 18px; }
      .gpi-field:last-of-type { margin-bottom: 4px; }
      .gpi-label { display: block; margin-bottom: 6px; font-size: 13px; line-height: 18px; color: var(--dsw-alias-label-secondary, rgba(127,127,127,0.95)); }
      .gpi-hint { margin: 6px 0 0; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-tertiary, rgba(127,127,127,0.85)); }
      .gpi-input { box-sizing: border-box; width: 100%; height: 32px; padding: 0 10px; border: 0.5px solid var(--dsw-alias-border-l4, rgba(127,127,127,0.35)); border-radius: var(--dsw-radius-md, 8px); font: inherit; font-size: 14px; line-height: 22px; background: var(--dsw-alias-bg-layer-1, rgba(127,127,127,0.06)); color: var(--dsw-alias-label-primary, inherit); }
      .gpi-input:focus { outline: none; border-color: var(--dsw-alias-state-business-primary, #4c8dff); }
      .gpi-input::placeholder { color: var(--dsw-alias-label-dimmed, rgba(127,127,127,0.6)); }
      .gpi-input:disabled { opacity: 0.6; cursor: default; }
      .gpi-select { appearance: none; padding-right: 32px; max-width: 240px; cursor: pointer; background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12' fill='none'%3E%3Cpath d='M3 4.5L6 7.5L9 4.5' stroke='%2381858C' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E"); background-repeat: no-repeat; background-position: right 12px center; background-size: 12px 12px; }
      .gpi-key-row { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; }
      .gpi-dot { width: 8px; height: 8px; border-radius: 50%; flex: 0 0 auto; }
      .gpi-status { font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-tertiary, rgba(127,127,127,0.85)); }
      .gpi-actions { display: flex; align-items: center; gap: 12px; margin-top: 18px; }
      .gpi-button { height: 32px; padding: 0 14px; border: none; border-radius: var(--dsw-radius-md, 8px); font: inherit; font-size: 13px; cursor: pointer; background: var(--dsw-alias-button-primary-fill, #1f6feb); color: var(--dsw-alias-label-primary-foreground, #fff); }
      .gpi-button:hover:not(:disabled) { background: var(--dsw-alias-button-primary-hover, #2f7ff0); }
      .gpi-button:disabled { opacity: 0.6; cursor: default; }
      .gpi-message { font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-tertiary, rgba(127,127,127,0.85)); }
    `

    /** Settings navigation glyph: a photo frame with a sun, a ridge and a generation sparkle. */
    function SectionIcon(props) {
      const size = props && typeof props.size === 'number' ? props.size : 16;
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', 'aria-hidden': true,
        fill: 'none', stroke: 'currentColor', strokeWidth: 1.7,
        strokeLinecap: 'round', strokeLinejoin: 'round',
        style: { display: 'block' },
      },
      h('rect', { x: 2.6, y: 4.4, width: 16.4, height: 14.2, rx: 2.6 }),
      h('circle', { cx: 8.1, cy: 9.6, r: 1.5, fill: 'currentColor', stroke: 'none' }),
      h('path', { d: 'M3.2 17.2l4.6-4.6 3.4 3.4 2.6-2.6 4.4 4.4' }),
      h('path', { d: 'M19.4 2.2l.7 1.9 1.9.7-1.9.7-.7 1.9-.7-1.9-1.9-.7 1.9-.7z', fill: 'currentColor', stroke: 'none' }));
    }

    function buildCard(ctx, t) {
      const form = ctx.configForms.get(ENTRY);

      function readCredential(ref) {
        return ctx.remote.credentials.describe([ref]).then(
          (map) => (map && map[ref]) || undefined,
          () => undefined,
        );
      }

      function writeCredential(ref, value) {
        return ctx.remote.credentials.set(ref, value);
      }

      function Field(props) {
        return h('div', { className: 'gpi-field' },
          h('label', { className: 'gpi-label', htmlFor: props.id }, props.title),
          h('input', {
            id: props.id, className: 'gpi-input', value: props.value, placeholder: props.placeholder,
            disabled: props.disabled, spellCheck: false,
            type: props.type || 'text',
            onChange: (event) => { props.onChange(event.target.value); },
          }),
          props.hint ? h('p', { className: 'gpi-hint' }, props.hint) : null);
      }

      /** Model picker: a preset menu plus a free-text row when the saved id is not one of the presets. */
      function ModelField(props) {
        const current = String(props.value || '');
        const isPreset = PRESET_MODELS.includes(current);
        return h('div', { className: 'gpi-field' },
          h('label', { className: 'gpi-label', htmlFor: 'gpt-image-model' }, props.title),
          h('select', {
            id: 'gpt-image-model',
            className: 'gpi-input gpi-select',
            value: isPreset ? current : CUSTOM,
            disabled: props.disabled,
            onChange: (event) => {
              props.onChange(event.target.value === CUSTOM ? '' : event.target.value);
            },
          },
          ...PRESET_MODELS.map((model) => h('option', { key: model, value: model }, model)),
          h('option', { key: CUSTOM, value: CUSTOM }, props.customLabel)),
          isPreset ? null : h('input', {
            className: 'gpi-input', style: { marginTop: 8 }, value: current, spellCheck: false,
            placeholder: props.placeholder, disabled: props.disabled,
            onChange: (event) => { props.onChange(event.target.value); },
          }),
          props.hint ? h('p', { className: 'gpi-hint' }, props.hint) : null);
      }

      return function GptImageSection() {
        const [snap, setSnap] = React.useState(() => form.getSnapshot());
        const [draft, setDraft] = React.useState({});
        const [dirty, setDirty] = React.useState(false);
        const [keyText, setKeyText] = React.useState('');
        const [credential, setCredential] = React.useState(undefined);
        const [busy, setBusy] = React.useState(false);
        const [message, setMessage] = React.useState('');

        React.useEffect(() => form.subscribe(() => { setSnap(form.getSnapshot()); }), []);

        const value = (snap.value && typeof snap.value === 'object') ? snap.value : {};
        const ref = String(value.apiKeyEnv || 'GPT_IMAGE_API_KEY');

        React.useEffect(() => {
          let alive = true;
          let retry;
          const load = (attempt) => {
            readCredential(ref).then((info) => {
              if (!alive) return
              // A failed describe is "unknown", never "not saved": the key can be stored while the
              // remote namespace is still settling right after a page load or Host restart.
              if (info === undefined && attempt === 0) {
                retry = setTimeout(() => { load(1) }, 1200);
                return
              }
              setCredential(info)
            });
          };
          load(0);
          return () => { alive = false; if (retry !== undefined) clearTimeout(retry); };
        }, [ref]);

        React.useEffect(() => {
          if (!dirty && snap.status === 'ready') {
            setDraft({
              baseUrl: String(value.baseUrl || ''),
              model: String(value.model || ''),
              size: String(value.size || ''),
            });
          }
        }, [snap.status, snap.revision]);

        const edit = (field) => (next) => { setDirty(true); setDraft((prev) => ({ ...prev, [field]: next })); };
        const disabled = snap.status !== 'ready' || !snap.writable || busy;
        const base = String(draft.baseUrl || value.baseUrl || 'https://api.openai.com').trim().replace(/\/+$/, '').replace(/\/v1$/, '');

        const save = async () => {
          setBusy(true);
          setMessage('');
          try {
            if (draft.model !== undefined && String(draft.model).trim() === '') throw new Error(t('modelRequired'));
            for (const field of FIELDS) {
              const next = draft[field];
              if (next === undefined) continue;
              if (next === String(value[field] ?? '')) continue;
              const accepted = await form.set(field, next);
              if (!accepted) throw new Error(t('saveFailed'));
            }
            const key = keyText.trim();
            if (key !== '') {
              await writeCredential(ref, key);
              setKeyText('');
              setCredential(await readCredential(ref));
            }
            setDirty(false);
            setMessage(t('saved'));
          } catch (error) {
            setMessage((error && error.message) ? String(error.message) : t('saveFailed'));
          } finally {
            setBusy(false);
          }
        };

        const credentialState = credential === undefined ? 'unknown' : credential.configured === true ? 'set' : 'unset';
        const configured = credential !== undefined && credential.configured === true;
        const credentialLabel = credentialState === 'set' ? t('keySet') : credentialState === 'unset' ? t('keyUnset') : t('keyUnknown');
        const credentialDot = credentialState === 'set' ? '#2fbf71' : credentialState === 'unset' ? 'rgba(127,127,127,0.6)' : 'rgba(127,127,127,0.35)';

        return h('div', { className: 'gpi-root' },
          h('style', { dangerouslySetInnerHTML: { __html: CSS } }),
          h('h3', { className: 'gpi-title' }, t('title')),
          h('p', { className: 'gpi-intro' }, t('hint')),
          snap.status !== 'ready'
            ? h('p', { className: 'gpi-hint' }, t('unavailable'))
            : null,
          !snap.writable && snap.status === 'ready'
            ? h('p', { className: 'gpi-hint' }, t('readonly'))
            : null,
          h('div', { className: 'gpi-card' },
            h(Field, {
              id: 'gpt-image-base-url', title: t('baseUrl'), hint: t('baseUrlHint'),
              value: draft.baseUrl ?? String(value.baseUrl || ''), onChange: edit('baseUrl'), disabled,
              placeholder: 'https://api.openai.com',
            }),
            h(ModelField, {
              title: t('model'), hint: t('modelHint'), disabled,
              customLabel: t('customModel'), placeholder: 'gpt-image-2.6-flare',
              value: draft.model ?? String(value.model || ''),
              onChange: edit('model'),
            }),
            h(Field, {
              id: 'gpt-image-size', title: t('size'), hint: t('sizeHint'),
              value: draft.size ?? String(value.size || ''), onChange: edit('size'), disabled,
              placeholder: '1024x1024',
            }),
            h('div', { className: 'gpi-field' },
              h('label', { className: 'gpi-label', htmlFor: 'gpt-image-key' }, t('apiKey')),
              h('div', { className: 'gpi-key-row' },
                h('span', { title: credentialLabel, className: 'gpi-dot', style: { background: credentialDot } }),
                h('span', { className: 'gpi-status' }, credentialLabel)),
              h('input', {
                id: 'gpt-image-key', className: 'gpi-input', type: 'password',
                value: keyText, disabled: busy, autoComplete: 'off', spellCheck: false,
                placeholder: configured ? '••••••••' : 'sk-…',
                onChange: (event) => { setKeyText(event.target.value); },
              }),
              h('p', { className: 'gpi-hint' }, t('apiKeyHint'))),
            h('p', { className: 'gpi-hint' },
              t('endpoint') + '：' + base + '/v1/images/generations'),
            h('div', { className: 'gpi-actions' },
              h('button', { type: 'button', className: 'gpi-button', disabled, onClick: save },
                busy ? t('saving') : t('save')),
              message !== '' ? h('span', { className: 'gpi-message' }, message) : null)));
      };
    }

    return {
      inject: ['slots', 'locale', 'remote', 'remote.credentials', 'configForms'],
      apply(ctx) {
        const t = ctx.locale.bind(NS);
        ctx.effect(() => ctx.locale.register(NS, DICT), 'gpt-image: dictionaries');
        const Card = buildCard(ctx, t);
        ctx.effect(() => ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section', id: ENTRY, order: 60, label: () => t('title'),
        }, Card)), 'gpt-image: settings page');
        ctx.effect(() => ctx.slots.inject('settings.section.icon', () => ctx.slots.register({
          name: 'settings.section.icon', id: ENTRY, order: 60,
        }, SectionIcon)), 'gpt-image: settings icon');
      },
    };
  },
});
