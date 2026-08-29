import { router } from "expo-router";

const routesHistory: any[] = [];
let activeRoute: any = null;

export class Router {
  static push = (url: any) => {
    // save current route in history
    if (activeRoute) {
      routesHistory.push(activeRoute);
    }

    // update route
    activeRoute = url;

    // navigate app to url
    router.push(activeRoute);
  };

  // Replace current screen without adding to history.
  // Use this when leaving screens that should never be returned to (e.g. Onboarding).
  static replace = (url: any) => {
    // Do NOT push activeRoute to history — we're replacing, not pushing
    activeRoute = url;
    router.replace(url);
  };

  static back = () => {
    const prevRoute = routesHistory.pop();
    if (prevRoute) {
      activeRoute = prevRoute;
      // Use navigate() instead of back() — Tabs navigators don't support
      // back() correctly, but navigate() finds the existing screen without
      // pushing a new stack entry.
      router.navigate(prevRoute);
    }
  };

  static clearHistory = (currentRoute?: any) => {
    routesHistory.length = 0;
    // If a current route is provided, track it so future push() calls
    // correctly save it as the "previous" route in history.
    if (currentRoute) {
      activeRoute = currentRoute;
    }
  };

  static getHistory = () => routesHistory;

  static replaceHistory = (...routes: string[]) => {
    routesHistory.length = 0;
    routes.forEach((route) => routesHistory.push(route));
    // Set activeRoute to the last route so push() saves it correctly
    activeRoute = routes[routes.length - 1] || null;
  };

  static setParams = (params: Record<string, string | number | undefined>) => {
    router.setParams(params as any);
  };

  currentRoute: any = () => activeRoute;
}
