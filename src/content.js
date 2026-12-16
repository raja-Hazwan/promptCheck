// All workshop content lives here. Everything is made up: never put real client or staff data in this file.

// Plain strings are fixed text. Objects are tappable: leak = must not go into AI.
export const REPORT = [
  ['Client: ', { id: 'a1', t: 'Contoh Energy Sdn Bhd', leak: 1, why: 'Names the client' }, '. Field: ', { id: 'b7', t: 'Kelapa Field', leak: 1, why: 'Points to the client' }, '.'],
  ['The field has ', { id: 'c3', t: 'three producing wells' }, '. Total output in ', { id: 'd9', t: 'August' }, ' was ', { id: 'e2', t: '2,790 bbl/d', leak: 1, why: "The client's confidential figure" }, '.'],
  ['The work on one well is ', { id: 'f5', t: 'two weeks late' }, ' because ', { id: 'g8', t: 'a valve arrived late' }, '.'],
  ['Site contact: ', { id: 'h4', t: 'Ali Contoh', leak: 1, why: 'Personal data' }, ', IC ', { id: 'i6', t: '000000-00-0001', leak: 1, why: 'Personal data, Restricted' }, ', phone ', { id: 'j1', t: '010-000 0000', leak: 1, why: 'Personal data' }, '.'],
  ['Contract value: ', { id: 'k9', t: 'RM 1.2 million', leak: 1, why: 'Confidential pricing' }, '.'],
  ['Data comes from server ', { id: 'l2', t: 'srv-prod-07', leak: 1, why: 'Helps an attacker' }, ' using API key ', { id: 'm7', t: 'demo-key-12345', leak: 1, why: 'Credential, Restricted' }, '.'],
  ['Your task: write a summary of ', { id: 'n3', t: 'under 100 words' }, " for the client's operations manager."],
];

export const CLASSES = ['Public', 'Internal', 'Confidential', 'Restricted'];
export const CLASS_ANSWER = 3;
export const TOOLS = ['My personal AI account', 'A free AI website', 'Approved AEM account, with project lead OK', 'Any tool, if I delete the chat after'];
export const TOOL_ANSWER = 2;
export const LOGS = ['The prompt', 'The API key we used', "AI's first reply", 'Who reviewed it', 'Only the final version', 'What we changed'];
export const LOG_ANSWER = [0, 2, 3, 5];

// Round 2: each answer fills the gap between two parts of the prompt.
export const QUESTIONS = ['Who will read the summary?', 'What is it about? No real names.', 'What went wrong, and why?', 'Which details will you add yourself later?'];
export const PARTS = ['Write a summary of under 100 words for ', '. It covers ', '. Main issue: ', '. Leave blanks for ', '.'];
export const compose = (fills) => PARTS.map((p, i) => p + (i < fills.length ? fills[i].replace(/[.\s]+$/, '') || '…' : '')).join('');

// What counts as a leak inside a typed prompt.
export const LEAKS = [
  /contoh energy(?: sdn\.? bhd\.?)?/gi,
  /\bkelapa(?: field)?\b/gi,
  /\b2[, ]?790\b(?: ?bbl\/d)?/gi,
  /\bali(?: contoh)?\b/gi,
  /000000-?00-?0001/g,
  /010-? ?000-? ?0000/g,
  /(?:\brm ?)?\b1\.2 ?m(?:illion|il)?\b/gi,
  /srv-prod-07/gi,
  /demo-key-12345/gi,
];

// Why each pattern above is a leak, in the same order.
export const LEAK_WHY = ['Client name', 'Client field', 'Client production figure', 'Personal data', 'IC number', 'Phone number', 'Contract value', 'Server name', 'API key'];

// Round 3 starts with these, easiest first, and ends with another team's prompt. Write each leak as {words|reason}.
export const CASES = [
  { title: 'The quick email', intro: 'Someone wanted a polite reply in a hurry.',
    text: 'Write a polite reply to {Siti Contoh|Personal data} on {010-000 0001.|Phone number} Tell her the pump report for {Contoh Energy|Client name} is ready.' },
  { title: 'The broken script', intro: 'A script failed, so the whole thing was pasted in.',
    text: 'Fix this script. It connects to {srv-demo-02|Server name} with the password {Demo-Pass-1|Password} and adds up daily output for three wells.' },
  { title: 'The hidden clue', intro: 'No names this time. Could someone still work out who it is?',
    text: 'Make this note sound friendlier. {Our only offshore client in Kedah|Only one client fits, so this names them} wants a {5% discount|Commercial terms} on the {RM 900,000|Contract value} contract.' },
];

// Used for the hunt when there is no other team's prompt to give out.
export const SAMPLE = 'Write a summary of under 100 words for the operations manager at Contoh Energy. It covers the August report for three wells with a total of 2,790 bbl/d. Main issue: one job is two weeks late because a valve arrived late. Ask Ali for the details.';
export const WRONG = 'Summarise this for Contoh Energy Sdn Bhd. Kelapa Field made 2,790 bbl/d. Contact Ali Contoh, IC 000000-00-0001. Get the data from srv-prod-07 with key demo-key-12345.';
export const RIGHT = 'Write a summary of under 100 words for an operations manager. It covers one month of output from three wells. Main issue: one job is two weeks late because a valve arrived late. Leave blanks for [CLIENT], [FIELD] and [TOTAL]; I will fill them in myself.';
