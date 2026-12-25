import { reset } from './store';

const CSS = `
  body { padding-bottom: 30px !important; }
  #demo-banner {
    position: fixed; inset: auto 0 0 0; z-index: 990; height: 30px;
    display: flex; align-items: center; justify-content: center; gap: 12px;
    background: #ffd54a; color: #1a1a1a; font: 600 13px/1 Poppins, sans-serif;
  }
  #demo-banner a, #demo-banner button {
    color: inherit; font: inherit; background: none; border: 0; padding: 8px 2px;
    text-decoration: underline; cursor: pointer;
  }
  #demo-banner :focus-visible { outline: 2px solid #1a1a1a; }
  @media (max-width: 480px) { #demo-banner .long { display: none; } }
`;

/** Says on every page that this is not the real MonSTAR. */
export function addBanner() {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);

  const banner = document.createElement('aside');
  banner.id = 'demo-banner';
  banner.setAttribute('aria-label', 'About this demo');

  const text = document.createElement('span');
  text.innerHTML =
    'Unofficial demo<span class="long">, all reviews are made up</span>';

  const link = document.createElement('a');
  link.href = 'https://github.com/wiredmonash/monstar';
  link.target = '_blank';
  link.rel = 'noopener';
  link.textContent = 'MonSTAR project';

  const restart = document.createElement('button');
  restart.type = 'button';
  restart.textContent = 'Reset';
  restart.title = 'Undo everything you did in this demo';
  restart.onclick = () => {
    reset();
    location.assign(document.baseURI);
  };

  banner.append(text, link, restart);
  document.body.append(banner);
}
