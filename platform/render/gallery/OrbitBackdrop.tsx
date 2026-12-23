'use client';

import { useEffect, useRef } from 'react';

// Separate paths make each dot follow the very same curve as its outline.
const orbits = [
  { path: 'M -90 320 a 490 222 0 1 1 980 0 a 490 222 0 1 1 -980 0', angle: -26, color: 'var(--sky)', duration: 23, phase: -2 },
  { path: 'M -4 320 a 404 282 0 1 0 808 0 a 404 282 0 1 0 -808 0', angle: -38, color: 'var(--iris)', duration: 31, phase: -8 },
  { path: 'M -112 320 a 512 174 0 1 1 1024 0 a 512 174 0 1 1 -1024 0', angle: -14, color: 'var(--lime)', duration: 37, phase: -14 },
];

export function OrbitBackdrop({ moving }: { moving: boolean }) {
  const svg = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const node = svg.current;
    if (moving) node?.unpauseAnimations?.();
    else node?.pauseAnimations?.();
  }, [moving]);
  return (
    <svg className="story-orbits" ref={svg} aria-hidden="true" focusable="false" viewBox="0 0 800 640" fill="none">
      {orbits.map(({ path, angle, color, duration, phase }) => (
        <g key={angle} transform={`rotate(${angle} 400 320)`} color={color}>
          <path d={path} stroke="currentColor" vectorEffect="non-scaling-stroke" strokeOpacity=".31" strokeWidth=".85"/>
          {[0, 0.5].map((offset) => (
            <g key={offset} fill="currentColor">
              <circle r="17" opacity=".045" />
              <circle r="10" opacity=".14" />
              <circle r="4.3" />
              <circle r="1.8" fill="white" opacity=".92" />
              <animateMotion path={path} dur={duration+'s'} begin={(phase-duration*offset)+'s'} repeatCount="indefinite" />
            </g>
          ))}
        </g>
      ))}
    </svg>
  );
}
