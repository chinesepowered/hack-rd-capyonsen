// The 1024 x 1024 app icon, drawn with the game's own capybara.

import { createRoot } from 'react-dom/client';
import '../../src/client/styles/app.css';
import { guestById } from '../../src/shared/cast';
import { Capybara } from '../../src/client/art/Capybara';
import { SvgDefs } from '../../src/client/art/SvgDefs';

function Icon() {
  const yuzu = guestById('yuzu');
  const stones = Array.from({ length: 22 }, (_, i) => {
    const a = (i / 22) * Math.PI * 2;
    return { x: 512 + Math.cos(a) * 372, y: 600 + Math.sin(a) * 262, r: 40 + ((i * 37) % 17), shade: ['#b3aa9b', '#a39a8b', '#c0b8aa', '#968d7f'][i % 4] };
  });
  return (
    <div style={{ position: 'relative', width: 1024, height: 1024, background: '#f2dfbd', overflow: 'hidden' }}>
      <SvgDefs />
      <svg width="1024" height="1024" viewBox="0 0 1024 1024" style={{ position: 'absolute', inset: 0 }}>
        <rect width="1024" height="1024" fill="url(#planks)" opacity="0.65" />
        <ellipse cx="512" cy="600" rx="372" ry="262" fill="#9c9384" />
        <ellipse cx="512" cy="600" rx="330" ry="222" fill="#4f9f98" />
        <ellipse cx="512" cy="600" rx="330" ry="222" fill="url(#ripples)" />
        {stones.map((s, i) => (
          <ellipse key={i} cx={s.x} cy={s.y} rx={s.r} ry={s.r * 0.72} fill={s.shade} stroke="#7d7568" strokeWidth="3" />
        ))}
        <g stroke="#fff" strokeWidth="18" fill="none" strokeLinecap="round" opacity="0.85">
          <path d="M330 300 q-30 -50 0 -100 q30 -50 0 -100" />
          <path d="M694 300 q-30 -50 0 -100 q30 -50 0 -100" />
        </g>
      </svg>
      <div style={{ position: 'absolute', left: 312, top: 250, width: 400, height: 462 }}>
        <Capybara guest={yuzu} expression="happy" />
      </div>
      <svg width="1024" height="1024" viewBox="0 0 1024 1024" style={{ position: 'absolute', inset: 0 }}>
        <path d="M250 640 q262 -70 524 0 q-20 150 -262 160 q-242 -10 -262 -160 z" fill="#4f9f98" opacity="0.94" />
        <path d="M262 640 q250 -64 500 0" stroke="#fff" strokeOpacity="0.7" strokeWidth="9" fill="none" strokeLinecap="round" />
        <circle cx="745" cy="560" r="34" fill="#f3b73a" stroke="#cf8e1f" strokeWidth="5" />
        <path d="M745 526 q16 -24 38 -8" stroke="#5f9d5b" strokeWidth="10" fill="none" strokeLinecap="round" />
      </svg>
    </div>
  );
}

const root = document.getElementById('root');
if (root) createRoot(root).render(<Icon />);
