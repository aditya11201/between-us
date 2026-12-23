import { useContext, useLayoutEffect, useRef } from "react";
import { WindowContext } from "@/windows/AppWindow/AppWindow";

export function MediaVideo({ item, ...props }) {
  const ref = useRef(null);
  const { isActive } = useContext(WindowContext);
  useLayoutEffect(() => {
    const video = ref.current;
    const pause = () => video.pause();
    const resize = () => { if (window.innerWidth <= 1024) pause(); };
    if (!isActive) pause();
    window.addEventListener("between-us:lock", pause);
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", pause);
    return () => {
      pause();
      window.removeEventListener("between-us:lock", pause);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", pause);
    };
  }, [isActive]);
  return <video ref={ref} aria-label={item.name} src={item.url} {...props}
    controls playsInline preload="metadata" style={{ width: "100%", height: "100%" }} />;
}
