import { useId } from 'react';

export function Wordmark() {
  return (
    <span className="wordmark">
      <svg viewBox="0 0 44 40" fill="currentColor" aria-hidden="true">
        <path d="M3 22 16 1l6 3-10 20zm12 4L25 6l7 5-14 18zm6 5 14-18 6 6-18 15zM2 25l18 12C7 45-5 35 2 25Z" />
      </svg>
      SHUTTLE
    </span>
  );
}

// Feathers share a pivot at the cork. The cross bindings follow the same arc.
export function Flight() {
  const id = useId();
  return (
    <svg className="flight" viewBox="0 0 680 700" fill="none" aria-hidden="true">
      <defs>
        <pattern id={id} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(32)">
          <path d="M0 0v7" stroke="currentColor" strokeWidth="2" />
        </pattern>
      </defs>
      <circle cx="376" cy="334" r="232" fill="#28644b" />
      <circle cx="376" cy="334" r="232" fill={`url(#${id})`} color="#164b39" />
      <g stroke="#84af93" opacity=".67" strokeWidth="1.6">
        <path d="M-50 606 740 350M-30 643 770 377M-80 760 810 454M127 554 490 751M411 458 778 600M463 441 770 554M-50 512 395 736" />
      </g>
      <path className="trajectory" d="M-74 480Q290 610 562 338C812 88 545 22 184 266S51 609 248 534" stroke="#c8f135" strokeWidth="3" />
      <circle cx="104" cy="326" r="11" fill="#ff804a" />
      <g transform="translate(225 456) rotate(46)">
        <g className="birdie">
          {Array.from({length: 11}, (_, i) => (
            <g key={i} transform={`rotate(${(i - 5) * 5.9} 0 118)`}>
              <path d="M0 -8V-349" stroke="#f8f8dd" strokeWidth="8" />
              <path d="M0 -171Q-27 -205 -31 -332Q-33 -363 0 -380Q30 -369 32 -339Q29 -241 0 -171Z"
                fill={i % 2 ? '#ecf1dd' : '#fffef1'} stroke="#144432" strokeWidth="2.8" />
              <path d="M0 -174Q8 -291 0 -371L-3 -184Z" fill="#356047" />
              <path d="m0 -304 24 -25m-23 69 20 -25m-21 -29 -23 -24m24 73 -18 -20" stroke="#71957e" strokeWidth="2.2" />
            </g>
          ))}
          <path d="M-122 -120Q0 -58 122 -120M-103 -82Q0 -32 103 -82" stroke="#bddeab" strokeWidth="9" />
          <path d="M-71 -20V24a71 71 0 0 0 142 0v-44Z" fill="#f7f7df" stroke="#113c2c" strokeWidth="4" />
          <path d="M67 15Q68 85 5 91Q47 75 44 17Z" fill="#b8d1b2" />
          <path d="M-74 -22Q0 -7 74 -22V10Q0 24 -74 10Z" fill="#c8f135" stroke="#113c2c" strokeWidth="5" />
          <path d="M-68 21Q0 33 68 21" stroke="#174d3a" strokeWidth="8" />
        </g>
      </g>
      <path d="M-20 570C67 601 233 564 320 507" stroke="#c8f135" strokeWidth="3" />
      <circle cx="324" cy="504" r="7" fill="#c8f135" />
    </svg>
  );
}
