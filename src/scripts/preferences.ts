// Visitor choices for theme, contrast and motion. Each one starts from the device setting.
// The styles only know media queries, so a choice rewrites the matching query: no duplicated CSS.
// Loaded as a classic script after the stylesheets, so the choice applies before the first paint.
(() => {
  const STORAGE_KEY = 'zi-preferences';
  const ALWAYS = '(min-width: 0px)';
  const NEVER = '(max-width: 0px) and (min-width: 1px)';

  // For each choice, the media features it decides and whether they should match.
  const CHOICES: Record<string, Record<string, Record<string, boolean>>> = {
    theme: {
      light: { 'prefers-color-scheme: light': true, 'prefers-color-scheme: dark': false },
      dark: { 'prefers-color-scheme: light': false, 'prefers-color-scheme: dark': true },
    },
    contrast: {
      standard: { 'prefers-contrast: more': false },
      more: { 'prefers-contrast: more': true },
    },
    motion: {
      full: {
        'prefers-reduced-motion: no-preference': true,
        'prefers-reduced-motion: reduce': false,
      },
      reduce: {
        'prefers-reduced-motion: no-preference': false,
        'prefers-reduced-motion: reduce': true,
      },
    },
  };

  const originalQueries = new WeakMap<CSSMediaRule, string>();

  function load(): Record<string, string> {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') ?? {};
    } catch {
      return {};
    }
  }

  function save(choices: Record<string, string>) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(choices));
    } catch {
      // Storage can be blocked: the choice then lasts until the page is left.
    }
  }

  function decidedFeatures(choices: Record<string, string>) {
    return Object.entries(CHOICES).reduce<Record<string, boolean>>(
      (features, [name, options]) => Object.assign(features, options[choices[name]]),
      {},
    );
  }

  function rewrite(rules: CSSRuleList, features: Record<string, boolean>) {
    for (const rule of rules) {
      if (rule instanceof CSSMediaRule) {
        const original = originalQueries.get(rule) ?? rule.media.mediaText;
        originalQueries.set(rule, original);
        rule.media.mediaText = original.replace(
          /\(([a-z-]+):\s*([a-z-]+)\)/g,
          (query, feature, value) => {
            const decided = features[`${feature}: ${value}`];
            if (decided === undefined) return query;
            return decided ? ALWAYS : NEVER;
          },
        );
      }
      if (rule instanceof CSSGroupingRule) rewrite(rule.cssRules, features);
      if (rule instanceof CSSImportRule && rule.styleSheet)
        rewrite(rule.styleSheet.cssRules, features);
    }
  }

  function apply(choices: Record<string, string>) {
    const features = decidedFeatures(choices);
    for (const sheet of document.styleSheets) rewrite(sheet.cssRules, features);
  }

  // The panel is hidden in the markup: without this script its controls would do nothing.
  function bindPanel() {
    const panel = document.querySelector<HTMLElement>('#preferences');
    if (!panel) return;
    const selects = [...panel.querySelectorAll('select')];
    const show = () => {
      const choices = load();
      for (const select of selects) select.value = choices[select.name] ?? '';
      // A stored value that no longer exists falls back to the device setting.
      for (const select of selects) if (select.selectedIndex < 0) select.value = '';
    };
    panel.addEventListener('change', () => {
      const choices = Object.fromEntries(selects.map((select) => [select.name, select.value]));
      save(choices);
      apply(choices);
    });
    show();
    panel.hidden = false;
    window.addEventListener('pageshow', show);
  }

  apply(load());
  document.addEventListener('DOMContentLoaded', bindPanel);
  // A page restored by the back button may predate the latest choice.
  window.addEventListener('pageshow', () => apply(load()));
})();
