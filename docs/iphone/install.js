'use strict';

if (navigator.standalone || matchMedia('(display-mode: standalone)').matches) {
  document.querySelector('.install-guide').hidden = true;
}

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').catch(error => {
    console.warn('Offline play could not be enabled.', error);
  });
}
