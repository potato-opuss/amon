import { el } from '../dom.js';
import { icon } from '../icons.js';
import { button, emptyState, iconButton, pageHeader, statusBadge } from '../ui.js';
import { productRows } from '../analytics.js';
import { computeProfit } from '../profit.js';
import { localeFor } from '../format.js';
import { productWarnings } from '../calculators.js';
import { resultCallout, warningHints } from '../product-insights.js';

const filters = {
  query: '',
  sort: 'mostProfitable',
  category: '',
  lossOnly: false,
};

export function resetFilters() {
  filters.query = '';
  filters.sort = 'mostProfitable';
  filters.category = '';
  filters.lossOnly = false;
}

function normalized(value, language) {
  return String(value).toLocaleLowerCase(localeFor(language))
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '');
}

function filteredRows(ctx) {
  const term = normalized(filters.query.trim(), ctx.language);
  let rows = productRows(ctx.state);
  if (filters.category) rows = rows.filter((row) => row.product.category === filters.category);
  if (filters.lossOnly) rows = rows.filter((row) => row.metrics.netPerUnit < 0);
  if (term) {
    rows = rows.filter((row) => [
      row.product.name,
      row.product.category,
      row.product.note,
    ].some((value) => normalized(value, ctx.language).includes(term)));
  }
  const direction = filters.sort === 'leastProfitable' ? 1 : -1;
  rows.sort((a, b) => {
    if (filters.sort === 'name') {
      return a.product.name.localeCompare(b.product.name, localeFor(ctx.language));
    }
    if (filters.sort === 'newest') {
      return new Date(b.product.createdAt).getTime() - new Date(a.product.createdAt).getTime();
    }
    return (a.metrics.monthlyNet - b.metrics.monthlyNet) * direction;
  });
  return rows;
}

function simulator(ctx, product, metrics) {
  const id = `sim-${product.id}`;
  const initialPrice = Math.round(product.price);
  const max = Math.max(100, Math.ceil(product.price * 1.75));
  const range = el('input', {
    type: 'range',
    class: 'price-range',
    id,
    min: 1,
    max,
    step: 1,
    value: initialPrice,
    dataset: {
      role: 'sim-range',
      productId: product.id,
      originalPrice: String(product.price),
      initialPrice: String(initialPrice),
    },
  });
  const apply = button(ctx.t('products.applyPrice'), {
    action: 'apply-trial-price',
    variant: 'primary',
    disabled: true,
    dataset: { productId: product.id, price: String(product.price) },
  });
  apply.dataset.role = 'sim-apply';
  const detail = (role, label, value, className = '') => el('div', { class: 'sim-stat' }, [
    el('span', { class: 'sim-label', text: label }),
    el('strong', {
      class: ['money', className].filter(Boolean).join(' '),
      text: value,
      dataset: { role },
    }),
  ]);
  return el('details', { class: 'simulator' }, [
    el('summary', { class: 'simulator-summary' }, [
      el('span', { class: 'simulator-title' }, [icon('spark', { size: 17 }), ctx.t('products.whatIf')]),
      icon('chevronDown', { size: 18, className: 'summary-chevron' }),
    ]),
    el('div', { class: 'simulator-body' }, [
      el('p', { class: 'field-hint', text: ctx.t('products.whatIfHint') }),
      el('label', { class: 'sim-label', attrs: { for: id }, text: ctx.t('products.priceAt') }),
      range,
      el('div', { class: 'sim-grid' }, [
        detail('sim-price', ctx.t('products.priceAt'), ctx.money(product.price)),
        detail(
          'sim-net',
          ctx.t('products.netAt'),
          ctx.money(metrics.netPerUnit),
          metrics.netPerUnit >= 0 ? 'text-profit' : 'text-loss',
        ),
        detail(
          'sim-margin',
          ctx.t('products.marginAt'),
          ctx.percent(metrics.margin),
          metrics.margin >= 0 ? 'text-profit' : 'text-loss',
        ),
      ]),
      el('div', { class: 'sim-actions' }, [apply]),
    ]),
  ]);
}

function metric(label, value, className = '', note = null) {
  return el('div', { class: 'product-metric' }, [
    el('span', { class: 'metric-label', text: label }),
    el('strong', { class: ['metric-value', 'money', className].filter(Boolean).join(' '), text: value }),
    note ? el('span', { class: 'metric-note', text: note }) : null,
  ]);
}

