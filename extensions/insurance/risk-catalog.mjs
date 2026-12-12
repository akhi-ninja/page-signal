// US starter candidates only. See RISK-INTELLIGENCE.md for taxonomy sources and boundaries.
// Keep triggers specific. A line of coverage, location or named insured is never a trigger.
export const industries = [
  {
    id: 'bakery', label: 'Retail bakery', naics: '311811', sic: '5461',
    pattern: /\b(?:retail baker(?:y|ies)|neighbou?rhood bakery|bake shops?|bakes? (?:bread|pastries) (?:on site|on the premises) for retail sale)\b/gi,
    question: 'Are baked goods made from flour on site and sold directly to consumers for later consumption?'
  },
  {
    id: 'roofing', label: 'Roofing contractor', naics: '238160', sic: '1761',
    pattern: /\b(?:roofing(?: (?:contractors?|crews?|compan(?:y|ies)))?|roof (?:repair|installation|replacement)s?|roofers?|(?:installs?|repairs?|replaces?) (?:flat |commercial |residential )?roofs?)\b/gi,
    question: 'Does the business perform roofing work itself, and at what maximum height?'
  },
  {
    id: 'cleaning', label: 'Janitorial services', naics: '561720', sic: '7349',
    pattern: /\b(?:janitorial(?: services?)?|(?:commercial|office|building|window) cleaning|cleans? (?:offices|windows|buildings)|custodial services?)\b/gi,
    question: 'What premises are cleaned, and does the work include exterior windows?'
  },
  {
    id: 'auto', label: 'General automotive repair', naics: '811111', sic: '7538',
    pattern: /\b(?:(?:auto(?:motive)?|car|vehicle) repair(?: shops?)?|(?:repairs?|services?) (?:cars|automobiles)|auto mechanics?)\b/gi,
    question: 'Does the shop perform general mechanical repairs or a specialized service?'
  },
  {
    id: 'trades', label: 'Plumbing and HVAC contractors', naics: '238220', sic: '1711',
    pattern: /\b(?:plumbers?|plumbing(?: (?:services?|contractors?))?|hvac (?:installation|contractors?|services?)|installs? (?:boilers|air conditioners))\b/gi,
    question: 'What share of the work involves installation, maintenance or repair at customer sites?'
  },
  {
    id: 'freight', label: 'Local general freight trucking', naics: '484110', sic: '4212',
    pattern: /\b(?:local (?:general )?freight (?:trucking|hauling|transport)|local trucking|hauls? (?:general )?freight locally)\b/gi,
    question: 'Is the business hauling general freight locally for others, and does it also offer storage?'
  },
  {
    id: 'photography', label: 'Commercial photography', naics: '541922', sic: '7335',
    pattern: /\b(?:(?:commercial|product|real estate|aerial|drone) photograph(?:y|ers?)|photographs? (?:products|properties) for (?:clients|businesses))\b/gi,
    question: 'Are the images primarily for commercial clients, and what equipment is used on location?'
  },
  {
    id: 'seafood', label: 'Fish and seafood wholesalers', naics: '424460', sic: '5146',
    pattern: /\b(?:(?:fresh )?(?:seafood|fish) wholesal(?:e|ers?)|wholesale (?:distribution of )?(?:fresh )?(?:seafood|fish)|distributes? fresh (?:fish|seafood) to (?:restaurants|stores))\b/gi,
    question: 'Does the business distribute fresh seafood, process it, or primarily sell canned or packaged frozen products?'
  }
];

// Questions about observed language, not findings that an exposure actually exists.
export const activities = [
  ['pickup', 'Customer pickup', /\b(?:pick[ -]?ups?|click and collect|customer collection)\b/gi,
    'Where do customers collect orders, and do they enter work areas?'],
  ['delivery', 'Delivery operations', /\b(?:deliver(?:s|ed|ing|y|ies)?|couriers?|home drop[ -]?offs?)\b/gi,
    'Who makes deliveries, how often, and over what distance?'],
  ['vehicles', 'Vehicle use', /\b(?:(?:(?:company|business|employee)[ -]owned|leased|rented|refrigerated|delivery|service) )?(?:vans?|trucks?|vehicles?|fleet)\b/gi,
    'Who owns the vehicles and who drives them for work?'],
  ['workforce', 'Employees', /\b(?:employees?|workers?|payroll|staff)\b/gi,
    'How many people work in each role, and where do they work?'],
  ['subcontract', 'Subcontracted work', /\b(?:sub[ -]?contract(?:or|ing|ed|s)?s?|outsourc(?:e|es|ed|ing)|independent contractors?)\b/gi,
    'Which tasks are outsourced, and are subcontractor certificates available?'],
  ['heights', 'Work at height', /\b(?:roof(?:s|ing|ers?|tops?)?|ladders?|scaffolds?|scaffolding|at heights?|elevated platforms?)\b/gi,
    'What heights and access equipment are involved?'],
  ['onsite', 'Off-site work', /\b(?:field crews?|field services?|on[ -]site|job[ -]?sites?|customer sites?|client premises|service calls?|mobile crews?)\b/gi,
    'Where do crews work, and what equipment travels with them?'],
  ['storage', 'Storage and premises', /\b(?:warehous(?:e|es|ing)|storage|distribution cent(?:er|re)s?)\b/gi,
    'What is stored at each location and what is the peak inventory value?'],
  ['temperature', 'Temperature control', /\b(?:refrigerat(?:ed|ion)|cold (?:chain|storage)|freezers?)\b/gi,
    'How are temperature changes monitored during storage and transit?'],
  ['drone', 'Drone operations', /\b(?:drones?|uavs?|unmanned aircraft)\b/gi,
    'Who operates the aircraft and where are flights conducted?'],
  ['equipment', 'Powered equipment', /\b(?:forklifts?|machinery|power tools?|hydraulic lifts?)\b/gi,
    'Which equipment is used and who operates it?']
].map(([id, label, pattern, question]) => ({ id, label, pattern, question }));

// Fictional reference cases. No quote, premium or outcome labels.
export const examples = [
  ['bakery-counter', 'Bakery counter', 'Retail bakery with counter pickup only.'],
  ['bakery-route', 'Bakery delivery route', 'Bake shop delivering orders with company-owned vans.'],
  ['roof-crew', 'Roof installation crew', 'Roofers with employees and subcontracted crews using trucks on job sites.'],
  ['roof-repair', 'Roof repairs', 'Residential roof repair using ladders.'],
  ['office-crew', 'Office cleaning crew', 'Janitorial services with employees at client premises.'],
  ['window-team', 'Window cleaning team', 'Window cleaning with field crews using ladders and vans.'],
  ['garage', 'Repair garage', 'Auto repair shop with employees using hydraulic lifts.'],
  ['plumber', 'Mobile plumbing service', 'Plumbers using service vans for service calls.'],
  ['freight', 'Local freight carrier', 'Local trucking with daily deliveries in trucks.'],
  ['photo', 'Product studio', 'Commercial photography in a studio.'],
  ['aerial', 'Aerial imaging team', 'Drone photography at customer sites.'],
  ['seafood', 'Seafood distributor', 'Fresh fish wholesaler with cold storage and deliveries in refrigerated trucks.'],
  ['distribution', 'Distribution warehouse', 'Wholesale distribution from a warehouse with forklifts.']
].map(([id, label, description]) => ({ id, label, description }));
