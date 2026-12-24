// Sans ce script, la page montre les trois guides d'installation à la suite.
import { readEnvironment } from '/presentation/environment.js';

const environment = readEnvironment(), $ = selector => document.querySelector(selector), all = selector => [...document.querySelectorAll(selector)];
if (environment.installed) location.replace('/app/');
document.documentElement.classList.add(environment.device);
for (const node of all('[data-address]')) node.textContent = location.host;

function show(device) {
  for (const guide of all('[data-guide]')) guide.hidden = guide.dataset.guide !== device;
  for (const tab of all('[data-tab]')) tab.setAttribute('aria-pressed', String(tab.dataset.tab === device));
}
for (const tab of all('[data-tab]')) tab.addEventListener('click', () => show(tab.dataset.tab));
$('.tabs').hidden = false;
show(environment.device);

if (environment.embedded) {
  const browser = environment.device === 'ios' ? 'Safari' : 'Chrome';
  for (const node of all('[data-browser]')) node.textContent = browser;
  $('#embedded').hidden = false;
  $('#guides').hidden = true;
  $('#cta').textContent = `Ouvrir dans ${browser} pour installer`;
}

let offer;
async function install() {
  const event = offer;
  offer = undefined;
  $('#prompt').hidden = true;
  await event.prompt();
  await event.userChoice;
}
addEventListener('beforeinstallprompt', event => {
  if (environment.device !== 'android') return; // Sur ordinateur, le navigateur garde sa propre invitation.
  event.preventDefault();
  offer = event;
  $('#prompt').hidden = false;
});
addEventListener('appinstalled', () => {
  $('#prompt').hidden = true;
  if (environment.device !== 'android') return;
  $('#done').hidden = false;
  // Prépare la copie hors ligne avant la première ouverture de l'app.
  navigator.serviceWorker?.register('/sw.js', { scope: '/', updateViaCache: 'none' }).catch(() => {});
});
$('#install').addEventListener('click', () => { if (offer) void install(); });
$('#cta').addEventListener('click', event => { if (offer) { event.preventDefault(); void install(); $('#installer').scrollIntoView(); } });

for (const button of all('[data-copy]')) button.addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(location.origin + '/'); button.textContent = 'Copié'; }
  catch { getSelection().selectAllChildren(button.parentElement.querySelector('[data-address]')); button.textContent = 'Sélectionné'; }
  setTimeout(() => { button.textContent = 'Copier'; }, 2500);
});
