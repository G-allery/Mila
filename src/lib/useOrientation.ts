import { useEffect, useState } from 'react';

export interface OrientationState {
  isPortrait: boolean;
  isMobile: boolean;
  width: number;
  height: number;
}

export function useOrientation(): OrientationState {
  const getState = (): OrientationState => {
    if (typeof window === 'undefined') {
      return { isPortrait: false, isMobile: false, width: 1280, height: 720 };
    }
    const width = window.innerWidth;
    const height = window.innerHeight;
    const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    const isMobile = coarse || Math.min(width, height) < 768;
    const isPortrait = isMobile && height > width * 1.05;
    return { isPortrait, isMobile, width, height };
  };

  const [state, setState] = useState<OrientationState>(getState);

  useEffect(() => {
    const update = () => setState(getState());
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);

  return state;
}
