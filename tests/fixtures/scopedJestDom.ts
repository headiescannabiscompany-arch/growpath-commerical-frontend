// Install an isolated DOM after Jest initializes the React Native environment.
// Import this fixture before browser-dependent modules in a test file.
const { createRequire } = require("node:module");
const requireFromEnvironment = createRequire(require.resolve("jest-environment-jsdom"));
const { JSDOM } = require("node:module").prototype.require(
  requireFromEnvironment.resolve("jsdom")
) as {
  JSDOM: new (
    html: string,
    options: { url: string; pretendToBeVisual: boolean }
  ) => {
    window: Window & typeof globalThis;
    reconfigure(options: { url: string }): void;
  };
};

const dom = new JSDOM("<!doctype html><html><head></head><body></body></html>", {
  url: "http://localhost/",
  pretendToBeVisual: true
});
const browser = dom.window;
const previousGlobals = new Map<string, PropertyDescriptor | undefined>();

function installGlobal(name: string, value: unknown) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, {
    configurable: true,
    enumerable: previous?.enumerable ?? false,
    writable: true,
    value
  });
  previousGlobals.set(name, previous);
}

function closeDom() {
  try {
    browser.close();
  } finally {
    for (const [name, previous] of previousGlobals) {
      if (previous) Object.defineProperty(globalThis, name, previous);
      else Reflect.deleteProperty(globalThis, name);
    }
  }
}

try {
  installGlobal("window", browser);
  installGlobal("self", browser);
  installGlobal("getComputedStyle", browser.getComputedStyle.bind(browser));
  for (const name of [
    "document",
    "navigator",
    "history",
    "location",
    "localStorage",
    "sessionStorage",
    "Node",
    "Element",
    "ShadowRoot",
    "HTMLElement",
    "HTMLAnchorElement",
    "HTMLButtonElement",
    "HTMLCanvasElement",
    "HTMLInputElement",
    "SVGElement",
    "EventTarget",
    "Event",
    "CustomEvent",
    "MouseEvent",
    "KeyboardEvent",
    "FocusEvent",
    "ProgressEvent",
    "PointerEvent",
    "TouchEvent",
    "MutationObserver",
    "DOMException",
    "AbortController",
    "AbortSignal",
    "Image",
    "Blob",
    "File",
    "FileReader",
    "URL",
    "URLSearchParams"
  ] as const) {
    if (name in browser) installGlobal(name, browser[name]);
  }
} catch (error) {
  closeDom();
  throw error;
}

afterAll(closeDom);

// A pinned-origin test can set its original fixture URL before mounting.
export function setScopedJestDomUrl(url: string) {
  dom.reconfigure({ url });
}
