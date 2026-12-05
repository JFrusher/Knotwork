import { useLayoutEffect, useRef, type RefObject } from "react";

/**
 * Keeps the end of the conversation in view while they are at it. Whatever changes
 * size (her words arriving, a card, docking, the window, a phone's keyboard), the
 * end stays in view, with no animation; scroll up to read and nothing pulls you
 * down, until you are back at the end or ask again (`asked` going up).
 */
export function useFollow(scroller: RefObject<HTMLElement | null>, content: RefObject<HTMLElement | null>, on: boolean, asked: number) {
  const following = useRef(true);
  useLayoutEffect(() => {
    following.current = true;
  }, [asked]);
  useLayoutEffect(() => {
    const box = scroller.current;
    if (!on || !box || !content.current) return;
    const stick = () => {
      if (following.current) box.scrollTop = box.scrollHeight;
    };
    stick();
    const observer = new ResizeObserver(stick);
    observer.observe(box);
    observer.observe(content.current);
    // Only a move up is them reading back: her words can land between a stick and its scroll event.
    let top = box.scrollTop;
    const onScroll = () => {
      if (box.scrollHeight - box.scrollTop - box.clientHeight < 24) following.current = true;
      else if (box.scrollTop < top) following.current = false;
      top = box.scrollTop;
    };
    box.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      observer.disconnect();
      box.removeEventListener("scroll", onScroll);
    };
  }, [scroller, content, on]);
}
