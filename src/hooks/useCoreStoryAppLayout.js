import { useLocation } from 'react-router-dom';

/**
 * Force the phone-style Core Story UI on web (Stitch flow).
 * Use for local QA on a wide monitor: add `layout=app` to the lesson URL.
 * Example: /app/100bm?lesson=bm100-wk1-4&layout=app
 */
export function useCoreStoryAppLayout() {
  const { search } = useLocation();
  return new URLSearchParams(search).get('layout') === 'app';
}