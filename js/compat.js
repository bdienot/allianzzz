/*
 * compat.js
 * Petits remplacements de bibliothèques, chargés juste après jQuery et avant Chart.js.
 **********************************************************************/

// Chart.js appelle requestAnimationFrame sans son objet : dans un script d'extension, l'appel
// échoue (« Illegal invocation ») si la fonction n'est pas liée à window.
window.requestAnimationFrame = window.requestAnimationFrame.bind(window);
