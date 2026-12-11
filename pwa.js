'use strict';

(() => {
  const status = document.getElementById('offline-status');
  const banner = document.getElementById('offline-banner');
  const open = document.getElementById('install-open');
  const dialog = document.getElementById('install-dialog');
  const nativeButton = document.getElementById('install-native');
  const standalone = window.matchMedia('(display-mode: standalone)');
  let installer;

  function updateBanner() { banner.hidden = navigator.onLine; }
  function updateInstallButton() { open.hidden = standalone.matches || navigator.standalone === true; }

  updateBanner();
  window.addEventListener('online', updateBanner);
  window.addEventListener('offline', updateBanner);
  if (!('serviceWorker' in navigator) || !window.isSecureContext) {
    status.textContent = 'この環境ではオンラインで利用できます。';
    return;
  }

  updateInstallButton();
  standalone.addEventListener?.('change', updateInstallButton);
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    installer = event;
    nativeButton.hidden = false;
  });
  window.addEventListener('appinstalled', () => {
    installer = undefined;
    open.hidden = true;
    nativeButton.hidden = true;
    if (dialog.open) dialog.close();
  });
  open.addEventListener('click', () => {
    const appleMobile = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    document.getElementById('install-ios').hidden = !appleMobile;
    document.getElementById('install-other').hidden = appleMobile || !!installer;
    dialog.showModal();
  });
  document.getElementById('install-close').addEventListener('click', () => dialog.close());
  nativeButton.addEventListener('click', async () => {
    if (!installer) return;
    const prompt = installer;
    installer = undefined;
    nativeButton.hidden = true;
    document.getElementById('install-other').hidden = false;
    try {
      await prompt.prompt();
      if ((await prompt.userChoice).outcome === 'accepted' && dialog.open) dialog.close();
    } catch { /* Browser menus remain available. */ }
  });

  const unavailable = () => { status.textContent = 'オフライン保存の準備ができませんでした。通信できる状態でページを開き直してください。'; };
  function checkWorker(worker) {
    const channel = new MessageChannel();
    channel.port1.onmessage = event => {
      if (event.data === 'ready') status.textContent = 'オフラインで利用できます。動画の再生には通信が必要です。';
      else unavailable();
      channel.port1.close();
    };
    worker.postMessage('offline-status', [channel.port2]);
  }
  status.textContent = 'オフラインで使うためのデータを準備しています。';
  navigator.serviceWorker.register('./sw.js', {scope:'./', updateViaCache:'none'}).then(registration => {
    if (registration.active) checkWorker(registration.active);
    else {
      const pending = registration.installing || registration.waiting;
      if (pending) pending.addEventListener('statechange', () => {
        if (pending.state === 'redundant' && !registration.active) unavailable();
      });
      navigator.serviceWorker.ready.then(ready => checkWorker(ready.active)).catch(unavailable);
    }
  }).catch(() => {
    const active = navigator.serviceWorker.controller;
    if (active) checkWorker(active);
    else unavailable();
  });
})();