function productCard(ctx, row) {
  const { product, metrics, stock } = row;
  const loss = metrics.netPerUnit < 0;
  const marginTone = metrics.netPerUnit < 0 ? 'loss' : metrics.margin > 0 ? 'profit' : 'neutral';
  const category = product.category || ctx.t('products.category.none');
  const actions = el('div', {
    class: 'product-tools',
    attrs: { role: 'group', 'aria-label': ctx.t('products.actions') },
  }, [
    iconButton('edit', ctx.t('products.editLabel', { name: product.name }), {
      action: 'edit-product', dataset: { productId: product.id },
    }),
    iconButton('copy', ctx.t('products.duplicateLabel', { name: product.name }), {
      action: 'duplicate-product', dataset: { productId: product.id },
    }),
    iconButton('trash', ctx.t('products.deleteLabel', { name: product.name }), {
      action: 'delete-product', dataset: { productId: product.id }, variant: 'ghost',
    }),
  ]);

  const badges = [];
  if (loss) badges.push(statusBadge(ctx.t('products.lossBadge'), 'loss'));
  if (stock.tracked && stock.out) badges.push(statusBadge(ctx.t('products.outOfStock'), 'loss'));
  else if (stock.tracked && stock.low) badges.push(statusBadge(ctx.t('products.lowStock'), 'warning'));

  let stockNode = null;
  if (stock.tracked) {
    const daysText = stock.out
      ? ctx.t('products.outOfStock')
      : stock.daysLeft !== null
        ? ctx.t('products.stockLeft', { count: stock.daysLeft })
        : ctx.t('products.stockUnavailable');
    stockNode = el('div', { class: 'product-stock' }, [
      icon('stock', { size: 16 }),
      el('span', { text: ctx.t('products.stockCount', { count: product.stock }) }),
      el('span', { class: 'stock-separator', attrs: { 'aria-hidden': 'true' }, text: '·' }),
      el('span', { class: stock.low ? 'text-loss' : 'text-muted', text: daysText }),
    ]);
  }

  const targetMissing = metrics.suggestedPrice === null;
  const lossReason = loss
    ? metrics.biggestCostKey
      ? ctx.t('products.lossReason', { cost: ctx.t(`cost.${metrics.biggestCostKey}`) })
      : ctx.t('products.lossReasonGeneric')
    : null;

  return el('article', {
    class: ['card', 'product-card', loss ? 'is-loss' : ''].filter(Boolean).join(' '),
    dataset: { productId: product.id },
  }, [
    el('div', { class: 'product-card-head' }, [
      el('div', { class: 'product-identity' }, [
        el('div', { class: 'product-meta' }, [
          el('span', { class: 'product-category', text: category }),
          ...badges,
        ]),
        el('h2', { class: 'product-name', text: product.name, title: product.name }),
      ]),
      actions,
    ]),
    el('div', { class: 'unit-economics' }, [
      el('div', { class: 'net-block' }, [
        el('span', { class: 'metric-label', text: ctx.t('products.netPerUnit') }),
        el('strong', {
          class: ['money', 'product-net', metrics.netPerUnit >= 0 ? 'text-profit' : 'text-loss'].join(' '),
          text: ctx.money(metrics.netPerUnit),
        }),
        el('span', { class: 'per-order', text: ctx.t('common.perOrder') }),
      ]),
      statusBadge(ctx.percent(metrics.margin), marginTone, 'margin-badge'),
    ]),
    resultCallout({
      t: ctx.t,
      metrics,
      money: ctx.money,
      number: ctx.number,
      units: product.units,
      showMonthly: false,
    }),
    warningHints(productWarnings(product), ctx.t),
    el('div', { class: 'product-metrics' }, [
      metric(ctx.t('products.breakEven'), metrics.breakEvenPrice === null
        ? ctx.t('common.notAvailable') : ctx.money(metrics.breakEvenPrice)),
      metric(ctx.t('products.suggested'), metrics.suggestedPrice === null
        ? ctx.t('products.targetMissing') : ctx.money(metrics.suggestedPrice)),
      metric(ctx.t('products.monthlyNet'), ctx.money(metrics.monthlyNet),
        metrics.monthlyNet >= 0 ? 'text-profit' : 'text-loss'),
      metric(ctx.t('products.yourPrice'), ctx.money(product.price)),
    ]),
    targetMissing
      ? el('div', { class: 'target-warning' }, [
        icon('alert', { size: 15 }),
        el('span', { text: ctx.t('products.targetExplanation') }),
      ])
      : null,
    lossReason
      ? el('div', { class: 'loss-reason' }, [
        icon('alert', { size: 16 }),
        el('span', { text: lossReason }),
      ])
      : null,
    stockNode,
    product.note ? el('p', { class: 'product-note', text: ctx.t('products.note', { note: product.note }) }) : null,
    simulator(ctx, product, metrics),
  ]);
}

