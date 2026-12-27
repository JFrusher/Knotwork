"use client";

/**
 * A Cloudflare Turnstile token for the calls Supabase Auth checks when its
 * captcha protection is on: anonymous sign-up, the email code, and the passkey
 * challenge. Google and the six-digit code itself are not checked.
 *
 * With no site key there is nothing to show, and the answer is `undefined`.
 * The widget stays out of sight unless Cloudflare wants a tap.
 */
type Turnstile = {
  render(container: HTMLElement, options: Record<string, unknown>): string;
  remove(widgetId: string): void;
};

declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

let loading: Promise<Turnstile> | null = null;

function load(): Promise<Turnstile> {
  loading ??= new Promise<Turnstile>((resolve, reject) => {
    const script = document.createElement("script");
    const failed = () => {
      // Forgotten, so the next try asks again: the network may be back.
      loading = null;
      script.remove();
      reject(new Error("The check that you are a person did not load. Check your connection, or any content blocker, and try again."));
    };
    script.src = SCRIPT;
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : failed());
    script.onerror = failed;
    document.head.append(script);
  });
  return loading;
}

/**
 * One token, good for one call. Throws if the check cannot be passed. `quiet`
 * is for a call nobody pressed a button for: it answers `null` rather than ask for a tap.
 */
export async function captchaToken({ quiet = false } = {}): Promise<string | null | undefined> {
  const sitekey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  if (!sitekey) return undefined;
  const turnstile = await load();
  // A dialog, so that a tap Cloudflare asks for can be had above any modal already
  // open. `open` by attribute, not show(): that would take focus from the page.
  const holder = document.createElement("dialog");
  holder.setAttribute("open", "");
  holder.setAttribute("aria-label", "Check that you are a person");
  holder.style.cssText = "position:fixed;inset:auto 0 16px;margin:0 auto;padding:0;border:0;background:transparent;z-index:100";
  document.body.append(holder);
  let widget: string | undefined;
  try {
    return await new Promise<string | null>((resolve, reject) => {
      const refused = () => reject(new Error("The check that you are a person did not pass. Try again."));
      // Escape closes the dialog: without this the caller would wait for ever.
      holder.oncancel = refused;
      widget = turnstile.render(holder, {
        sitekey,
        appearance: "interaction-only",
        callback: resolve,
        "before-interactive-callback": () => {
          if (quiet) return resolve(null);
          holder.removeAttribute("open");
          holder.showModal();
        },
        "error-callback": refused,
        "timeout-callback": refused,
        "unsupported-callback": refused,
      });
    });
  } finally {
    if (widget) turnstile.remove(widget);
    holder.remove();
  }
}
