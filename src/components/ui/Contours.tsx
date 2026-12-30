export default function Contours() {
  return <svg aria-hidden="true" className="contours" viewBox="0 0 1440 600" preserveAspectRatio="none" fill="none">
    {Array.from({ length: 36 }, (_, i) => (
      <path key={i} stroke="currentColor" strokeWidth=".85"
        d={`M-10 ${48 + i * 11} C260 ${56 + i * 4} 270 ${555 - i * 5} 705 480 S1190 ${54 + i * 12} 1450 ${100 + i * 9}`} />
    ))}
  </svg>;
}