export function render(ctx) {
  const headerActions = [
    button(ctx.t('products.add'), {
      iconName: 'plus', variant: 'primary', action: 'add-product',
    }),
    button(ctx.t('products.bulkAdd'), {
      iconName: 'upload', action: 'bulk-add',
    }),
    button(ctx.t('products.exportCsv'), {
      iconName: 'download', action: 'export-csv',
    }),
  ];

  if (ctx.state.products.length === 0) {
    return el('section', { class: 'view' }, [
      pageHeader(ctx.t('products.title'), ctx.t('products.subtitle'), headerActions),
      emptyState({
        iconName: 'products',
        title: ctx.t('products.empty.title'),
        body: ctx.t('products.empty.body'),
        actions: [
          button(ctx.t('products.add'), { iconName: 'plus', variant: 'primary', action: 'add-product' }),
          button(ctx.t('products.bulkAdd'), { iconName: 'upload', action: 'bulk-add' }),
          button(ctx.t('dashboard.empty.demo'), { iconName: 'spark', action: 'load-demo' }),
        ],
      }),
    ]);
  }

  const categories = [...new Set(ctx.state.products
    .map((product) => product.category)
    .filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, localeFor(ctx.language)));
  if (filters.category && !categories.includes(filters.category)) filters.category = '';

  const searchInput = el('input', {
    type: 'search',
    class: 'input search-input',
    id: 'product-search',
    value: filters.query,
    autocomplete: 'off',
    placeholder: ctx.t('products.searchPlaceholder'),
    attrs: { 'aria-label': ctx.t('products.searchLabel') },
  });
  const sortSelect = el('select', {
    class: 'select',
    id: 'product-sort',
    attrs: { 'aria-label': ctx.t('products.sortLabel') },
  }, [
    el('option', { value: 'mostProfitable', text: ctx.t('products.sort.mostProfitable') }),
    el('option', { value: 'leastProfitable', text: ctx.t('products.sort.leastProfitable') }),
    el('option', { value: 'newest', text: ctx.t('products.sort.newest') }),
    el('option', { value: 'name', text: ctx.t('products.sort.name') }),
  ]);
  sortSelect.value = filters.sort;
  const categorySelect = el('select', {
    class: 'select',
    id: 'product-category-filter',
    attrs: { 'aria-label': ctx.t('products.filterCategory') },
  }, [
    el('option', { value: '', text: ctx.t('products.allCategories') }),
    ...categories.map((category) => el('option', { value: category, text: category })),
  ]);
  categorySelect.value = filters.category;
  const lossCheckbox = el('input', {
    type: 'checkbox',
    checked: filters.lossOnly,
    id: 'loss-only',
  });
  const lossToggle = el('label', { class: 'toggle-check', attrs: { for: 'loss-only' } }, [
    lossCheckbox,
    el('span', { text: ctx.t('products.lossOnly') }),
  ]);
  const clear = button(ctx.t('common.clear'), {
    iconName: 'close', variant: 'ghost', className: 'toolbar-clear',
  });
  const count = el('p', {
    class: 'result-count',
    attrs: { role: 'status', 'aria-live': 'polite' },
  });

  const toolbar = el('section', { class: 'card filter-bar' }, [
    el('div', { class: 'search-wrap' }, [
      icon('search', { size: 18, className: 'search-icon' }),
      searchInput,
    ]),
    el('div', { class: 'filter-controls' }, [
      el('div', { class: 'filter-select' }, [
        el('label', { class: 'sr-only', attrs: { for: 'product-sort' }, text: ctx.t('products.sortLabel') }),
        sortSelect,
      ]),
      el('div', { class: 'filter-select' }, [
        el('label', { class: 'sr-only', attrs: { for: 'product-category-filter' }, text: ctx.t('products.filterCategory') }),
        categorySelect,
      ]),
      lossToggle,
      clear,
    ]),
    count,
  ]);

  const list = el('div', { class: 'product-grid', id: 'product-list' });

  const updateClear = () => {
    clear.hidden = !(filters.query || filters.category || filters.lossOnly || filters.sort !== 'mostProfitable');
  };
  const renderList = () => {
    const rows = filteredRows(ctx);
    count.textContent = ctx.t('products.results', { count: rows.length });
    updateClear();
    if (rows.length === 0) {
      const clearButton = button(ctx.t('products.noResults.clear'), {
        iconName: 'close', action: 'clear-product-filters',
      });
      list.replaceChildren(emptyState({
        iconName: 'search',
        title: ctx.t('products.noResults.title'),
        body: ctx.t('products.noResults.body'),
        actions: [clearButton],
      }));
      return;
    }
    list.replaceChildren(...rows.map((row) => productCard(ctx, row)));
  };

  searchInput.addEventListener('input', () => {
    filters.query = searchInput.value;
    renderList();
  });
  sortSelect.addEventListener('change', () => {
    filters.sort = sortSelect.value;
    renderList();
  });
  categorySelect.addEventListener('change', () => {
    filters.category = categorySelect.value;
    renderList();
  });
  lossCheckbox.addEventListener('change', () => {
    filters.lossOnly = lossCheckbox.checked;
    renderList();
  });
  clear.addEventListener('click', () => {
    resetFilters();
    searchInput.value = '';
    sortSelect.value = filters.sort;
    categorySelect.value = '';
    lossCheckbox.checked = false;
    renderList();
    searchInput.focus();
  });

  renderList();

  return el('section', { class: 'view' }, [
    pageHeader(ctx.t('products.title'), ctx.t('products.subtitle'), headerActions),
    toolbar,
    list,
  ]);
}

export function trialMetrics(state, product, price) {
  return computeProfit({ ...product, price }, {
    targetMargin: state.settings.targetMargin,
    vat: state.settings.vat,
  });
}
