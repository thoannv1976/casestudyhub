import { useSyncExternalStore } from 'react';

const subscribe = () => () => {};

/**
 * False on the server and in the first paint, true once React has taken over
 * the page.
 *
 * A form that sends a password must not be submittable before then. Until the
 * page's JavaScript has loaded, pressing the button submits the form the way
 * a browser does on its own - a GET to the same address - and the password
 * ends up in the address bar, the browser history and the server log. On a
 * phone on lecture-hall Wi-Fi that window is seconds long.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
