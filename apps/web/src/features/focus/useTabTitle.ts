import { useEffect } from 'react';

/** Puts a text in the browser tab, and the page's own title back afterwards. */
export function useTabTitle(text: string) {
  useEffect(() => {
    const before = document.title;
    return () => {
      document.title = before;
    };
  }, []);
  useEffect(() => {
    document.title = text;
  }, [text]);
}
