import { analyzeBusiness } from './engine/risk-intelligence.mjs';

const examples = {
  bakery: [
    'Retail bakery with in-store pickup only.',
    'Retail bakery that delivers daily using three company-owned vans.'
  ],
  roofing: [
    'Commercial roofing contractor with 25 employees.',
    'Commercial roofing contractor with 25 employees, eight vehicles and subcontracted installation crews.'
  ],
  seafood: [
    'Fresh seafood wholesaler with cold storage and forklifts.',
    'Fresh seafood wholesaler with cold storage and daily deliveries in refrigerated trucks.'
  ],
  photography: [
    'Commercial photographer working in a studio.',
    'Commercial photographer using drones at customer sites.'
  ],
  uncertain: [
    'Office cleaning with no subcontractors or vehicles.',
    'Janitorial services with employees and subcontractors. May use vans.'
  ]
};
const $ = id => document.getElementById(id);
const sides = ['a', 'b'];
const inputs = sides.map(s => $('case-' + s));
const select = $('scenario');
let scenario = select.value;
const node = (tag, text, className) => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  e.textContent = text;
  return e;
};

function showIndustry(side, review) {
  const result = $('result-' + side);
  result.replaceChildren(node('div', 'Industry for review', 'caption'));
  if (!review.industries.length) {
    result.append(node('strong', review.reason === 'missing_description' ? 'Add a description' : 'No supported industry match'),
      node('p', 'Describe the main product or service and who buys it.'));
  }
  if (review.industries.length > 1) result.append(node('strong', 'Multiple candidates. Confirm the primary activity.'));
  for (const item of review.industries) {
    const title = node('div', item.label, 'result-title');
    title.append(node('span', 'NAICS ' + item.naics, 'code'), node('span', 'SIC ' + item.sic, 'code'));
    result.append(title, node('p', item.question));
  }
  for (const item of review.qualified.filter(x => x.naics)) {
    result.append(node('p', item.label + ' needs clarification. Check the wording before assigning a code.', 'qualified'));
  }
}

function showSimilar(side, review) {
  const list = $('neighbors-' + side);
  list.replaceChildren(node('h3', 'Business ' + side.toUpperCase()));
  if (!review.similar.length) list.append(node('p', 'No matching example.'));
  for (const ref of review.similar) {
    const card = node('div', '', 'neighbor');
    const heading = node('div', ref.label, 'neighbor-heading');
    heading.append(node('span', ref.similarity.toFixed(2)));
    const track = node('div', '', 'track');
    const bar = node('div', '');
    bar.style.width = (ref.similarity * 100) + '%';
    track.append(bar);
    card.append(heading, track, node('small', 'Shared · ' + ref.shared.join(' · ')));
    list.append(card);
  }
}

function mention(side, item) {
  const label = side.toUpperCase();
  const cell = node('div', '', side + ' mention');
  cell.dataset.side = label;
  cell.setAttribute('role', 'cell');
  cell.setAttribute('aria-label', 'Business ' + label);
  if (!item) cell.append(node('span', 'Unmentioned'));
  else {
    if (item.qualified) cell.append(node('span', 'Verify wording', 'qualified'));
    const span = item.evidence.find(e => e.qualified) || item.evidence[0];
    const phrase = node('button', span.text, 'phrase');
    phrase.type = 'button';
    phrase.setAttribute('aria-label', 'Locate “' + span.text + '” in business ' + label);
    phrase.onclick = () => {
      const input = $('case-' + side);
      input.focus();
      input.setSelectionRange(span.start, span.end);
    };
    cell.append(phrase);
  }
  return cell;
}

function compare(reviews) {
  const maps = reviews.map(r => new Map([...r.activities, ...r.qualified.filter(c => !c.naics)].map(c => [c.id, c])));
  const keys = new Set(maps.flatMap(m => [...m.keys()]));
  const matrix = $('matrix');
  matrix.replaceChildren();
  matrix.hidden = $('hint').hidden = !keys.size;
  if (!keys.size) {
    $('status').textContent = 'No supported activities detected. Add details such as equipment, staffing or deliveries.';
    return;
  }
  const header = node('div', '', 'row');
  header.setAttribute('role', 'row');
  for (const title of ['Activity', 'Business A', 'Business B', 'Question for the broker']) {
    const column = node('div', title);
    column.setAttribute('role', 'columnheader');
    header.append(column);
  }
  matrix.append(header);
  let different = 0;
  for (const id of keys) {
    const items = maps.map(m => m.get(id));
    if (items[0]?.qualified !== items[1]?.qualified) different++;
    const item = items[0] || items[1];
    const row = node('div', '', 'row');
    row.setAttribute('role', 'row');
    const name = node('strong', item.label);
    name.setAttribute('role', 'rowheader');
    const prompt = node('div', item.question);
    prompt.setAttribute('role', 'cell');
    row.append(name, ...sides.map((side, i) => mention(side, items[i])), prompt);
    matrix.append(row);
  }
  $('status').textContent = reviews.some(r => r.reason === 'missing_description')
    ? 'Add a second description to compare the activities.'
    : different === 1 ? 'One activity differs between the descriptions.'
    : different ? different + ' activities differ between the descriptions.'
    : 'Both descriptions have the same detected activity groups.';
}

function render() {
  const reviews = inputs.map(input => analyzeBusiness(input.value));
  sides.forEach((side, i) => {
    showIndustry(side, reviews[i]);
    showSimilar(side, reviews[i]);
  });
  compare(reviews);
  $('export').disabled = reviews.every(r => r.reason === 'missing_description');
}
function loadExample() {
  select.value = scenario;
  inputs.forEach((input, i) => { input.value = examples[scenario][i]; });
  render();
}
select.onchange = () => { scenario = select.value; loadExample(); };
$('reset').onclick = loadExample;
for (const input of inputs) input.oninput = () => { select.value = 'custom'; render(); };
$('export').onclick = () => {
  const businesses = inputs.map((input, i) => ({
    id: sides[i].toUpperCase(), description: input.value, review: analyzeBusiness(input.value)
  }));
  const json = JSON.stringify({ preview: true, businesses }, null, 2);
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'pagesignal-risk-comparison.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
loadExample();
