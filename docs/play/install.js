'use strict';

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('./sw.js', {updateViaCache:'none'}).then(registration => {
    // A refresh link requests a fresh worker in this installation. Never
    // restart a live run or clear the player's local storage.
    if (new URL(location.href).searchParams.has('update') && registration.active && !registration.installing) {
      return registration.update();
    }
  }).catch(error => {
    console.warn('Kotato offline installation is unavailable.', error);
  });
}
