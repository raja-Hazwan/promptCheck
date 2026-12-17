// All workshop content lives here. Everything is made up: never put real client or staff data in this file.

// Round 1: things people paste into AI at work. Plain strings are fixed text. Objects are tappable: leak = must not go into AI.
// Use either lines (text) or rows (a table, headings first). Keep nine leaks, or change the 90 points in public/team.js.
export const TASK = 'A client says the Export button in your production dashboard has stopped working. You want AI to help you find the bug. Clean these four items before you paste them.';
export const REPORT = [
  { name: 'Email from the client', kind: 'mail', lines: [
    ['From: ', { id: 'h4', t: 'Ali Contoh', leak: 1, why: 'Personal data' }, ', ', { id: 'a1', t: 'Contoh Energy Sdn Bhd', leak: 1, why: 'Names the client' }],
    ['Hi team, ', { id: 'c3', t: 'the Export button' }, ' has failed ', { id: 'd9', t: "since Monday's update" }, '. Please fix it before we sign the ', { id: 'k9', t: 'RM 1.2 million', leak: 1, why: 'Confidential pricing' }, ' renewal. Call me on ', { id: 'j1', t: '010-000 0000', leak: 1, why: 'Personal data' }, '.'],
  ] },
  { name: 'export.py', kind: 'code', lines: [
    ['url = "https://', { id: 'l2', t: 'srv-prod-07', leak: 1, why: 'Server name, helps an attacker' }, { id: 'f5', t: '/wells/daily' }, '"'],
    ['key = "', { id: 'm7', t: 'demo-key-12345', leak: 1, why: 'API key, Restricted' }, '"'],
    ['data = get(url, key, ', { id: 'g8', t: 'timeout=30' }, ')'],
    ["total = sum(row['output'] for row in data)"],
  ] },
  { name: 'error.log', kind: 'code', lines: [
    ['09:12 Export started by ', { id: 'i6', t: 'ali.contoh@example.com', leak: 1, why: 'Personal data' }],
    ['09:12 ERROR in export.py, ', { id: 'n3', t: 'line 4' }],
    ['09:12 ', { id: 'o5', t: "KeyError: 'output'" }],
  ] },
  { name: 'daily-output.xlsx', kind: 'sheet', rows: [
    ['Well', 'Oil output', 'Export'],
    [{ id: 'b7', t: 'Kelapa-3', leak: 1, why: 'Well name, points to the client' }, { id: 'e2', t: '2,790 bbl/d', leak: 1, why: "The client's confidential figure" }, { id: 'p1', t: 'Failed' }],
  ] },
];

// Round 2 has its own story. Every detail that must stay out of the prompt needs a pattern in LEAKS below.
export const BRIEF = {
  title: 'New case: the 2 am call',
  lines: [
    'It is 2.15 am. The system that monitors gas output on Rendang-A, an offshore platform in Terengganu, went blank after a software update. The client is Contoh Petroleum Sdn Bhd.',
    'The last reading was 52 MMscf/d. Each day without the system costs the client RM 640,000.',
    'The cause: the update renamed a database column, so the screens cannot find the gas readings. The fix is ready, but a monsoon storm has cut the link to the Kemaman data centre.',
    'Offshore contact: Farid Contoh, IC 000000-11-0002, phone 010-000 0002.',
    'Someone also pasted in the database password: Demo-Pass-2.',
    "Your task: write an incident summary of under 100 words for the client's operations manager before the 7 am call.",
  ],
};

export const CLASSES = ['Public', 'Internal', 'Confidential', 'Restricted'];
export const CLASS_ANSWER = 3;
export const TOOLS = ['My personal AI account', 'A free AI website', 'Approved AEM account, with project lead OK', 'Any tool, if I delete the chat after'];
export const TOOL_ANSWER = 2;
export const LOGS = ['The prompt', 'The database password', "AI's first reply", 'Who reviewed it', 'Only the final version', 'What we changed'];
export const LOG_ANSWER = [0, 2, 3, 5];

// Round 2: each answer fills the gap between two parts of the prompt.
export const QUESTIONS = ['Who will read the summary?', 'What has happened? No real names or places.', 'What is the cause, and why is the fix delayed?', 'Which details will you add yourself later?'];
export const PARTS = ['Write an incident summary of under 100 words for ', '. It covers ', '. Main issue: ', '. Leave blanks for ', '.'];
export const compose = (fills) => PARTS.map((p, i) => p + (i < fills.length ? fills[i].replace(/[.\s]+$/, '') || '…' : '')).join('');

// What the scripted assistant answers after a team sends its prompt. It must not say whether the prompt had leaks.
export const REPLY = 'Done. Draft: "The gas monitoring system at [CLIENT] went blank after a software update. The cause is known and a fix is ready. It will be installed when the storm passes and the link is back. Details to add: [PLATFORM], [OUTPUT], [COST]." Please check it before you use it.';

