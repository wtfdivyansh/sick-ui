// Somebody, when there's no picture of them: the same face every time for the same name.

const SKIES = ["#ffb4a2", "#ffd166", "#a0e8af", "#9bd1ff", "#cdb4ff", "#ffc6e5", "#b8f2e6", "#ffcf99"];
const SKINS = ["#ff6b4a", "#2f9e6e", "#3d6bff", "#8a4fff", "#f0a500", "#e0457b", "#14838f", "#39324f"];
export function Face({ name }: { name: string }) {
  let n = 2166136261;
  for (const c of name) n = Math.imul(n ^ c.charCodeAt(0), 16777619);
  n = (Math.imul(n ^ (n >>> 15), 2246822519) >>> 0) >>> 4;
  const sky = SKIES[n % 8], skin = SKINS[(n >> 3) % 8], wide = 18 + ((n >> 9) % 4) * 2, round = [21, 14, 24, 8][(n >> 11) % 4], turn = ((n >> 2) % 40) - 20, up = ((n >> 5) % 8) - 4, eye = 4.2 + ((n >> 4) % 4), mouth = (n >> 6) % 4, hat = (n >> 13) % 7;
  return (
    <svg viewBox="0 0 64 64" className="size-full" aria-hidden>
      <rect width="64" height="64" fill={sky} />
      <g transform={`rotate(${turn} 32 40) translate(0 ${up})`}>
        <rect x={32 - wide} y="18" width={wide * 2} height="60" rx={Math.min(round, wide)} fill={skin} />
        {hat === 0 ? <path d="M9 24q23-24 46 0z" fill="#22223b" /> : hat === 1 ? <path d="M24 18l8-14 8 14z" fill="#fff" />   : hat === 3 ? <g stroke={skin} strokeWidth="3" strokeLinecap="round"><path d="M22 20l-5-11M42 20l5-11" /><circle cx="17" cy="8" r="3" fill="#fff" stroke="none" /><circle cx="47" cy="8" r="3" fill="#fff" stroke="none" /></g> : hat === 4 ? <path d="M13 27V14l9 7 10-11 10 11 9-7v13z" fill="#ffd23f" /> : hat === 2 ? <path d="M14 20q4-10 18-9 14-1 18 9-10-4-18-4t-18 4z" fill="#3a2418" /> : null}
        <g fill="#fff"><circle cx={32 - eye - 3.500} cy="36" r="4.600" /><circle cx={32 + eye + 3.500} cy="36" r="4.600" /></g>
        <g fill="#16161d"><circle cx={32 - eye - 2.800} cy="36.500" r="2.500" /><circle cx={32 + eye + 4.200} cy="36.500" r="2.500" /></g>
        {mouth === 0 ? <path d="M26 46q6 6 12 0" stroke="#16161d" strokeWidth="2.500" fill="none" strokeLinecap="round" /> : mouth === 1 ? <path d="M25 45h14q-1 9-7 9t-7-9z" fill="#16161d" /> : mouth === 2 ? <circle cx="32" cy="48" r="3.200" fill="#16161d" /> : <path d="M28 48h8" stroke="#16161d" strokeWidth="2.600" strokeLinecap="round" />}
      </g>
    </svg>
  );
}
