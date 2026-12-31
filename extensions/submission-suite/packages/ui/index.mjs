const columns = {
  propertyAddress: 'Address', building: 'Building', contents: 'Contents',
  bi: 'Business income', locationTotal: 'Location TIV'
};
const titles = {
  namedInsured: 'Named insured', businessDescription: 'Business description', mailingAddress: 'Mailing address',
  effectiveDate: 'Effective date', locationCount: 'Declared locations', totalInsuredValue: 'Total insured value'
};
function format(value, key) {
  if (value == null || value === '') return '—';
  if (typeof value !== 'number' || key === 'locationCount') return String(value);
  const cents = value % 100;
  return '$' + ((value - cents) / 100).toLocaleString('en-US') + '.' + String(cents).padStart(2, '0');
}

function origin(source) {
  if (source.calculated) return 'Calculated from schedule';
  const position = source.sheet
    ? source.sheet + ' ' + (source.cell || 'row ' + source.row)
    : 'Page ' + source.page;
  return [source.document, position, source.location].filter(Boolean).join(' · ');
}

let instance = 0;

// DOM work is confined to mount. Packages can be imported in SSR and Node hosts.
export function mountSubmissionReview(host, options) {
  const doc = host.ownerDocument;
  const group = 'ps-source-' + (++instance);
  const element = (tag, text, cls) => {
    const el = doc.createElement(tag);
    if (text != null) el.textContent = text;
    if (cls) el.className = cls;
    return el;
  };
  const root = element('section', null, 'ps-review');
  root.setAttribute('aria-label', 'Submission review');
  const content = element('div');
  const status = element('p', null, 'ps-message');
  status.setAttribute('role', 'status');
  root.append(content, status);
  const drafts = new Map();
  let selected, activeDraft, shownVersion, shownRevision, disposed = false;

  function run(work) {
    if (disposed) return;
    try {
      status.textContent = '';
      work();
    } catch (error) {
      if (options.session.snapshot().version !== shownVersion) render();
      status.textContent = error.message;
      options.onError?.(error);
    }
  }

  function button(text, action, disabled = false) {
    const el = element('button', text);
    el.type = 'button';
    el.disabled = disabled;
    el.onclick = () => { if (content.contains(el)) run(action); };
    return el;
  }

  function citation(source, key) {
    const line = element('span', null, 'ps-source');
    line.append(element('strong', format(source.value, key)),
      element('small', origin(source)), element('span', source.evidence));
    return line;
  }

  function fieldValue(field, key) {
    const text = field.value === null && field.sources.length ? 'Needs review' : format(field.value, key);
    if (!field.sources.length) return element('span', text);
    const detail = element('details');
    detail.append(element('summary', text));
    for (const source of field.sources) detail.append(citation(source, key));
    return detail;
  }

  function schedule(locations) {
    const details = element('details');
    details.append(element('summary', 'Statement of values (' + locations.length + ')'));
    const table = element('table');
    table.append(element('caption', 'Property values in USD'));
    const head = table.createTHead().insertRow();
    for (const label of ['Location', ...Object.values(columns)]) head.append(element('th', label));
    const body = table.createTBody();
    let offset = 0;
    const more = button('Show more locations', () => {
      addRows();
      if (more.hidden) details.querySelector('summary').focus();
    });
    function addRows() {
      for (const location of locations.slice(offset, offset + 25)) {
        const row = body.insertRow();
        const th = element('th', location.location || 'No ID');
        th.scope = 'row';
        th.append(element('small', origin(location)));
        row.append(th);
        for (const key of Object.keys(columns)) row.insertCell().append(fieldValue(location.fields[key], key));
      }
      offset += 25;
      more.hidden = offset >= locations.length;
    }
    addRows();
    const scroll = element('div', null, 'ps-table');
    scroll.tabIndex = 0;
    scroll.append(table);
    details.append(scroll, more);
    return details;
  }

  function finding(view) {
    const list = view.result.findings;
    const issue = list.find(item => item.id === selected) ?? view.pending[0] ?? list[0];
    if (!issue) return element('p', 'No discrepancies detected.');
    selected = issue.id;
    const section = element('div');
    const nav = element('select');
    nav.setAttribute('aria-label', 'Discrepancy');
    for (const item of list) {
      const option = element('option', item.title + ' · ' + item.status);
      option.value = item.id;
      option.selected = item.id === issue.id;
      nav.append(option);
    }
    nav.onchange = () => {
      if (!content.contains(nav)) return;
      status.textContent = '';
      selected = nav.value;
      render(true);
    };
    const choices = element('fieldset');
    choices.append(element('legend', issue.title), element('p', issue.detail));
    if (issue.decision) choices.append(element('p', issue.decision.reviewer + ' · ' + issue.decision.note));
    const radios = [];
    issue.sources.forEach((source, index) => {
      const allowed = issue.allowed.includes(index);
      const row = element(allowed ? 'label' : 'div', null, 'ps-choice');
      if (allowed) {
        const radio = element('input');
        radio.type = 'radio';
        radio.name = group;
        radio.value = String(index);
        radio.checked = issue.decision?.index === index;
        radios.push(radio);
        row.append(radio);
      }
      row.append(citation(source, issue.id.split(':').at(-1)));
      choices.append(row);
    });
    const description = element('label', 'Reason or correction request');
    const note = element('textarea');
    note.maxLength = 500;
    note.rows = 2;
    note.value = drafts.get(issue.id) ?? '';
    activeDraft = { id: issue.id, note };
    description.append(note);
    choices.append(description);
    const decide = action => {
      const choice = radios.find(input => input.checked);
      if (action === 'select' && !choice) {
        radios[0].focus();
        throw Error('Select a source value.');
      }
      if (!note.value.trim()) {
        note.focus();
        throw Error('Enter a reason or a correction request.');
      }
      const decision = { action, reviewer: options.reviewer, note: note.value };
      if (action === 'select') decision.index = Number(choice.value);
      const next = options.session.decide(issue.id, decision, view.version);
      selected = next.pending.find(f => f.status === 'open')?.id ?? issue.id;
      render(true);
      status.textContent = action === 'request' ? 'Request recorded locally. Nothing was sent.' : 'Decision saved.';
      options.onChange?.(next);
    };
    if (radios.length) choices.append(button('Use selected value', () => decide('select')));
    choices.append(button('Request correction', () => decide('request')));
    if (issue.decision) choices.append(button('Reopen', () => decide('reopen')));
    section.append(nav, choices);
    return section;
  }

  function history(entries) {
    const details = element('details');
    details.append(element('summary', 'Review history'));
    const list = element('ol');
    for (const entry of entries) {
      const who = entry.reviewer || entry.documents?.join(', ');
      list.append(element('li', [entry.at, who, entry.action, entry.title, entry.note].filter(Boolean).join(' · ')));
    }
    details.append(list);
    return details;
  }

  function render(focus = false) {
    const view = options.session.snapshot();
    // Capture unsaved text before replacing the form. Decision history has
    // one entry per version, including decisions made in another embed.
    if (view.revision !== shownRevision) {
      drafts.clear();
      selected = null;
    } else {
      if (activeDraft) drafts.set(activeDraft.id, activeDraft.note.value);
      for (const change of view.history.slice(shownVersion)) {
        if (change.action === 'reviewed') drafts.clear();
        else if (change.id) drafts.delete(change.id);
      }
    }
    activeDraft = null;
    shownRevision = view.revision;
    shownVersion = view.version;
    const { fields, count, total, locations } = view.result;
    const heading = element('h2', fields.namedInsured?.value || 'Submission review');
    const overview = element('p', [
      view.documents.length + ' files', (count ?? '—') + ' locations', format(total) + ' insured',
      view.pending.length + ' pending', 'Revision ' + view.revision
    ].join(' · '));
    const info = element('details');
    info.append(element('summary', 'Documents and fields'));
    for (const file of view.documents) info.append(element('p', file.name + ' · ' + file.type));
    const facts = element('dl');
    for (const [key, field] of Object.entries(fields)) {
      const value = element('dd');
      value.append(fieldValue(field, key));
      facts.append(element('dt', titles[key] ?? key), value);
    }
    info.append(facts);
    const approve = button('Mark reviewed', () => {
      const next = options.session.approve(options.reviewer, view.version);
      render();
      content.querySelector('[data-export]')?.focus();
      status.textContent = 'Review complete.';
      options.onChange?.(next);
    }, Boolean(view.signoff) || view.pending.length > 0 || total == null || !view.documents.length);
    const output = button('Export JSON', () => {
      if (options.session.snapshot().version !== view.version) throw Error('The review changed. Check the new revision.');
      options.onExport(options.session.exportReviewed());
    }, !view.signoff || !options.onExport);
    output.dataset.export = '';
    content.replaceChildren(heading, overview, info, schedule(locations), history(view.history), finding(view),
      element('p', view.signoff ? 'Reviewed by ' + view.signoff.reviewer : 'Reviewer · ' + options.reviewer),
      approve, output);
    if (focus) content.querySelector('select')?.focus();
  }

  render();
  host.append(root);
  return {
    update(next) {
      if (disposed) return;
      const reset = options.session !== next.session || options.reviewer !== next.reviewer;
      options = next;
      const view = options.session.snapshot();
      if (reset || view.version !== shownVersion) {
        if (reset) shownRevision = undefined;
        selected = null;
        status.textContent = '';
        render();
      } else {
        content.querySelector('[data-export]').disabled = !options.onExport || !view.signoff;
      }
    },
    refresh() {
      if (!disposed) {
        status.textContent = '';
        render();
      }
    },
    destroy() {
      disposed = true;
      activeDraft = null;
      drafts.clear();
      root.remove();
    }
  };
}
