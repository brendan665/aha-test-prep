/* AH&A Test Prep — site settings. The Firebase web config is not a secret: it only says which project to talk to.
   Access is controlled by sign-in and the Firestore rules (firestore.rules). Fill in from Firebase console →
   Project settings → Your apps → Web app → SDK setup and configuration (Config). */
window.AHA_CONFIG = {
  firebase: {
    apiKey: 'AIzaSyDyIbB9QjRlnFOYR50lV8U6Ept0PWLkDIQ',
    authDomain: 'test-prep-platform-d6d93.firebaseapp.com',
    projectId: 'test-prep-platform-d6d93',
    storageBucket: 'test-prep-platform-d6d93.firebasestorage.app',
    messagingSenderId: '905158951722',
    appId: '1:905158951722:web:dfe2f78463033382189453'
  },
  owners: ['brendan@abigailhillman.com']   // become instructors on first sign-in without an invite
};
