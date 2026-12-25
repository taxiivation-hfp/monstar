// Stands in for @vercel/analytics: the demo counts nobody
export type BeforeSendEvent = { type: 'pageview' | 'event'; url: string };
export const inject = (_options?: unknown) => undefined;
