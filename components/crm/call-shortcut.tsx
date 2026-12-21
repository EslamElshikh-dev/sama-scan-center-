export default function CallShortcut({ active, onOpen }: { active: boolean; onOpen: () => void }) {
  return <button type="button" className="sama-call-shortcut" aria-label="فتح تقرير المكالمات" title="تقرير المكالمات" aria-current={active ? "page" : undefined} onClick={onOpen}>
    <svg aria-hidden="true" width="34" height="34" viewBox="0 0 48 48" fill="none">
      <defs>
        <linearGradient id="sama-earpiece" x1="10" y1="7" x2="34" y2="41" gradientUnits="userSpaceOnUse">
          <stop stopColor="#8ff6e3"/><stop offset=".21" stopColor="#23c8b3"/><stop offset=".59" stopColor="#078895"/><stop offset=".81" stopColor="#18b7b0"/><stop offset="1" stopColor="#00677c"/>
        </linearGradient>
        <path id="sama-handset" d="M12 6C8 7 5 11 6 17C8 28 20 40 31 41C37 42 41 38 42 34Q42.6 31 40 30L32 26Q30 25 28.5 26.5L25.5 30Q20 28 16 21L19.5 18Q21 16.5 20 14L16 7.5Q15 5.5 12 6Z"/>
      </defs>
      <use href="#sama-handset" transform="translate(0 2)" fill="#005569"/>
      <use href="#sama-handset" fill="url(#sama-earpiece)" stroke="#067984" strokeWidth=".7"/>
      <path d="M8.4 15Q8.2 9 13.6 8L17.7 15M27.5 30.7L30.5 28L38.6 31.9" stroke="white" opacity=".77" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M10 23Q14 33 27 38" stroke="#8ff3df" strokeWidth="1.2" opacity=".65" strokeLinecap="round"/>
      <path d="M27 13Q34 14 35 21M27 6Q40 7 42 21" stroke="#078895" strokeWidth="3.1" strokeLinecap="round"/>
    </svg>
  </button>;
}
