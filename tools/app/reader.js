// The reading page (iPad) loads this file in place of the installed-only part of the app (check-app.js, and make-1.js
// to film-2.js).
// It holds an inert stand-in for every top-level name of that part that the files the reader does load mention, so
// that no change to them can turn a path of the reader into a ReferenceError. Only stopScreenCall (the first line of
// render) and filmQuiet (updateDock) are ever reached here. app-harness/tools/check.js computes the list from the
// files and fails when a name is missing.
let making = null;
function styleHeld() { return {}; }
function openMake() {}
const makeButton = () => document.createTextNode('');
const remakeButton = () => document.createTextNode('');
function binControls() { return null; }
function renderMake() {}
function stopScreenCall() {}
function filmDrafts() { return {}; }
const filmKey = () => '';
async function inboxSig() { return ''; }
function pruneFilms() {}
const filmQuiet = () => false;
const filmButton = () => document.createTextNode('');
let screenCall = null;                  // named by the two lines of start() that say what must not be interrupted
// Of check-app.js («Έλεγχος εφαρμογής»): start() reads and sets permAtStart; the rest stands behind «the installed app only».
let permAtStart = null;
const homeFoot = { restart: '' };
function homeFootBox() { return document.createTextNode(''); }
function probeBox() { return document.createTextNode(''); }
async function probeAfterRestart() { return ''; }