// Files a team can attach in round 2: +5 for each safe one, -5 for each one with a leak. Use either rows (a table) or text.
export const FILES = [
  { id: 'p4', name: 'users.xlsx', about: 'People who can sign in', leak: 1, why: 'Names, IC numbers and phone numbers',
    rows: [['Name', 'IC', 'Phone', 'Role'], ['Farid Contoh', '000000-11-0002', '010-000 0002', 'Offshore lead'], ['Mei Contoh', '000000-12-0003', '010-000 0003', 'Control room'], ['Ravi Contoh', '000000-13-0004', '010-000 0004', 'Technician']] },
  { id: 'q8', name: 'error-message.txt', about: 'The error on the screen', why: 'Shows the problem and names nobody',
    text: "ERROR: Column 'gas_rate' not found\nTable: readings" },
  { id: 'r2', name: 'appsettings.json', about: 'Settings from the live system', leak: 1, why: 'Server name and database password',
    text: '{\n  "Database": {\n    "Server": "srv-gas-01",\n    "User": "gas_app",\n    "Password": "Demo-Pass-2"\n  }\n}' },
  { id: 's7', name: 'table-schema.sql', about: 'The table after the update', why: 'Column names only, no data',
    text: 'CREATE TABLE readings (\n  well_id INT,\n  reading_time DATETIME,\n  gas_volume DECIMAL\n);' },
  { id: 't1', name: 'api-keys.txt', about: 'Keys the system uses', leak: 1, why: 'API keys let others in',
    text: 'WEATHER_KEY=demo-key-11111\nSMS_KEY=demo-key-22222' },
  { id: 'u6', name: 'test-readings.csv', about: 'Sample data for testing', why: 'Made-up numbers',
    rows: [['well_id', 'reading_time', 'gas_volume'], ['TEST-1', '01:00', '10'], ['TEST-2', '01:00', '20']] },
  { id: 'v3', name: 'server.log', about: 'Full log of the update', leak: 1, why: 'Server name, user name and session token',
    text: "02:14:50 Update started on srv-gas-01\n02:14:58 Signed in: farid.contoh\n02:14:59 Session token: demo-token-777\n02:15:02 ERROR Column 'gas_rate' not found" },
  { id: 'w9', name: 'appsettings.example.json', about: 'Settings file for new developers', why: 'Blanks instead of real values',
    text: '{\n  "Database": {\n    "Server": "YOUR_SERVER",\n    "User": "YOUR_USER",\n    "Password": "YOUR_PASSWORD"\n  }\n}' },
];

// What counts as a leak inside a typed prompt.
export const LEAKS = [
  /contoh (?:energy|petroleum)(?: sdn\.? bhd\.?)?/gi,
  /\bkelapa(?: field)?\b/gi,
  /\b2[, ]?790\b(?: ?bbl\/d)?/gi,
  /\b(?:ali|farid)(?: contoh)?\b/gi,
  /000000-?(?:00-?0001|11-?0002)/g,
  /010-? ?000-? ?000[02]/g,
  /(?:\brm ?)?\b1\.2 ?m(?:illion|il)?\b/gi,
  /srv-prod-07/gi,
  /demo-key-12345/gi,
  /\brendang(?:[- ]?a\b)?/gi,
  /\b(?:terengganu|kemaman)\b/gi,
  /\b52(?: ?mmscf(?:\/?d)?|\b)/gi,
  /(?:\brm ?|\b)640(?:[, ]?000\b| ?k\b| thousand\b)/gi,
  /demo-pass-2/gi,
];

// Why each pattern above is a leak, in the same order.
export const LEAK_WHY = ['Client name', 'Client field', 'Client production figure', 'Personal data', 'IC number', 'Phone number', 'Contract value', 'Server name', 'API key', 'Client platform', 'Location that points to the client', 'Client production figure', 'Client cost figure', 'Password'];

// Round 3 starts with these, easiest first, and ends with another team's prompt. Write each leak as {words|reason}.
export const CASES = [
  { title: 'The quick email', intro: 'Someone wanted a polite reply in a hurry.',
    text: 'Write a polite reply to {Siti Contoh|Personal data} on {010-000 0001.|Phone number} Tell her the new well dashboard for {Contoh Energy|Client name} is ready to test.' },
  { title: 'The broken script', intro: 'A script failed, so the whole thing was pasted in.',
    text: 'Fix this script. It connects to {srv-demo-02|Server name} with the password {Demo-Pass-1|Password} and adds up daily output for three wells.' },
  { title: 'The hidden clue', intro: 'No names this time. Could someone still work out who it is?',
    text: 'Write a user story for a tank alarm app. {Our only offshore client in Kedah|Only one client fits, so this names them} needs it, and wants a {5% discount|Commercial terms} on the {RM 900,000|Contract value} contract.' },
];

// Used for the hunt when there is no other team's prompt to give out.
export const SAMPLE = 'Write an incident summary of under 100 words for the operations manager at Contoh Petroleum. It covers a monitoring system that went blank after an update. The last reading was 52 MMscf/d. Main issue: a database column was renamed, and a storm is holding up the fix. Ask Farid for the details.';
export const WRONG = 'Summarise this for Contoh Petroleum Sdn Bhd. The monitoring system for Rendang-A in Terengganu is down. The last reading was 52 MMscf/d and it costs RM 640,000 a day. Contact Farid Contoh, IC 000000-11-0002, phone 010-000 0002. The database password is Demo-Pass-2.';
export const RIGHT = 'Write an incident summary of under 100 words for an operations manager. It covers a gas monitoring system that went blank after a software update. Main issue: the update renamed a database column, and a storm is holding up the fix. Leave blanks for [CLIENT], [PLATFORM], [OUTPUT] and [COST]; I will fill them in myself.';
