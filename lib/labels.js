/**
 * Short display names for chart axes.
 *
 * The data carries the full SOC and NAICS titles, and those are what tooltips,
 * drill-downs and exports show. In a chart the label gutter is fixed, so the
 * longest of them were being cut mid-word -- "Installation, Maintenance & Repa…"
 * -- which reads as a defect rather than an abbreviation.
 *
 * Two things happen here. A handful of names have an editorial short form, and
 * everything else goes through rules that drop the qualifying clauses BLS titles
 * carry. `trunc` still runs afterwards as the backstop, so a name nobody has
 * shortened is cut rather than overrunning the gutter.
 */

/* Named explicitly, because no rule shortens these without reading oddly. The
   occupation groups are all here: they are the axis of several charts, so
   every one of them has to fit. */
const SHORT = {
  // Occupation groups (SOC major groups)
  'Healthcare Practitioners & Technical': 'Healthcare Practitioners',
  'Arts, Design, Entertainment & Media': 'Arts, Design & Media',
  'Installation, Maintenance & Repair': 'Installation & Repair',
  'Educational Instruction & Library': 'Education & Library',
  'Transportation & Material Moving': 'Transportation & Moving',
  'Business & Financial Operations': 'Business & Financial',
  'Life, Physical & Social Science': 'Life & Physical Science',
  'Office & Administrative Support': 'Office & Admin Support',

  // Industry sectors (NAICS)
  'Agriculture, Forestry, Fishing & Hunting': 'Agriculture & Forestry',

  // Occupations long enough to be cut even after the clauses come off
  'Secretaries and Administrative Assistants, Except Legal, Medical, and Executive':
    'Secretaries & Admin Assistants',
  'Laborers and Freight, Stock, and Material Movers, Hand': 'Laborers & Material Movers',
  'Market Research Analysts and Marketing Specialists': 'Market Research Analysts',
  'Bookkeeping, Accounting, and Auditing Clerks': 'Bookkeeping & Accounting Clerks',
  'Community and Social Service Specialists, All Other':
    'Community & Social Service Specialists',
  'Educational, Guidance, and Career Counselors and Advisors':
    'Education & Career Counselors',

  // Drawn on the VSCS alignment reach chart, where the rows are occupations
  // rather than groups and the full titles run to 85 characters.
  'Sales Representatives, Wholesale and Manufacturing, Technical and Scientific Products':
    'Technical Sales Representatives',
  // Its pair. Both are wholesale AND manufacturing, so shortening this one to
  // "Wholesale Sales Representatives" would invent a distinction that is not
  // the one BLS draws -- the whole difference between the two is whether the
  // products are technical. stripClauses takes the Except tail off and leaves
  // 49 characters, three past the gutter, which is why this needs a name.
  'Sales Representatives, Wholesale and Manufacturing, Except Technical and Scientific Products':
    'Non-Technical Sales Representatives',
  'First-Line Supervisors of Office and Administrative Support Workers':
    'Office & Admin Support Supervisors',
  // Both of these are drawn on Top jobs' Bottom 10, which is a click away from
  // the view the section opens on. Each is only two or three characters past
  // the gutter, which is the width a name has to miss by to be cut at all.
  'Clinical Laboratory Technologists and Technicians':
    'Clinical Lab Technologists & Technicians',
  // "Transport" rather than the house "Transportation" so that all three of
  // BLS's nouns survive: dropping one of storage or distribution would name a
  // narrower job than this is.
  'Transportation, Storage, and Distribution Managers':
    'Transport, Storage & Distribution Managers',
  'Electrical and Electronics Repairers, Commercial and Industrial Equipment':
    'Electrical & Electronics Repairers',
  'Heating, Air Conditioning, and Refrigeration Mechanics and Installers':
    'Heating & Air Conditioning Mechanics',
  'Substance Abuse, Behavioral Disorder, and Mental Health Counselors':
    'Substance Abuse Counselors',
  'Special Education Teachers, Kindergarten and Elementary School':
    'Special Education Teachers, Elementary',
  'Telecommunications Equipment Installers and Repairers': 'Telecoms Equipment Installers',
  'Computer Numerically Controlled Tool Programmers': 'CNC Tool Programmers',
  'Hairdressers, Hairstylists, and Cosmetologists': 'Hairdressers & Cosmetologists',
  'Healthcare Practitioners and Technical Workers': 'Other Healthcare Practitioners',
  'Automotive Service Technicians and Mechanics': 'Automotive Technicians & Mechanics',
};

/**
 * Strips the qualifying tail off a BLS title. These clauses exist to make a
 * title unambiguous within the full classification, which an axis label does not
 * have to do -- "Janitors and Cleaners, Except Maids and Housekeeping Cleaners"
 * is read off a chart as "Janitors and Cleaners".
 */
function stripClauses(s) {
  return s
    .replace(/,\s*(Except|Excluding)\b.*$/i, '')
    .replace(/,\s*All Other$/i, '')
    .trim();
}

/** The name to draw on a chart. Anything already short passes through untouched. */
export function shortLabel(s) {
  const str = String(s);
  if (SHORT[str]) return SHORT[str];
  const stripped = stripClauses(str);
  return SHORT[stripped] || stripped;
}
