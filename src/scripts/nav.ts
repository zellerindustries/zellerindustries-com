// Closes the mobile menu on Escape, an outside tap, the current page cell or leaving the page. The menu works without it.
const toggle = document.querySelector<HTMLInputElement>('#nav-toggle');
const header = document.querySelector('#site-header');

if (toggle && header) {
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !toggle.checked) return;
    toggle.checked = false;
    toggle.focus();
  });

  // The back button restores the page as it was left, open menu included.
  window.addEventListener('pagehide', () => {
    toggle.checked = false;
  });

  document.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return;
    // The current page has no link, so tapping its cell just closes the menu.
    const currentCell = event.target.closest('#main-nav li') && !event.target.closest('a[href]');
    if (currentCell || !header.contains(event.target)) toggle.checked = false;
  });
}
