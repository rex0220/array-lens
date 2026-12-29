// 製品の画面を、happy-dom の上で動かす。時刻は frame(ミリ秒) で進める。並びと見た目は分からない。レビューで使う（docs/codex-review-prompt.md）。
// 使い方: node --import ./prototypes/phase1/hooks.mjs --input-type=module -e 'const { press, frame, see } = await import("./prototypes/phase1/stage.mjs"); …'
import { Window } from 'happy-dom';
const window = new Window({ url: 'http://localhost/', width: 1280, height: 800 });
let now = 1000, booked = 0;
const frames = new Map();
for (const name of ['window', 'document', 'navigator', 'localStorage', 'location', 'HTMLElement', 'HTMLIFrameElement', 'HTMLCanvasElement', 'Element', 'Node', 'Event', 'MouseEvent', 'KeyboardEvent', 'PointerEvent', 'MutationObserver']) Object.defineProperty(globalThis, name, { value: name === 'window' ? window : window[name], configurable: true, writable: true });
Object.assign(globalThis, {
  IS_REACT_ACT_ENVIRONMENT: true, matchMedia: window.matchMedia.bind(window), addEventListener: window.addEventListener.bind(window), removeEventListener: window.removeEventListener.bind(window), getComputedStyle: window.getComputedStyle.bind(window),
  requestAnimationFrame: (draw) => (frames.set((booked += 1), draw), booked), cancelAnimationFrame: (id) => void frames.delete(id),
  ImageData: class { constructor(data, width, height) { Object.assign(this, { data, width, height }); } },
  ResizeObserver: class { constructor(tell) { this.tell = tell; } observe() { this.tell(); } disconnect() {} },
});
performance.now = () => now;
window.Element.prototype.getBoundingClientRect = () => ({ left: 0, top: 0, width: 790, height: 640 });
/** 波の図に描いた絵。古い順 */
export const pictures = [];
window.HTMLCanvasElement.prototype.getContext = () => ({ putImageData: ({ data }) => void pictures.push(data.slice()) });
localStorage.setItem('array-lens-language', process.env.LANGUAGE_OF_PAGE ?? 'ja');
const { act, createElement } = await import('react');
const { createRoot } = await import('react-dom/client');
const { App } = await import('../../src/ui/App.tsx');
document.body.innerHTML = '<div id="root"></div>';
await act(() => createRoot(document.getElementById('root')).render(createElement(App)));
const all = (query) => [...document.querySelectorAll(query)];
export const button = (name) => all('button').find((each) => (each.getAttribute('aria-label') ?? each.firstChild.textContent) === name);
const put = (element, value, type) => act(() => { const { set } = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), 'value'); set.call(element, String(value)); element.dispatchEvent(new window.Event(type, { bubbles: true })); });
export const press = (name) => act(() => button(name).click());
export const slide = (name, value) => put(all('label').find((each) => each.firstElementChild.textContent === name).querySelector('input'), value, 'input');
export const choose = (experiment) => put(document.querySelector('select'), experiment, 'change');
/** 描き替えを count 回進める */
export const frame = async (milliseconds = 1000 / 64, count = 1) => { for (let k = 0; k < count; k += 1) { now += milliseconds; const due = [...frames.values()]; frames.clear(); await act(() => { for (const draw of due) draw(now); }); } };
/** 欄ごとの文字 */
export const see = () => Object.fromEntries(all('section').map((each) => [each.getAttribute('aria-label'), [...each.querySelectorAll('h2, p, dt, dd, td, th')].map((part) => part.textContent).join(' | ')]));
export { act, window };
