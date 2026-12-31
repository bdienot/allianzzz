/*
 * compat.js
 * Petits remplacements de bibliothèques, chargés avant Chart.js (page de synthèse seulement, la seule à dessiner des
 * graphiques : première entrée content_scripts du manifeste).
 **********************************************************************/

// Chart.js appelle requestAnimationFrame sans son objet : dans un script d'extension, l'appel
// échoue (« Illegal invocation ») si la fonction n'est pas liée à window.
window.requestAnimationFrame = window.requestAnimationFrame.bind(window);
