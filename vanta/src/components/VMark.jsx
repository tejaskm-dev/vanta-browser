// The V: a red blade folded once, cut from paper.
const V = '6,10 33,10 50,60 67,10 94,10 50,94';

export function VMark({ size = 24, paper = false, shadow = false, dim = false, className, style }) {
  return (
    <svg className={className} style={style} width={size} height={size} viewBox="-4 -4 108 108" aria-hidden="true">
      {shadow && <polygon points="12,16 39,16 56,66 73,16 100,16 56,100" fill="#000" />}
      {paper && <polygon points={V} fill="var(--paper)" stroke="var(--paper)" strokeWidth="8" strokeLinejoin="round" />}
      <polygon points={V} fill={dim ? '#6e0a1c' : 'var(--red)'} />
      <polygon points="67,10 94,10 50,94 55,74" fill={dim ? '#4c0714' : '#9e0c24'} />
      <polyline points="19,10 50,79 81,10" fill="none" stroke="var(--ink)" strokeWidth="4.2" />
    </svg>
  );
}

export function Wordmark({ className }) {
  return <span className={`wordmark display ${className || ''}`}>VANTA</span>;
}
