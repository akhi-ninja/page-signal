import { importDocuments, exampleFiles, template } from './files.mjs';
import { Submission } from './review.mjs';
import { labels, money } from './reconcile.mjs';

const $ = id => document.getElementById(id);
const panels = [...document.querySelectorAll('[data-panel]')];
function format(key, value) {
  if (value == null || value === '') return '—';
  if (typeof value !== 'number' || !money(key)) return String(value);
  const cents = value % 100;
  const whole = (value - cents) / 100;
  return '$' + whole.toLocaleString('en-US') + (cents ? '.' + String(cents).padStart(2, '0') : '');
}
let packet = new Submission(), sample = false, busy = false, selected = null, replace = null;

function el(tag, text, style) {
  const element = document.createElement(tag);
  if (text != null) element.textContent = text;
  if (style) element.className = style;
  return element;
}
function button(label, action, style = '') {
  const b = el('button', label, style);
  b.type = 'button';
  b.onclick = action;
  return b;
}
function message(text = '', error = false) {
  $('notice').textContent = text;
  $('notice').className = error ? 'error' : '';
}
function download(name, value, type) {
  const link = el('a');
  link.href = URL.createObjectURL(new Blob([value], { type }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
function show(panel) {
  for (const b of panels) {
    const active = b.dataset.panel === panel;
    $(b.dataset.panel).hidden = !active;
    b.setAttribute('aria-pressed', String(active));
  }
}

function sourceName(s) {
  if (s.calculated) return 'Calculated from schedule';
  return s.document + ' · ' + (s.sheet ? s.sheet + ' ' + (s.cell || 'row ' + s.row) : 'Page ' + s.page) +
    (s.location ? ' · Location ' + s.location : '');
}
function evidence(key, source) {
  const box = el('div', null, 'citation');
  box.append(el('small', sourceName(source)), el('strong', format(key, source.value)),
    el('span', source.evidence || 'No recorded value'));
  return box;
}

function inspect(issue) {
  const box = $('inspector');
  box.replaceChildren();
  if (!issue) {
    box.append(el('h2', packet.signoff ? 'Review complete' : 'Ready for final review'),
      el('p', 'Check the property schedule and source fields before export.'),
      button('View schedule', () => show('schedule')));
    return;
  }
  const key = issue.id.split(':').at(-1);
  box.append(el('h2', issue.title), el('p', issue.detail));
  const list = el('div', null, 'choices');
  issue.sources.forEach((source, index) => {
    const choose = issue.allowed.includes(index);
    const card = el(choose ? 'label' : 'div', null, 'choice');
    if (choose) {
      const radio = el('input');
      radio.type = 'radio';
      radio.name = 'source';
      radio.value = String(index);
      radio.checked = issue.decision?.index === index;
      card.append(radio);
    }
    card.append(evidence(key, source));
    list.append(card);
  });
  if (issue.sources.length) box.append(list);
  if (issue.decision) box.append(el('p', issue.decision.reviewer + ' · ' + issue.decision.note, 'decision'));
  const note = el('textarea');
  note.id = 'reason';
  note.maxLength = 500;
  note.rows = 2;
  note.placeholder = 'Record the evidence for your choice or describe what is missing.';
  const label = el('label', 'Reason or correction request');
  label.htmlFor = note.id;
  const actions = el('div', null, 'actions');
  function record(action) {
    const radio = box.querySelector('input:checked');
    if (action === 'select' && !radio) {
      message('Select a source value first.', true);
      list.querySelector('input')?.focus();
      return;
    }
    if (!note.value.trim()) { note.focus(); return message('Add a reason or correction request.', true); }
    if (!$('reviewer').value.trim()) { $('reviewer').focus(); return message('Enter your name or initials.', true); }
    try {
      packet.decide(issue.id, { action, index: Number(radio?.value), note: note.value, reviewer: $('reviewer').value });
      selected = packet.pending.find(f => f.status === 'open')?.id ?? issue.id;
      message(action === 'request' ? 'Saved for download. Nothing was sent.' :
        action === 'select' ? 'Decision saved. Totals have been checked again.' : 'Reopened for review.');
      render();
      $('inspector').focus();
    } catch (error) { message(error.message, true); }
  }
  if (issue.allowed.length) actions.append(button('Use selected value', () => record('select'), 'primary'));
  actions.append(button('Request correction', () => record('request')));
  if (issue.decision) actions.append(button('Reopen', () => record('reopen'), 'link'));
  box.append(label, note, actions);
}

function queue() {
  const { findings } = packet.result;
  const current = findings.find(f => f.id === selected) ?? packet.pending[0] ?? findings[0];
  selected = current?.id;
  $('issues').replaceChildren();
  $('progress').textContent = (findings.length - packet.pending.length) + ' / ' + findings.length;
  if (!findings.length) $('issues').append(el('p', 'No discrepancies detected.'));
  for (const issue of findings) {
    const b = button('', () => { selected = issue.id; message(); queue(); $('inspector').focus(); }, 'issue');
    b.setAttribute('aria-pressed', String(issue === current));
    b.append(el('span', issue.title), el('small', issue.status, 'tag ' + issue.status));
    $('issues').append(b);
  }
  $('requests').hidden = !packet.requests();
  inspect(current);
}

function detailsFor(key, field) {
  const value = format(key, field.value);
  if (!field.sources.length) return el('span', value);
  const details = el('details');
  details.append(el('summary', field.value === null ? 'Needs review' : value));
  for (const source of field.sources) details.append(evidence(key, source));
  return details;
}

function schedule() {
  const panel = $('schedule');
  const rows = packet.result.locations;
  panel.replaceChildren(el('h2', 'Statement of values'),
    el('p', 'Select an amount or address to inspect its source. All amounts are in USD. A dash indicates a missing value.'));
  if (!rows.length) return panel.append(el('p', 'Add a statement of values to see locations.'));
  const wrap = el('div', null, 'scroll'), table = el('table'), thead = table.createTHead().insertRow();
  const keys = ['propertyAddress', 'building', 'contents', 'bi', 'locationTotal'];
  for (const label of ['Location', ...keys.map(k => labels[k])]) thead.append(el('th', label));
  const body = table.createTBody();
  const more = button('Show more locations', next);
  let offset = 0;
  function next() {
    for (const location of rows.slice(offset, offset + 40)) {
      const tr = body.insertRow();
      const heading = el('th', location.location || 'No ID');
      heading.scope = 'row';
      heading.append(el('small', location.document + ' · ' + location.sheet + ' row ' + location.row));
      tr.append(heading);
      for (const key of keys) tr.insertCell().append(detailsFor(key, location.fields[key]));
    }
    offset += 40;
    more.hidden = offset >= rows.length;
  }
  next();
  wrap.append(table);
  panel.append(wrap, more);
}

function documents() {
  const panel = $('docs');
  panel.replaceChildren(el('h2', 'Source files'));
  packet.documents.forEach((doc, i) => {
    const row = el('div', null, 'file');
    const title = el('div');
    title.append(el('strong', doc.name), el('small', doc.type + ' · ' +
      (doc.rows ? doc.rows.length + ' rows' : doc.pageCount + ' page(s) · ' + doc.fields.length + ' fields')));
    row.append(title);
    if (!sample) {
      row.append(button('Replace', () => choose(i)), button('Remove', () => {
        if (!confirm(packet.documents.length === 1 ? 'Clear this submission and its history?' : 'Remove this file and reset the current decisions?')) return;
        try {
          if (packet.documents.length === 1) {
            packet = new Submission();
            $('reviewer').value = '';
          } else packet.change(packet.documents.filter((_, index) => index !== i));
          selected = null;
          render();
          message(packet.documents.length ? 'File removed. The revised evidence needs a new review.' : 'Submission cleared.');
        } catch (error) { message(error.message, true); }
      }));
    }
    panel.append(row);
  });
  panel.append(el('h2', 'Submission fields'));
  for (const [key, field] of Object.entries(packet.result.fields)) {
    const row = el('div', null, 'field');
    row.append(el('strong', labels[key]), detailsFor(key, field));
    panel.append(row);
  }
}
function history() {
  const panel = $('history');
  panel.replaceChildren(el('h2', 'Review history'), el('p', 'Local activity for this submission. File changes reset all active decisions.'));
  for (const entry of [...packet.history].reverse()) {
    const item = el('div', null, 'event');
    const action = { files: 'Files loaded', request: 'Correction requested', select: 'Value chosen', reopen: 'Reopened', reviewed: 'Review completed' };
    item.append(el('small', 'Revision ' + entry.revision + ' · ' + new Date(entry.at).toLocaleString()),
      el('strong', [action[entry.action], entry.title, entry.reviewer].filter(Boolean).join(' · ')));
    if (entry.selected) item.append(evidence(entry.id.split(':').at(-1), entry.selected));
    if (entry.documents || entry.note) item.append(el('p', entry.note || entry.documents.join(', ')));
    panel.append(item);
  }
}

function render() {
  const hasFiles = packet.documents.length > 0;
  const { fields, count, total } = packet.result;
  $('workspace').hidden = !hasFiles;
  $('empty').hidden = hasFiles;
  $('mode').textContent = sample ? 'Sample data' : '';
  $('insured').textContent = fields.namedInsured.value || 'Submission review';
  $('subtitle').textContent = hasFiles ? [fields.businessDescription.value, fields.effectiveDate.value ?
    'Effective ' + fields.effectiveDate.value : 'Check effective date', 'Revision ' + packet.revision].filter(Boolean).join('  ·  ') :
    'Compare an application, supporting documents and a statement of values.';
  $('add').textContent = sample || !hasFiles ? 'Start submission' : 'Add files';
  $('drop-label').textContent = 'Drop text PDFs, TXT, XLSX or CSV here' + (sample ? ' to replace the sample' : '');
  $('sample').hidden = sample;
  $('reset').hidden = !hasFiles;
  $('file-count').textContent = packet.documents.length;
  $('locations').textContent = count ?? '—';
  $('total').textContent = format('totalInsuredValue', total);
  $('pending').textContent = packet.pending.length;
  $('sign').disabled = !!packet.signoff || packet.pending.length > 0 || total === null;
  $('export').disabled = !packet.signoff;
  $('signoff-status').textContent = packet.signoff ? 'Reviewed by ' + packet.signoff.reviewer :
    packet.pending.length ? 'Resolve all pending items to enable export.' : 'Check the sources, then mark this revision reviewed.';
  if (hasFiles) { queue(); schedule(); documents(); history(); }
  else for (const id of ['issues', 'inspector', 'schedule', 'docs', 'history']) $(id).replaceChildren();
}

function choose(index = null) {
  replace = index;
  $('files').multiple = index === null;
  $('files').click();
}
async function load(files, demo = false, index = null) {
  if (busy || !files.length) return;
  if (!sample && packet.documents.length && (demo || packet.history.length > 1) &&
      !confirm(demo ? 'Discard the current submission and load the sample?' : 'File changes require a fresh review. Continue?')) return;
  busy = true;
  for (const id of ['add', 'sample', 'reset', 'workspace', 'export']) $(id).disabled = true;
  message('Reading files…');
  try {
    const incoming = await importDocuments(files);
    const next = demo || sample ? new Submission() : packet;
    const docs = [...next.documents];
    if (index === null) docs.push(...incoming);
    else docs.splice(index, 1, ...incoming);
    next.change(docs);
    if (next !== packet) $('reviewer').value = '';
    packet = next;
    selected = null;
    sample = demo;
    show('queue');
    message();
  } catch (error) {
    message('Import failed. The previous submission is unchanged. ' + error.message, true);
  } finally {
    busy = false;
    for (const id of ['add', 'sample', 'reset', 'workspace']) $(id).disabled = false;
    render();
  }
}
for (const b of panels) b.onclick = () => show(b.dataset.panel);
$('add').onclick = () => choose();
$('files').onchange = event => {
  const files = [...event.target.files];
  event.target.value = '';
  load(files, false, replace);
};
$('sample').onclick = () => load(exampleFiles(), true);
$('reset').onclick = () => {
  if (!sample && !confirm('Clear all files and review history in this tab?')) return;
  packet = new Submission();
  sample = false;
  selected = null;
  $('reviewer').value = '';
  message();
  render();
};
$('template').onclick = () => download('PageSignal-SOV.csv', template + '\r\n', 'text/csv');
$('requests').onclick = () => download('Correction-requests.txt', packet.requests(), 'text/plain');
$('sign').onclick = () => {
  try {
    packet.approveReview($('reviewer').value);
    render();
    message('Review complete. The reviewed JSON is ready to export.');
  } catch (error) { $('reviewer').focus(); message(error.message, true); }
};
$('export').onclick = () => {
  try {
    const result = { ...packet.exportReviewed(), sample };
    download('PageSignal-review.json', JSON.stringify(result, null, 2), 'application/json');
  } catch (error) { message(error.message, true); }
};
for (const type of ['dragover', 'drop']) $('drop').addEventListener(type, event => {
  event.preventDefault();
  if (type === 'drop') load([...event.dataTransfer.files]);
});
await load(exampleFiles(), true);
